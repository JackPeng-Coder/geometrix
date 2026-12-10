import nerdamer from 'nerdamer';
import { formatNumber } from '../math/format';
import type { CasOperation, CasOptions, CasResult } from './types';

const MAX_INPUT = 500;
const VARIABLE_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/;

function fail(operation: CasOperation, input: string, error: string): CasResult {
  return { ok: false, operation, input, output: '', latex: '', error };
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

  try {
    if (operation === 'solve') {
      const equation = splitEquation(input);
      const solutions = nerdamer.solve(equation, variable);
      return {
        ok: true,
        operation,
        input,
        output: solveText(solutions),
        latex: solveLatex(solutions),
      };
    }

    if (operation === 'evaluate') {
      const evaluated = nerdamer(input).evaluate();
      const output = evaluated.text();
      return { ok: true, operation, input, output, latex: toLatex(output) };
    }

    if (operation === 'derivative') {
      const order = Math.max(1, Math.min(8, Math.round(options.order ?? 1)));
      let expression = input;
      for (let index = 0; index < order; index += 1) {
        expression = `diff(${expression}, ${variable})`;
      }
      const result = nerdamer(expression);
      const output = result.text();
      return { ok: true, operation, input, output, latex: latexOf(result) };
    }

    if (operation === 'integral') {
      const result = nerdamer(`integrate(${input}, ${variable})`);
      const output = result.text();
      return { ok: true, operation, input, output, latex: latexOf(result) };
    }

    if (operation === 'definite') {
      const lower = options.lower?.trim() || '0';
      const upper = options.upper?.trim() || '1';
      const result = nerdamer(`defint(${input}, ${variable}, ${lower}, ${upper})`);
      const output = result.text();
      return { ok: true, operation, input, output, latex: latexOf(result) };
    }

    if (operation === 'limit') {
      const point = options.point?.trim() || '0';
      const result = nerdamer(`limit(${input}, ${variable}, ${point})`);
      const output = result.text();
      return { ok: true, operation, input, output, latex: toLatex(output) };
    }

    if (operation === 'series') {
      const point = options.point?.trim() || '0';
      const order = Math.max(1, Math.min(12, Math.round(options.order ?? 5)));
      const result = nerdamer(`taylor(${input}, ${variable}, ${point}, ${order})`);
      const output = result.text();
      return { ok: true, operation, input, output, latex: toLatex(output) };
    }

    if (operation === 'simplify' || operation === 'expand' || operation === 'factor') {
      const result = nerdamer(`${operation}(${input})`);
      const output = result.text();
      return { ok: true, operation, input, output, latex: latexOf(result) };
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
