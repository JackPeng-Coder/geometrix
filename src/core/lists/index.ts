import { formatNumber } from '../math/format';

export interface ListCommandResult {
  output: string;
  latex: string;
  steps: string[];
}

function listText(values: number[]): string {
  return `[${values.map((value) => formatNumber(value, 10)).join(', ')}]`;
}

function listLatex(values: number[]): string {
  return `\\left[${values.map((value) => formatNumber(value, 10)).join(',\\; ')}\\right]`;
}

export function parseList(source: string): number[] | null {
  const trimmed = source.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null;
  const inside = trimmed.slice(1, -1).trim();
  if (!inside) return [];
  const values = inside.split(',').map((part) => Number(part.trim()));
  if (values.length > 200 || values.some((value) => !Number.isFinite(value))) return null;
  return values;
}

function scalarValue(source: string): number | null {
  const trimmed = source.trim();
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function applyScalar(values: number[], operator: string, scalar: number): number[] | null {
  if (operator === '+') return values.map((value) => value + scalar);
  if (operator === '-') return values.map((value) => value - scalar);
  if (operator === '*') return values.map((value) => value * scalar);
  if (operator === '/') return scalar === 0 ? null : values.map((value) => value / scalar);
  return null;
}

function applyLists(a: number[], operator: string, b: number[]): number[] | null {
  if (a.length !== b.length) return null;
  if (operator === '+') return a.map((value, index) => value + b[index]!);
  if (operator === '-') return a.map((value, index) => value - b[index]!);
  if (operator === '*') return a.map((value, index) => value * b[index]!);
  if (operator === '/') {
    return b.some((value) => value === 0) ? null : a.map((value, index) => value / b[index]!);
  }
  return null;
}

export function runListCommand(input: string): ListCommandResult | null {
  const trimmed = input.trim();
  const command = /^(sum|total|mean|average|min|max|length|count|sort|reverse|median)\s*\(([\s\S]*)\)$/i.exec(
    trimmed,
  );
  if (command) {
    const values = parseList(command[2]!);
    if (!values || !values.length) return null;
    const name = command[1]!.toLowerCase();
    const sorted = [...values].sort((a, b) => a - b);
    if (name === 'sum' || name === 'total') {
      const total = values.reduce((sum, value) => sum + value, 0);
      return {
        output: formatNumber(total, 10),
        latex: formatNumber(total, 10),
        steps: [`Add the ${values.length} list entries.`],
      };
    }
    if (name === 'mean' || name === 'average') {
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
      return {
        output: formatNumber(mean, 10),
        latex: formatNumber(mean, 10),
        steps: [`Divide the sum by ${values.length}.`],
      };
    }
    if (name === 'min') {
      return {
        output: formatNumber(sorted[0]!, 10),
        latex: formatNumber(sorted[0]!, 10),
        steps: ['Take the smallest entry.'],
      };
    }
    if (name === 'max') {
      return {
        output: formatNumber(sorted[sorted.length - 1]!, 10),
        latex: formatNumber(sorted[sorted.length - 1]!, 10),
        steps: ['Take the largest entry.'],
      };
    }
    if (name === 'length' || name === 'count') {
      return {
        output: String(values.length),
        latex: String(values.length),
        steps: ['Count the entries.'],
      };
    }
    if (name === 'median') {
      const middle = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
      return {
        output: formatNumber(median, 10),
        latex: formatNumber(median, 10),
        steps: ['Sort the entries and take the middle value.'],
      };
    }
    if (name === 'sort') {
      return { output: listText(sorted), latex: listLatex(sorted), steps: ['Sort ascending.'] };
    }
    const reversed = [...values].reverse();
    return { output: listText(reversed), latex: listLatex(reversed), steps: ['Reverse the entries.'] };
  }

  const binary = /^(\[[^\]]*\])\s*([+\-*/])\s*(\[[^\]]*\]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)$/i.exec(
    trimmed,
  );
  if (binary) {
    const left = parseList(binary[1]!);
    const rightList = parseList(binary[3]!);
    const rightScalar = scalarValue(binary[3]!);
    if (!left) return null;
    const operator = binary[2]!;
    const result = rightList
      ? applyLists(left, operator, rightList)
      : rightScalar !== null
        ? applyScalar(left, operator, rightScalar)
        : null;
    if (!result) return null;
    return {
      output: listText(result),
      latex: listLatex(result),
      steps: [
        rightList
          ? `Apply ${operator} entry by entry.`
          : `Apply ${operator} ${formatNumber(rightScalar!, 10)} to every entry.`,
      ],
    };
  }

  const scalarFirst = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([+\-*/])\s*(\[[^\]]*\])$/i.exec(trimmed);
  if (scalarFirst) {
    const scalar = scalarValue(scalarFirst[1]!);
    const values = parseList(scalarFirst[3]!);
    if (scalar === null || !values) return null;
    const operator = scalarFirst[2]!;
    if (operator === '-' || operator === '/') return null;
    const result = applyScalar(values, operator, scalar);
    if (!result) return null;
    return {
      output: listText(result),
      latex: listLatex(result),
      steps: [`Apply ${operator} ${formatNumber(scalar, 10)} to every entry.`],
    };
  }

  const values = parseList(trimmed);
  if (!values) return null;
  return {
    output: listText(values),
    latex: listLatex(values),
    steps: [`Read a ${values.length}-entry list.`],
  };
}
