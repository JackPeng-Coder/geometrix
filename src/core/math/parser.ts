import type { AstNode, ParseError, ParseResult } from './ast';
import { CONSTANTS, FUNCTIONS, isConstant, isFunction } from './builtins';
import { tokenize } from './lexer';
import type { Token } from './lexer';

const VARIABLE_ALIASES: Record<string, string> = {
  θ: 'theta',
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  ε: 'epsilon',
  λ: 'lambda',
  μ: 'mu',
  ω: 'omega',
};

const VARIABLE_NAMES = new Set([
  'x',
  'y',
  'z',
  't',
  'r',
  'a',
  'b',
  'c',
  'd',
  'f',
  'g',
  'h',
  'i',
  'j',
  'k',
  'l',
  'm',
  'n',
  'o',
  'p',
  'q',
  's',
  'u',
  'v',
  'w',
  'theta',
  'alpha',
  'beta',
  'gamma',
  'delta',
  'epsilon',
  'lambda',
  'mu',
  'omega',
]);

const COMPARISON_OPERATORS = new Set(['<', '<=', '>', '>=', '=', '!=']);

export interface ParseOptions {
  /** Custom function names mapped to their parameter count. */
  functions?: Record<string, number>;
}

class Parser {
  private tokens: Token[];
  private index = 0;
  private source: string;
  private customFunctions: Map<string, number>;

  constructor(source: string, tokens: Token[], options: ParseOptions = {}) {
    this.source = source;
    this.tokens = tokens;
    this.customFunctions = new Map(
      Object.entries(options.functions ?? {}).map(([name, arity]) => [name.toLowerCase(), arity]),
    );
  }

  parse(): ParseResult {
    try {
      if (this.peek().type === 'eof') {
        throw this.error('Type an expression to begin.', this.peek().position);
      }
      const ast = this.parseLogical();
      const token = this.peek();
      if (token.type !== 'eof') {
        throw this.error(`Unexpected “${token.value}” after the expression.`, token.position);
      }
      return { ok: true, ast, source: this.source };
    } catch (error) {
      if (isParseError(error)) {
        return { ok: false, error: error.detail, source: this.source };
      }
      throw error;
    }
  }

  private peek(offset = 0): Token {
    return this.tokens[this.index + offset] ?? this.tokens[this.tokens.length - 1]!;
  }

  private next(): Token {
    const token = this.peek();
    this.index += 1;
    return token;
  }

  private matchOperator(...values: string[]): Token | null {
    const token = this.peek();
    if (token.type === 'operator' && values.includes(token.value)) {
      this.index += 1;
      return token;
    }
    return null;
  }

  private matchName(...values: string[]): Token | null {
    const token = this.peek();
    if (token.type === 'name' && values.includes(token.value.toLowerCase())) {
      this.index += 1;
      return token;
    }
    return null;
  }

  private parseLogical(): AstNode {
    let left = this.parseComparison();
    for (;;) {
      const operator = this.matchName('and', 'or');
      if (!operator) break;
      const right = this.parseComparison();
      left = { type: 'logical', op: operator.value === 'or' ? 'or' : 'and', left, right };
    }
    return left;
  }

  private parseComparison(): AstNode {
    const operands: AstNode[] = [this.parseAdditive()];
    const operators: Array<'<' | '<=' | '>' | '>=' | '=' | '!='> = [];
    for (;;) {
      const token = this.matchOperator(...COMPARISON_OPERATORS);
      if (!token) break;
      operators.push(token.value as '<' | '<=' | '>' | '>=' | '=' | '!=');
      operands.push(this.parseAdditive());
    }
    if (operators.length === 0) return operands[0]!;
    if (operators.length === 1) {
      return {
        type: 'chain',
        operators,
        operands,
      };
    }
    return { type: 'chain', operators, operands };
  }

  private parseAdditive(): AstNode {
    let left = this.parseMultiplicative();
    for (;;) {
      const operator = this.matchOperator('+', '-');
      if (!operator) break;
      const right = this.parseMultiplicative();
      left = {
        type: 'binary',
        op: operator.value === '+' ? '+' : '-',
        left,
        right,
      };
    }
    return left;
  }

  private parseMultiplicative(): AstNode {
    let left = this.parseUnary();
    for (;;) {
      const operator = this.matchOperator('*', '/');
      if (operator) {
        const right = this.parseUnary();
        left = {
          type: 'binary',
          op: operator.value === '*' ? '*' : '/',
          left,
          right,
        };
        continue;
      }

      const token = this.peek();
      if (this.canStartImplicitFactor(token)) {
        const right = this.parseUnary();
        left = { type: 'binary', op: '*', left, right };
        continue;
      }
      break;
    }
    return left;
  }

  private canStartImplicitFactor(token: Token): boolean {
    if (token.type === 'number' || token.type === 'lparen' || token.type === 'lbracket') return true;
    if (token.type === 'name') {
      return token.value.toLowerCase() !== 'and' && token.value.toLowerCase() !== 'or';
    }
    return false;
  }

  private parseUnary(): AstNode {
    const operator = this.matchOperator('+', '-');
    if (operator) {
      return {
        type: 'unary',
        op: operator.value === '-' ? '-' : '+',
        operand: this.parseUnary(),
      };
    }
    return this.parsePower();
  }

  private parsePower(): AstNode {
    const left = this.parsePostfix();
    const operator = this.matchOperator('^');
    if (!operator) return left;
    const right = this.parseUnary();
    return { type: 'binary', op: '^', left, right };
  }

  private parsePostfix(): AstNode {
    let node = this.parsePrimary();
    for (;;) {
      const operator = this.matchOperator('!', '%');
      if (!operator) break;
      node = { type: 'postfix', op: operator.value === '!' ? '!' : '%', operand: node };
    }
    return node;
  }

  private parsePrimary(): AstNode {
    const token = this.peek();

    if (token.type === 'number') {
      this.next();
      const value = Number(token.value);
      if (!Number.isFinite(value)) {
        throw this.error(`“${token.value}” is not a valid number.`, token.position);
      }
      return { type: 'number', value };
    }

    if (token.type === 'name') {
      this.next();
      const lower = token.value.toLowerCase();
      const normalized = VARIABLE_ALIASES[token.value] ?? token.value;
      const next = this.peek();

      if (isConstant(lower) && lower === token.value.toLowerCase()) {
        return { type: 'number', value: CONSTANTS[lower] ?? Number.NaN };
      }
      if (isConstant(token.value)) {
        return { type: 'number', value: CONSTANTS[token.value] ?? Number.NaN };
      }

      if (isFunction(lower) && next.type === 'lparen') {
        return this.parseCall(lower, token);
      }

      if (this.customFunctions.has(lower) && next.type === 'lparen') {
        return this.parseCustomCall(lower, token);
      }

      if (next.type === 'lparen' && !VARIABLE_NAMES.has(lower) && !VARIABLE_NAMES.has(normalized)) {
        throw this.error(`Unknown function “${token.value}”.`, token.position);
      }

      return { type: 'variable', name: normalized };
    }

    if (token.type === 'lparen') {
      const opening = this.next();
      if (this.peek().type === 'rparen') {
        throw this.error('Empty parentheses.', opening.position);
      }
      const expression = this.parseLogical();
      if (this.peek().type !== 'rparen') {
        throw this.error('Missing closing parenthesis.', opening.position);
      }
      this.next();
      return expression;
    }

    if (token.type === 'lbracket') {
      return this.parseList();
    }

    if (token.type === 'eof') {
      throw this.error('The expression ends unexpectedly.', token.position);
    }

    throw this.error(`Expected a value, but found “${token.value}”.`, token.position);
  }

  private parseCall(name: string, nameToken: Token): AstNode {
    const definition = FUNCTIONS[name]!;
    const opening = this.next();
    const args: AstNode[] = [];
    if (this.peek().type === 'eof') {
      throw this.error('Missing closing parenthesis.', opening.position);
    }
    if (this.peek().type !== 'rparen') {
      args.push(this.parseLogical());
      while (this.peek().type === 'comma') {
        this.next();
        args.push(this.parseLogical());
      }
    }
    if (this.peek().type !== 'rparen') {
      throw this.error('Missing closing parenthesis.', opening.position);
    }
    this.next();
    if (args.length < definition.minArgs || args.length > definition.maxArgs) {
      const expected =
        definition.minArgs === definition.maxArgs
          ? `${definition.minArgs}`
          : `${definition.minArgs}–${definition.maxArgs}`;
      throw this.error(
        `${name} expects ${expected} argument${definition.maxArgs === 1 ? '' : 's'}, but got ${args.length}.`,
        nameToken.position,
      );
    }
    return { type: 'call', name, args };
  }

  private parseCustomCall(name: string, nameToken: Token): AstNode {
    const arity = this.customFunctions.get(name) ?? 0;
    const opening = this.next();
    const args: AstNode[] = [];
    if (this.peek().type === 'eof') {
      throw this.error('Missing closing parenthesis.', opening.position);
    }
    if (this.peek().type !== 'rparen') {
      args.push(this.parseLogical());
      while (this.peek().type === 'comma') {
        this.next();
        args.push(this.parseLogical());
      }
    }
    if (this.peek().type !== 'rparen') {
      throw this.error('Missing closing parenthesis.', opening.position);
    }
    this.next();
    if (args.length !== arity) {
      throw this.error(
        `${nameToken.value} expects ${arity} argument${arity === 1 ? '' : 's'}, but got ${args.length}.`,
        nameToken.position,
      );
    }
    return { type: 'call', name, args };
  }

  private parseList(): AstNode {
    const opening = this.next();
    const items: AstNode[] = [];
    if (this.peek().type !== 'rbracket') {
      items.push(this.parseLogical());
      while (this.peek().type === 'comma') {
        this.next();
        items.push(this.parseLogical());
      }
    }
    if (this.peek().type !== 'rbracket') {
      throw this.error('Missing closing bracket.', opening.position);
    }
    this.next();
    return { type: 'list', items };
  }

  private error(message: string, position: number): Error {
    const detail: ParseError = {
      message,
      position: Math.max(0, Math.min(position, this.source.length)),
      length: 1,
    };
    const error = new Error(message) as Error & { detail: ParseError };
    error.detail = detail;
    return error;
  }
}

function isParseError(error: unknown): error is Error & { detail: ParseError } {
  return error instanceof Error && 'detail' in error;
}

export function parse(source: string, options: ParseOptions = {}): ParseResult {
  const { tokens, error } = tokenize(source);
  if (error) {
    return { ok: false, error: { ...error, length: Math.max(1, error.length) }, source };
  }
  return new Parser(source, tokens, options).parse();
}
