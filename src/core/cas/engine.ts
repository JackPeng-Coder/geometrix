import nerdamer from 'nerdamer';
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

function toLatex(text: string): string {
  try {
    return latexOf(nerdamer(text));
  } catch {
    return `\\text{${escapeLatex(text)}}`;
  }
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
  const parts = inside.split(',').map((part) => part.trim()).filter(Boolean);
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
    return fail(operation, input, 'The variable must be a letter followed by letters, digits, or underscores.');
  }

  try {
    if (operation === 'solve') {
      const equation = splitEquation(input);
      const solutions = nerdamer.solve(equation, variable);
      const output = solutions.toString();
      return {
        ok: true,
        operation,
        input,
        output,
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
