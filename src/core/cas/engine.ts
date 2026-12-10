import nerdamer from 'nerdamer';
import { collectVariables, parse } from '../math';
import { formatNumber } from '../math/format';
import { runComplexCommand } from '../complex';
import { runListCommand } from '../lists';
import { runMatrixCommand } from '../matrix';
import { runUnitCommand } from '../units';
import { solveInequality } from './inequality';
import type { CasOperation, CasOptions, CasResult } from './types';

const MAX_INPUT = 500;
const VARIABLE_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/;

function fail(operation: CasOperation, input: string, error: string): CasResult {
  return { ok: false, operation, input, output: '', latex: '', steps: [], error };
}

function escapeLatex(value: string): string {
  return value.replace(/([#$%&_{}])/g, '\\$1').replace(/\^/g, '\\^{}');
}

function latexOf(value: unknown): string {
  const candidate = value as { toTeX?: () => string; toString?: () => string };
  if (typeof candidate?.toTeX === 'function') return candidate.toTeX();
  return toLatex(typeof candidate?.toString === 'function' ? candidate.toString() : String(value));
}

function numericText(text: string): string | null {
  const trimmed = text.trim();
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? formatNumber(value, 8) : null;
}

function fractionValue(text: string): number | null {
  const match = /^([+-]?\d+)\s*\/\s*(\d+)$/.exec(text.trim());
  if (!match) return null;
  const numerator = Number(match[1]);
  const denominator = Number(match[2]);
  return Number.isFinite(numerator) && Number.isFinite(denominator) && denominator !== 0
    ? numerator / denominator
    : null;
}

function isLargeFraction(text: string): boolean {
  const match = /^([+-]?\d+)\s*\/\s*(\d+)$/.exec(text.trim());
  return Boolean(match && (match[1]?.length ?? 0) + (match[2]?.length ?? 0) >= 20);
}

function solutionText(text: string): string {
  const numeric = numericText(text);
  if (numeric !== null) return numeric;
  if (isLargeFraction(text)) {
    const value = fractionValue(text);
    if (value !== null) return formatNumber(value, 8);
  }
  return text;
}

function toLatex(text: string): string {
  const numeric = numericText(text);
  if (numeric !== null) return numeric;
  if (isLargeFraction(text)) {
    const value = fractionValue(text);
    if (value !== null) return formatNumber(value, 8);
  }
  try {
    return latexOf(nerdamer(text));
  } catch {
    return `\\text{${escapeLatex(text)}}`;
  }
}

function solveText(result: { toString: () => string }): string {
  const raw = result.toString().trim();
  const wrapped = raw.startsWith('{') && raw.endsWith('}');
  const inside = wrapped ? raw.slice(1, -1).trim() : raw;
  if (!inside) return wrapped ? '{}' : '';
  const parts = inside
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map(solutionText);
  return wrapped ? `{${parts.join(', ')}}` : parts.join(', ');
}

function splitEquation(input: string): string {
  const parts = input.split('=');
  if (parts.length === 2) return `(${parts[0] ?? '0'}) - (${parts[1] ?? '0'})`;
  return input;
}

function splitSystemEquations(input: string): string[] {
  const equations: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (char === ',' || char === ';' || char === '\n')) {
      const equation = input.slice(start, index).trim();
      if (equation) equations.push(equation);
      start = index + 1;
    }
  }
  const tail = input.slice(start).trim();
  if (tail) equations.push(tail);
  return equations;
}

function systemVariables(equations: string[]): string[] {
  const variables: string[] = [];
  const seen = new Set<string>();
  for (const equation of equations) {
    for (const side of equation.split('=')) {
      const parsed = parse(side);
      if (!parsed.ok) continue;
      for (const variable of collectVariables(parsed.ast)) {
        if (!seen.has(variable)) {
          seen.add(variable);
          variables.push(variable);
        }
      }
    }
  }
  return variables.slice(0, 6);
}

function formatSystem(raw: string): { text: string; latex: string } {
  const blocks = [...raw.matchAll(/\{([^{}]*)\}/g)].map((match) => match[1]?.trim() ?? '').filter(Boolean);
  if (!blocks.length) return { text: 'No solution', latex: '\\varnothing' };
  const solutions = blocks.map((block) =>
    block
      .split(',')
      .map((part) => {
        const [name, value] = part.split('=>').map((item) => item.trim());
        return name && value ? { name, value } : null;
      })
      .filter((entry): entry is { name: string; value: string } => entry !== null),
  );
  const text = solutions
    .map(
      (entries) => `{${entries.map((entry) => `${entry.name} = ${solutionText(entry.value)}`).join(', ')}}`,
    )
    .join(' ∪ ');
  const latex = solutions
    .map(
      (entries) =>
        `\\begin{cases} ${entries
          .map((entry) => `${toLatex(entry.name)} = ${toLatex(entry.value)}`)
          .join(' \\\\ ')} \\end{cases}`,
    )
    .join('\\quad\\text{or}\\quad ');
  return { text, latex };
}

function solveLatex(result: { toString: () => string }): string {
  const raw = result.toString().trim();
  if (!raw.startsWith('{') || !raw.endsWith('}')) return toLatex(raw);
  const inside = raw.slice(1, -1).trim();
  if (!inside) return '\\varnothing';
  const parts = inside
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return `\\left\\{ ${parts.map(toLatex).join(',\\; ')} \\right\\}`;
}

export function runCasOperation(
  operation: CasOperation,
  rawInput: string,
  options: CasOptions = {},
): CasResult {
  const input = rawInput.trim();
  if (!input) return fail(operation, rawInput, 'Enter an expression first.');
  if (input.length > MAX_INPUT) {
    return fail(operation, input, `Expressions are limited to ${MAX_INPUT} characters.`);
  }
  const variable = options.variable?.trim() || 'x';
  if (!VARIABLE_PATTERN.test(variable)) {
    return fail(
      operation,
      input,
      'The variable must be a letter followed by letters, digits, or underscores.',
    );
  }

  const success = (output: string, latex: string, steps: string[]): CasResult => ({
    ok: true,
    operation,
    input,
    output,
    latex,
    steps,
  });

  if (operation === 'evaluate' || operation === 'simplify') {
    const extended =
      runMatrixCommand(input) ?? runUnitCommand(input) ?? runListCommand(input) ?? runComplexCommand(input);
    if (extended) {
      if (!extended.output) {
        return fail(operation, input, extended.steps[0] ?? 'The operation could not be completed.');
      }
      return success(extended.output, extended.latex, extended.steps);
    }
  }

  try {
    if (operation === 'solve') {
      const equation = splitEquation(input);
      const solutions = nerdamer.solve(equation, variable);
      const output = solveText(solutions);
      return success(output, solveLatex(solutions), [
        'Move all terms to one side of the equation.',
        `Solve for ${variable}.`,
        `Solutions: ${output}`,
      ]);
    }

    if (operation === 'system') {
      const equations = splitSystemEquations(input);
      if (equations.length < 2) {
        return fail(operation, input, 'Enter at least two equations separated by commas or semicolons.');
      }
      const variables = systemVariables(equations);
      if (!variables.length) return fail(operation, input, 'No variables were found in the system.');
      const raw = nerdamer.solveEquations(equations, variables).toString();
      const formatted = formatSystem(raw);
      return success(formatted.text, formatted.latex, [
        'Write the system with one equation per row.',
        `Solve for ${variables.join(', ')}.`,
        `Solution: ${formatted.text}`,
      ]);
    }

    if (operation === 'inequality') {
      const solution = solveInequality(input, variable);
      return success(solution.text, solution.latex, solution.steps);
    }

    if (operation === 'evaluate') {
      const evaluated = nerdamer(input).evaluate();
      const output = evaluated.text();
      return success(output, toLatex(output), ['Evaluate the expression numerically.', `Result: ${output}`]);
    }

    if (operation === 'derivative') {
      const order = Math.max(1, Math.min(8, Math.round(options.order ?? 1)));
      let expression = input;
      for (let index = 0; index < order; index += 1) {
        expression = `diff(${expression}, ${variable})`;
      }
      const result = nerdamer(expression);
      const output = result.text();
      return success(output, latexOf(result), [
        `Differentiate with respect to ${variable}.`,
        ...(order > 1 ? [`Apply the derivative ${order} times.`] : []),
        `Result: ${output}`,
      ]);
    }

    if (operation === 'integral') {
      const result = nerdamer(`integrate(${input}, ${variable})`);
      const output = result.text();
      return success(output, latexOf(result), [
        `Integrate with respect to ${variable}.`,
        `Result: ${output}`,
      ]);
    }

    if (operation === 'definite') {
      const lower = options.lower?.trim() || '0';
      const upper = options.upper?.trim() || '1';
      const result = nerdamer(`defint(${input}, ${variable}, ${lower}, ${upper})`);
      const output = result.text();
      return success(output, latexOf(result), [
        `Set up the definite integral from ${lower} to ${upper}.`,
        `Evaluate the antiderivative at the bounds.`,
        `Result: ${output}`,
      ]);
    }

    if (operation === 'limit') {
      const point = options.point?.trim() || '0';
      const result = nerdamer(`limit(${input}, ${variable}, ${point})`);
      const output = result.text();
      return success(output, toLatex(output), [
        `Approach ${variable} = ${point}.`,
        `Evaluate the limit.`,
        `Result: ${output}`,
      ]);
    }

    if (operation === 'series') {
      const point = options.point?.trim() || '0';
      const order = Math.max(1, Math.min(12, Math.round(options.order ?? 5)));
      const result = nerdamer(`taylor(${input}, ${variable}, ${point}, ${order})`);
      const output = result.text();
      return success(output, toLatex(output), [
        `Expand around ${variable} = ${point}.`,
        `Keep terms through order ${order}.`,
        `Result: ${output}`,
      ]);
    }

    if (operation === 'simplify' || operation === 'expand' || operation === 'factor') {
      const result = nerdamer(`${operation}(${input})`);
      const output = result.text();
      return success(output, latexOf(result), [`Apply ${operation} to the expression.`, `Result: ${output}`]);
    }

    return fail(operation, input, 'Unknown CAS operation.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail(
      operation,
      input,
      `This expression could not be processed. ${message.replace(/\s+/g, ' ').slice(0, 180)}`,
    );
  }
}
