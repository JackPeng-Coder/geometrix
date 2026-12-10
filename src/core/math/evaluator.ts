import type { AstNode, CompileOptions, CompiledExpression, CustomFunctionDefinition } from './ast';
import { FUNCTIONS, factorial } from './builtins';
import { parse } from './parser';
import type { ParseOptions } from './parser';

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
  const customDefinitions = new Map<string, CustomFunctionDefinition>();
  for (const [name, definition] of Object.entries(options.functions ?? {})) {
    customDefinitions.set(name.toLowerCase(), definition);
  }
  const arities = Object.fromEntries(
    [...customDefinitions].map(([name, definition]) => [name, definition.parameters.length]),
  );
  const ast =
    typeof astOrSource === 'string' ? parseOrThrow(astOrSource, { functions: arities }) : astOrSource;

  const parsedBodies = new Map<string, AstNode>();
  for (const [name, definition] of customDefinitions) {
    try {
      parsedBodies.set(name, parseOrThrow(definition.body, { functions: arities }));
    } catch {
      // Leave the body out; calls to it evaluate to NaN.
    }
  }

  // Function bodies may close over outer parameters such as `a` in
  // `f(x) = a * x`. Add those free variables to the compiled slot list so
  // slider values reach the body.
  const freeFromBodies = new Set<string>();
  for (const [name, bodyAst] of parsedBodies) {
    const parameters = customDefinitions.get(name)?.parameters ?? [];
    for (const variable of collectVariables(bodyAst)) {
      if (!parameters.includes(variable)) freeFromBodies.add(variable);
    }
  }
  const slots = [...new Set([...(variables ?? collectVariables(ast)), ...freeFromBodies])];
  const slotIndex = new Map(slots.map((name, index) => [name, index]));
  const angleMode = options.angleMode ?? 'rad';
  const customCache = new Map<string, (args: number[], values: number[]) => number>();
  const resolving = new Set<string>();

  const resolveCustom = (name: string): ((args: number[], values: number[]) => number) | null => {
    const key = name.toLowerCase();
    const cached = customCache.get(key);
    if (cached) return cached;
    const definition = customDefinitions.get(key);
    const bodyAst = parsedBodies.get(key);
    if (!definition || !bodyAst || resolving.has(key)) return null;
    resolving.add(key);
    try {
      const parameterSlots = new Map(definition.parameters.map((parameter, index) => [parameter, index]));
      for (const variable of collectVariables(bodyAst)) {
        if (parameterSlots.has(variable)) continue;
        const outer = slotIndex.get(variable);
        if (outer !== undefined) {
          parameterSlots.set(variable, definition.parameters.length + outer);
        }
      }
      const bodyFn = build(bodyAst, parameterSlots);
      const arity = definition.parameters.length;
      let depth = 0;
      const fn = (args: number[], values: number[]): number => {
        if (args.length !== arity) return Number.NaN;
        if (depth >= 64) return Number.NaN;
        depth += 1;
        try {
          const combined = new Array<number>(arity + values.length);
          for (let index = 0; index < arity; index += 1) combined[index] = args[index] ?? Number.NaN;
          for (let index = 0; index < values.length; index += 1) {
            combined[arity + index] = values[index] ?? Number.NaN;
          }
          return bodyFn(combined);
        } finally {
          depth -= 1;
        }
      };
      customCache.set(key, fn);
      return fn;
    } finally {
      resolving.delete(key);
    }
  };

  const build = (node: AstNode, activeSlots: Map<string, number>): ((values: number[]) => number) => {
    switch (node.type) {
      case 'number': {
        const value = node.value;
        return () => value;
      }
      case 'variable': {
        const index = activeSlots.get(node.name);
        if (index === undefined) return () => Number.NaN;
        return (values) => values[index] ?? Number.NaN;
      }
      case 'binary': {
        const left = build(node.left, activeSlots);
        const right = build(node.right, activeSlots);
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
        const operand = build(node.operand, activeSlots);
        return node.op === '-' ? (values) => -operand(values) : (values) => operand(values);
      }
      case 'call': {
        const definition = FUNCTIONS[node.name];
        if (definition) {
          const args = node.args.map((arg) => build(arg, activeSlots));
          return (values) => {
            try {
              return definition.call(
                args.map((arg) => arg(values)),
                angleMode,
              );
            } catch {
              return Number.NaN;
            }
          };
        }
        const args = node.args.map((arg) => build(arg, activeSlots));
        let custom: ((args: number[], values: number[]) => number) | null | undefined;
        return (values) => {
          // Resolve lazily so recursive and mutually recursive definitions can
          // see themselves in the cache before their bodies run.
          if (custom === undefined) custom = resolveCustom(node.name) ?? null;
          if (!custom) return Number.NaN;
          try {
            return custom(
              args.map((arg) => arg(values)),
              values,
            );
          } catch {
            return Number.NaN;
          }
        };
      }
      case 'postfix': {
        const operand = build(node.operand, activeSlots);
        return node.op === '!' ? (values) => factorial(operand(values)) : (values) => operand(values) / 100;
      }
      case 'chain': {
        const operands = node.operands.map((operand) => build(operand, activeSlots));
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
        const left = build(node.left, activeSlots);
        const right = build(node.right, activeSlots);
        return node.op === 'or'
          ? (values) => (left(values) !== 0 || right(values) !== 0 ? 1 : 0)
          : (values) => (left(values) !== 0 && right(values) !== 0 ? 1 : 0);
      }
      case 'list':
        return () => Number.NaN;
    }
    return () => Number.NaN;
  };

  const evaluateFn = build(ast, slotIndex);
  return {
    evaluate: (values: number[]) => evaluateFn(values),
    variables: slots,
    source: typeof astOrSource === 'string' ? astOrSource : '',
    ast,
  };
}

export function parseOrThrow(source: string, options: ParseOptions = {}): AstNode {
  const result = parse(source, options);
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
  const variables = Object.keys(env);
  const compiled = compile(source, variables, options);
  return compiled.evaluate(variables.map((name) => env[name] ?? Number.NaN));
}

export function evaluateWithSlots(compiled: CompiledExpression, variables: Record<string, number>): number {
  return compiled.evaluate(compiled.variables.map((name) => variables[name] ?? Number.NaN));
}
