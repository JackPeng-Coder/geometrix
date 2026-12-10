import type { AngleMode, AstNode, CompiledExpression, ParseError } from '../math/ast';
import { collectVariables, compile, evaluate, FUNCTION_NAMES, parse } from '../math';
import type { CustomFunctionDefinition } from '../math/ast';
import type { Comparison, DetectedExpression } from './types';

export interface DetectOptions {
  angleMode?: AngleMode;
  functions?: Record<string, CustomFunctionDefinition>;
}

const PLOT_VARIABLES = new Set(['x', 'y', 't', 'theta']);
const SLIDER_EXCLUDED = new Set(['x', 'y', 'r', 't', 'theta']);

interface SplitDomain {
  body: string;
  domainSource?: string;
  domainStart: number;
  error?: ParseError;
}

function splitDomain(source: string): SplitDomain {
  const trimmed = source.trim();
  if (!trimmed.endsWith('}')) return { body: trimmed, domainStart: 0 };
  let depth = 0;
  let opening = -1;
  for (let index = trimmed.length - 1; index >= 0; index -= 1) {
    const char = trimmed[index];
    if (char === '}') depth += 1;
    else if (char === '{') {
      depth -= 1;
      if (depth === 0) {
        opening = index;
        break;
      }
    }
  }
  if (opening < 0) return { body: trimmed, domainStart: 0 };
  const body = trimmed.slice(0, opening).trim();
  if (!body) return { body: trimmed, domainStart: 0 };
  return {
    body,
    domainSource: trimmed.slice(opening + 1, -1).trim(),
    domainStart: opening + 1,
  };
}

interface SplitComparison {
  left: string;
  right: string;
  operator: Comparison;
  leftStart: number;
  rightStart: number;
}

function splitComparison(source: string): SplitComparison | null {
  let depth = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index] ?? '';
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const next = source[index + 1] ?? '';
      const two = `${char}${next}`;
      if (char === '<' || char === '>' || char === '=' || char === '!') {
        let operator: Comparison;
        if (two === '<=' || two === '>=' || two === '!=') operator = two as Comparison;
        else if (char === '!' && next !== '=') continue;
        else operator = char as Comparison;
        const width = operator.length;
        return {
          left: source.slice(0, index),
          right: source.slice(index + width),
          operator,
          leftStart: 0,
          rightStart: index + width,
        };
      }
    }
  }
  return null;
}

function tupleParts(source: string): [string, string, number] | null {
  const trimmed = source.trim();
  if (!trimmed.startsWith('(') || !trimmed.endsWith(')')) return null;
  let depth = 0;
  const commas: number[] = [];
  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (char === ',' && depth === 1) commas.push(index);
  }
  if (depth !== 0 || commas.length !== 1) return null;
  const comma = commas[0]!;
  return [trimmed.slice(1, comma).trim(), trimmed.slice(comma + 1, -1).trim(), comma + 1];
}

function adjustError(error: ParseError, offset: number): ParseError {
  return { ...error, position: error.position + offset };
}

function parseFunctionOptions(options: DetectOptions): Record<string, number> {
  return Object.fromEntries(
    Object.entries(options.functions ?? {}).map(([name, definition]) => [
      name.toLowerCase(),
      definition.parameters.length,
    ]),
  );
}

function parseAt(
  source: string,
  offset = 0,
  options: DetectOptions = {},
): { ast: AstNode } | { error: ParseError } {
  const result = parse(source, { functions: parseFunctionOptions(options) });
  if (!result.ok) return { error: adjustError(result.error, offset) };
  return { ast: result.ast };
}

function compileWith(ast: AstNode, slots: string[], options: DetectOptions): CompiledExpression {
  return compile(ast, slots, {
    angleMode: options.angleMode ?? 'rad',
    ...(options.functions ? { functions: options.functions } : {}),
  });
}

function freeParams(variables: string[]): string[] {
  return variables.filter((name) => !PLOT_VARIABLES.has(name));
}

function paramsSlot(params: string[], variable: string): string[] {
  return [variable, ...params];
}

function paramSlots(params: string[]): string[] {
  return [...params];
}

function invalid(source: string, error: ParseError, body = source): DetectedExpression {
  return { kind: 'invalid', source, body, error, params: [] };
}

function makeDomain(
  domainSource: string | undefined,
  domainStart: number,
  params: string[],
  special: string[],
  options: DetectOptions,
): { domain?: CompiledExpression; error?: ParseError } {
  if (!domainSource) return {};
  const parsed = parseAt(domainSource, domainStart, options);
  if ('error' in parsed) return { error: parsed.error };
  const domain = compileWith(parsed.ast, [...special, ...params], options);
  return { domain };
}

function rangeForT(domainSource: string | undefined, options: DetectOptions): { tMin: number; tMax: number } {
  if (!domainSource) return { tMin: 0, tMax: Math.PI * 2 };
  const match = /^\s*(.+?)\s*<\s*t\s*<\s*(.+?)\s*$/.exec(domainSource);
  if (!match) return { tMin: 0, tMax: Math.PI * 2 };
  try {
    const functionOptions = options.functions ? { functions: options.functions } : {};
    const tMin = evaluate(match[1] ?? '0', {}, functionOptions);
    const tMax = evaluate(match[2] ?? String(Math.PI * 2), {}, functionOptions);
    if (Number.isFinite(tMin) && Number.isFinite(tMax) && tMin < tMax) return { tMin, tMax };
  } catch {
    // Keep the default range when the bounds are not constant expressions.
  }
  return { tMin: 0, tMax: Math.PI * 2 };
}

function valueOf(compiled: CompiledExpression, params: string[]): number {
  const values = paramSlots(params).map((name) =>
    name === 'x' || name === 'y' || name === 't' || name === 'theta' ? 0 : 1,
  );
  return compiled.evaluate(values);
}

export function detectExpression(source: string, options: DetectOptions = {}): DetectedExpression {
  const trimmed = source.trim();
  if (!trimmed) return { kind: 'empty', source, body: '', params: [] };

  const domainSplit = splitDomain(source);
  const body = domainSplit.body;
  const domainSource = domainSplit.domainSource;
  const domainStart = domainSplit.domainStart;

  // Slider definitions are checked before equations so `a = 2` does not become
  // an implicit curve.
  const sliderMatch = /^([a-zA-Z])\s*=\s*(.+)$/s.exec(body);
  if (sliderMatch) {
    const name = sliderMatch[1]!;
    const rhs = sliderMatch[2]!.trim();
    if (!SLIDER_EXCLUDED.has(name)) {
      const parsed = parseAt(rhs, body.indexOf(rhs), options);
      if ('ast' in parsed) {
        const variables = collectVariables(parsed.ast);
        if (variables.length === 0) {
          const value = evaluate(rhs, {}, options.functions ? { functions: options.functions } : {});
          if (Number.isFinite(value)) {
            return {
              kind: 'slider',
              source,
              body,
              params: [name],
              slider: { name, value },
              domainSource,
            };
          }
        }
      }
    }
  }

  const split = splitComparison(body);

  if (split) {
    const left = split.left.trim();
    const right = split.right.trim();
    const leftStart = split.left.indexOf(left);
    const rightStart = split.rightStart + split.right.indexOf(right);

    const yMatch = /^y$/i.test(left);
    const xMatch = /^x$/i.test(left);
    const radiusMatch = /^r(\s*\(\s*(theta|θ)\s*\))?$/i.test(left);
    const functionDefinition = radiusMatch ? null : /^([a-zA-Z][a-zA-Z0-9_]*)\s*\(([^)]*)\)$/i.exec(left);

    const rhsParsed = parseAt(right, rightStart, options);
    if ('error' in rhsParsed) return invalid(source, rhsParsed.error, body);

    const rhsVariables = collectVariables(rhsParsed.ast);
    const rhsHasY = rhsVariables.includes('y');
    const rhsHasX = rhsVariables.includes('x');
    const params = freeParams(rhsVariables);

    if (yMatch && split.operator === '=' && !rhsHasY) {
      const domainResult = makeDomain(domainSource, domainStart, params, ['x'], options);
      if (domainResult.error) return invalid(source, domainResult.error, body);
      return {
        kind: 'explicit',
        source,
        body,
        params,
        compiled: compileWith(rhsParsed.ast, paramsSlot(params, 'x'), options),
        ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
      };
    }

    if (functionDefinition && split.operator === '=') {
      const name = functionDefinition[1]!;
      const parameters = (functionDefinition[2] ?? '')
        .split(',')
        .map((parameter) => parameter.trim())
        .filter(Boolean);
      const unique = new Set(parameters);
      const validParameters =
        parameters.length > 0 &&
        parameters.every((parameter) => /^[a-zA-Z][a-zA-Z0-9_]*$/.test(parameter)) &&
        unique.size === parameters.length;
      if (!validParameters) {
        return invalid(
          source,
          {
            message: 'Function parameters must be unique identifiers.',
            position: 0,
            length: 1,
          },
          body,
        );
      }
      if (
        FUNCTION_NAMES.some((builtin) => builtin.toLowerCase() === name.toLowerCase()) ||
        PLOT_VARIABLES.has(name) ||
        name.toLowerCase() === 'r'
      ) {
        return invalid(
          source,
          {
            message: `“${name}” is a reserved name.`,
            position: 0,
            length: 1,
          },
          body,
        );
      }
      const free = rhsVariables.filter((variable) => !unique.has(variable) && !PLOT_VARIABLES.has(variable));
      const plotFree = rhsVariables.find((variable) => !unique.has(variable) && PLOT_VARIABLES.has(variable));
      if (plotFree) {
        return invalid(
          source,
          {
            message: `Function definitions can only use their parameters (${plotFree} is free).`,
            position: 0,
            length: 1,
          },
          body,
        );
      }
      return {
        kind: 'function',
        source,
        body,
        params: free,
        functionDef: { name, parameters, body: right },
      };
    }

    if (radiusMatch && split.operator === '=') {
      const thetaParams = freeParams(collectVariables(rhsParsed.ast).filter((name) => name !== 'theta'));
      const domainResult = makeDomain(domainSource, domainStart, thetaParams, ['theta'], options);
      if (domainResult.error) return invalid(source, domainResult.error, body);
      return {
        kind: 'polar',
        source,
        body,
        params: thetaParams,
        compiled: compileWith(rhsParsed.ast, ['theta', ...thetaParams], options),
        ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
      };
    }

    if (xMatch && split.operator === '=' && !rhsHasX && !rhsHasY) {
      const verticalParams = freeParams(rhsVariables);
      const domainResult = makeDomain(domainSource, domainStart, verticalParams, ['y'], options);
      if (domainResult.error) return invalid(source, domainResult.error, body);
      return {
        kind: 'vertical',
        source,
        body,
        params: verticalParams,
        compiled: compileWith(rhsParsed.ast, paramsSlot(verticalParams, 'y'), options),
        ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
      };
    }

    const lhsParsed = parseAt(left, leftStart, options);
    if ('error' in lhsParsed) return invalid(source, lhsParsed.error, body);
    const lhsVariables = collectVariables(lhsParsed.ast);
    const allVariables = [...new Set([...lhsVariables, ...rhsVariables])];
    const implicitParams = freeParams(allVariables);
    const domainResult = makeDomain(domainSource, domainStart, implicitParams, ['x', 'y'], options);
    if (domainResult.error) return invalid(source, domainResult.error, body);

    const difference: AstNode = {
      type: 'binary',
      op: '-',
      left: lhsParsed.ast,
      right: rhsParsed.ast,
    };
    const compiled = compileWith(difference, ['x', 'y', ...implicitParams], options);
    const kind = split.operator === '=' ? 'implicit' : 'inequality';
    return {
      kind,
      source,
      body,
      params: implicitParams,
      compiled,
      comparison: split.operator,
      ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
    };
  }

  const tuple = tupleParts(body);
  if (tuple) {
    const [xSource, ySource, yStart] = tuple;
    const xParsed = parseAt(xSource, 1, options);
    const yParsed = parseAt(ySource, yStart, options);
    if ('error' in xParsed) return invalid(source, xParsed.error, body);
    if ('error' in yParsed) return invalid(source, yParsed.error, body);
    const variables = [...new Set([...collectVariables(xParsed.ast), ...collectVariables(yParsed.ast)])];
    const params = freeParams(variables);
    const isParametric = variables.includes('t');
    const domainResult = makeDomain(
      domainSource,
      domainStart,
      params,
      isParametric ? ['t'] : ['x', 'y'],
      options,
    );
    if (domainResult.error) return invalid(source, domainResult.error, body);

    if (isParametric) {
      const range = rangeForT(domainSource, options);
      return {
        kind: 'parametric',
        source,
        body,
        params,
        parametric: {
          x: compileWith(xParsed.ast, ['t', ...params], options),
          y: compileWith(yParsed.ast, ['t', ...params], options),
          ...range,
        },
        ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
      };
    }

    return {
      kind: 'point',
      source,
      body,
      params,
      point: {
        x: compileWith(xParsed.ast, paramSlots(params), options),
        y: compileWith(yParsed.ast, paramSlots(params), options),
      },
      ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
    };
  }

  const parsed = parseAt(body, 0, options);
  if ('error' in parsed) return invalid(source, parsed.error, body);
  const variables = collectVariables(parsed.ast);
  const params = freeParams(variables);
  const hasX = variables.includes('x');
  const hasY = variables.includes('y');

  if (parsed.ast.type === 'list') {
    if (!variables.some((name) => PLOT_VARIABLES.has(name))) {
      const values = parsed.ast.items.map((item) =>
        valueOf(compileWith(item, paramSlots(params), options), params),
      );
      if (values.every((value) => Number.isFinite(value))) {
        return { kind: 'list', source, body, params, list: values };
      }
    }
  }

  if (!hasX && !hasY) {
    const domainResult = makeDomain(domainSource, domainStart, params, [], options);
    if (domainResult.error) return invalid(source, domainResult.error, body);
    const compiled = compileWith(parsed.ast, paramSlots(params), options);
    return {
      kind: 'value',
      source,
      body,
      params,
      compiled,
      value: valueOf(compiled, params),
      ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
    };
  }

  if (!hasY) {
    const domainResult = makeDomain(domainSource, domainStart, params, ['x'], options);
    if (domainResult.error) return invalid(source, domainResult.error, body);
    return {
      kind: 'explicit',
      source,
      body,
      params,
      compiled: compileWith(parsed.ast, paramsSlot(params, 'x'), options),
      ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
    };
  }

  const domainResult = makeDomain(domainSource, domainStart, params, ['x', 'y'], options);
  if (domainResult.error) return invalid(source, domainResult.error, body);
  return {
    kind: 'implicit',
    source,
    body,
    params,
    compiled: compileWith(parsed.ast, ['x', 'y', ...params], options),
    comparison: '=',
    ...(domainResult.domain ? { domain: domainResult.domain, domainSource } : {}),
  };
}
