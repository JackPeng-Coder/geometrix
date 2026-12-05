import type { AstNode, CompileOptions, CompiledExpression } from './ast';
import { FUNCTIONS, factorial } from './builtins';
import { parse } from './parser';

export function collectVariables(astOrSource: AstNode | string): string[] {
  const ast = typeof astOrSource === 'string' ? parseOrThrow(astOrSource) : astOrSource;
  const seen = new Set<string>();
  const result: string[] = [];

  const visit = (node: AstNode): void => {
    switch (node.type) {
      case 'variable':
        if (!seen.has(node.name)) {
          seen.add(node.name);
          result.push(node.name);
        }
        break;
      case 'binary':
        visit(node.left);
        visit(node.right);
        break;
      case 'unary':
        visit(node.operand);
        break;
      case 'call':
        node.args.forEach(visit);
        break;
      case 'postfix':
        visit(node.operand);
        break;
      case 'chain':
        node.operands.forEach(visit);
        break;
      case 'logical':
        visit(node.left);
        visit(node.right);
        break;
      case 'list':
        node.items.forEach(visit);
        break;
      case 'number':
        break;
    }
  };

  visit(ast);
  return result;
}

function compare(left: number, right: number, operator: string): boolean {
  switch (operator) {
    case '<':
      return left < right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    case '>=':
      return left >= right;
    case '=':
      return left === right;
    case '!=':
      return left !== right;
    default:
      return false;
  }
}

export function compile(
  astOrSource: AstNode | string,
  variables?: string[],
  options: CompileOptions = {},
): CompiledExpression {
  const ast = typeof astOrSource === 'string' ? parseOrThrow(astOrSource) : astOrSource;
  const slots = [...new Set(variables ?? collectVariables(ast))];
  const slotIndex = new Map(slots.map((name, index) => [name, index]));
  const angleMode = options.angleMode ?? 'rad';

  const build = (node: AstNode): ((values: number[]) => number) => {
    switch (node.type) {
      case 'number': {
        const value = node.value;
        return () => value;
      }
      case 'variable': {
        const index = slotIndex.get(node.name);
        if (index === undefined) return () => Number.NaN;
        return (values) => values[index] ?? Number.NaN;
      }
      case 'binary': {
        const left = build(node.left);
        const right = build(node.right);
        switch (node.op) {
          case '+':
            return (values) => left(values) + right(values);
          case '-':
            return (values) => left(values) - right(values);
          case '*':
            return (values) => left(values) * right(values);
          case '/':
            return (values) => left(values) / right(values);
          case '^':
            return (values) => Math.pow(left(values), right(values));
        }
        break;
      }
      case 'unary': {
        const operand = build(node.operand);
        return node.op === '-' ? (values) => -operand(values) : (values) => operand(values);
      }
      case 'call': {
        const definition = FUNCTIONS[node.name];
        if (!definition) return () => Number.NaN;
        const args = node.args.map(build);
        return (values) => {
          try {
            const evaluated = args.map((arg) => arg(values));
            return definition.call(evaluated, angleMode);
          } catch {
            return Number.NaN;
          }
        };
      }
      case 'postfix': {
        const operand = build(node.operand);
        return node.op === '!'
          ? (values) => factorial(operand(values))
          : (values) => operand(values) / 100;
      }
      case 'chain': {
        const operands = node.operands.map(build);
        const operators = node.operators;
        return (values) => {
          const numbers = operands.map((operand) => operand(values));
          for (let index = 0; index < operators.length; index += 1) {
            const left = numbers[index] ?? Number.NaN;
            const right = numbers[index + 1] ?? Number.NaN;
            if (!compare(left, right, operators[index] ?? '')) return 0;
          }
          return 1;
        };
      }
      case 'logical': {
        const left = build(node.left);
        const right = build(node.right);
        return node.op === 'or'
          ? (values) => (left(values) !== 0 || right(values) !== 0 ? 1 : 0)
          : (values) => (left(values) !== 0 && right(values) !== 0 ? 1 : 0);
      }
      case 'list':
        return () => Number.NaN;
    }
    return () => Number.NaN;
  };

  const evaluateFn = build(ast);
  return {
    evaluate: (values: number[]) => evaluateFn(values),
    variables: slots,
    source: typeof astOrSource === 'string' ? astOrSource : '',
    ast,
  };
}

export function parseOrThrow(source: string): AstNode {
  const result = parse(source);
  if (!result.ok) {
    throw new Error(`${result.error.message} (position ${result.error.position + 1})`);
  }
  return result.ast;
}

export function evaluate(
  source: string,
  env: Record<string, number> = {},
  options: CompileOptions = {},
): number {
  const ast = parseOrThrow(source);
  const variables = Object.keys(env);
  const compiled = compile(ast, variables, options);
  return compiled.evaluate(variables.map((name) => env[name] ?? Number.NaN));
}

export function evaluateWithSlots(
  compiled: CompiledExpression,
  variables: Record<string, number>,
): number {
  return compiled.evaluate(compiled.variables.map((name) => variables[name] ?? Number.NaN));
}
