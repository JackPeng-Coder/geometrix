import nerdamer from 'nerdamer';
import { formatNumber } from '../math/format';

export interface InequalitySolution {
  text: string;
  latex: string;
  steps: string[];
}

type Operator = '<' | '<=' | '>' | '>=';

function splitComparison(input: string): { left: string; right: string; operator: Operator } | null {
  let depth = 0;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]!;
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (char === '<' || char === '>')) {
      const two = `${char}${input[index + 1] ?? ''}`;
      const operator = (two === '<=' || two === '>=' ? two : char) as Operator;
      return {
        left: input.slice(0, index).trim(),
        right: input.slice(index + operator.length).trim(),
        operator,
      };
    }
  }
  return null;
}

function numericValue(text: string): number | null {
  const trimmed = text.trim();
  const fraction = /^([+-]?\d+)\s*\/\s*(\d+)$/.exec(trimmed);
  if (fraction) {
    const numerator = Number(fraction[1]);
    const denominator = Number(fraction[2]);
    return denominator !== 0 && Number.isFinite(numerator / denominator) ? numerator / denominator : null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function solvePoints(equation: string, variable: string): number[] {
  const raw = nerdamer.solve(equation, variable).toString();
  const inside = raw.replace(/^\{/, '').replace(/\}$/, '').trim();
  if (!inside) return [];
  const points: number[] = [];
  for (const part of inside.split(',')) {
    const value = numericValue(nerdamer(part.trim()).evaluate().text());
    if (value !== null && !points.some((point) => Math.abs(point - value) < 1e-8)) {
      points.push(value);
    }
  }
  return points;
}

function evaluateAt(expression: string, variable: string, value: number): number | null {
  try {
    const parsed = nerdamer(expression) as unknown as {
      sub: (name: string, replacement: string) => { evaluate: () => { text: () => string } };
    };
    const text = parsed.sub(variable, String(value)).evaluate().text();
    return numericValue(text);
  } catch {
    return null;
  }
}

function denominatorPoints(expression: string, variable: string): number[] {
  const pattern = /\/\s*(\([^()]*\)|[a-zA-Z][a-zA-Z0-9_]*)/g;
  const points: number[] = [];
  for (const match of expression.matchAll(pattern)) {
    const denominator = match[1]?.trim();
    if (!denominator || !denominator.includes(variable)) continue;
    for (const point of solvePoints(`${denominator} = 0`, variable)) {
      if (!points.some((existing) => Math.abs(existing - point) < 1e-8)) points.push(point);
    }
  }
  return points;
}

function finite(value: number): string {
  return formatNumber(value, 6);
}

function intervalText(
  left: number | null,
  right: number | null,
  leftIncluded: boolean,
  rightIncluded: boolean,
): string {
  return `${left === null ? '(' : leftIncluded ? '[' : '('}${left === null ? '−∞' : finite(left)}, ${
    right === null ? '∞' : finite(right)
  }${right === null ? ')' : rightIncluded ? ']' : ')'}`;
}

function intervalLatex(
  left: number | null,
  right: number | null,
  leftIncluded: boolean,
  rightIncluded: boolean,
): string {
  return `\\left${left === null ? '(' : leftIncluded ? '[' : '('}${
    left === null ? '-\\infty' : finite(left)
  },\\, ${right === null ? '\\infty' : finite(right)}\\right${right === null ? ')' : rightIncluded ? ']' : ')'}`;
}

export function solveInequality(rawInput: string, variable: string): InequalitySolution {
  const input = rawInput.trim();
  const split = splitComparison(input);
  if (!split) throw new Error('Enter an inequality using <, <=, >, or >=.');
  const expression = `(${split.left}) - (${split.right})`;
  const roots = solvePoints(`${expression} = 0`, variable);
  const poles = denominatorPoints(expression, variable);
  const points = [...new Set([...roots, ...poles])].sort((a, b) => a - b);
  const nonStrict = split.operator === '<=' || split.operator === '>=';
  const wantPositive = split.operator === '>' || split.operator === '>=';
  const matches = (value: number | null): boolean => value !== null && (wantPositive ? value > 0 : value < 0);
  const isRoot = (value: number): boolean =>
    roots.some((root) => Math.abs(root - value) < 1e-7) &&
    !poles.some((pole) => Math.abs(pole - value) < 1e-7);
  const include = (value: number): boolean => nonStrict && isRoot(value);

  const intervals: Array<{ left: number | null; right: number | null }> = [];
  if (points.length === 0) {
    if (matches(evaluateAt(expression, variable, 0))) intervals.push({ left: null, right: null });
  } else {
    for (let index = 0; index <= points.length; index += 1) {
      const left = index === 0 ? null : points[index - 1]!;
      const right = index === points.length ? null : points[index]!;
      const sample =
        left === null && right === null
          ? 0
          : left === null
            ? right! - 1
            : right === null
              ? left + 1
              : (left + right) / 2;
      if (matches(evaluateAt(expression, variable, sample))) intervals.push({ left, right });
    }
  }

  if (!intervals.length) {
    return {
      text: 'No solution',
      latex: '\\varnothing',
      steps: [
        'Move all terms to one side.',
        `Critical points: ${points.length ? points.map(finite).join(', ') : 'none'}.`,
        'Test the sign on each interval.',
        'No interval satisfies the inequality.',
      ],
    };
  }

  const text = intervals
    .map((interval) =>
      intervalText(
        interval.left,
        interval.right,
        interval.left !== null && include(interval.left),
        interval.right !== null && include(interval.right),
      ),
    )
    .join(' ∪ ');
  const latex = intervals
    .map((interval) =>
      intervalLatex(
        interval.left,
        interval.right,
        interval.left !== null && include(interval.left),
        interval.right !== null && include(interval.right),
      ),
    )
    .join('\\cup ');

  return {
    text,
    latex,
    steps: [
      'Move all terms to one side.',
      `Critical points: ${points.length ? points.map(finite).join(', ') : 'none'}.`,
      'Test the sign on each interval.',
      `Solution: ${text}`,
    ],
  };
}
