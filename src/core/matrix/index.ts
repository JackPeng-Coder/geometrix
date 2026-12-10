import { formatNumber } from '../math/format';

export interface Matrix {
  rows: number;
  cols: number;
  values: number[][];
}

export interface MatrixCommandResult {
  output: string;
  latex: string;
  steps: string[];
}

const MAX_SIZE = 8;

class Scanner {
  private index = 0;

  constructor(private readonly source: string) {}

  private skip(): void {
    while (/\s/.test(this.source[this.index] ?? '')) this.index += 1;
  }

  peek(): string | undefined {
    this.skip();
    return this.source[this.index];
  }

  take(char: string): boolean {
    if (this.peek() !== char) return false;
    this.index += 1;
    return true;
  }

  number(): number | null {
    this.skip();
    const match = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(this.source.slice(this.index));
    if (!match) return null;
    this.index += match[0].length;
    const value = Number(match[0]);
    return Number.isFinite(value) ? value : null;
  }

  atEnd(): boolean {
    this.skip();
    return this.index >= this.source.length;
  }
}

export function parseMatrix(source: string): Matrix | null {
  const scanner = new Scanner(source);
  const parseRows = (): number[][] | null => {
    if (!scanner.take('[')) return null;
    const rows: number[][] = [];
    while (!scanner.take(']')) {
      if (!scanner.take('[')) return null;
      const row: number[] = [];
      while (!scanner.take(']')) {
        const value = scanner.number();
        if (value === null) return null;
        row.push(value);
        if (scanner.take(']')) break;
        if (!scanner.take(',')) return null;
      }
      if (!row.length) return null;
      rows.push(row);
      if (scanner.take(']')) break;
      if (!scanner.take(',')) return null;
    }
    return rows.length ? rows : null;
  };

  const values = parseRows();
  if (!values || !scanner.atEnd()) return null;
  const cols = values[0]!.length;
  if (values.length > MAX_SIZE || cols > MAX_SIZE) return null;
  if (!values.every((row) => row.length === cols)) return null;
  return { rows: values.length, cols, values };
}

export function transpose(matrix: Matrix): Matrix {
  return {
    rows: matrix.cols,
    cols: matrix.rows,
    values: Array.from({ length: matrix.cols }, (_, row) =>
      Array.from({ length: matrix.rows }, (_, column) => matrix.values[column]![row]!),
    ),
  };
}

export function determinant(matrix: Matrix): number | null {
  if (matrix.rows !== matrix.cols) return null;
  const size = matrix.rows;
  const values = matrix.values.map((row) => [...row]);
  let result = 1;
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(values[row]![column]!) > Math.abs(values[pivot]![column]!)) pivot = row;
    }
    if (Math.abs(values[pivot]![column]!) < 1e-12) return 0;
    if (pivot !== column) {
      [values[pivot], values[column]] = [values[column]!, values[pivot]!];
      result *= -1;
    }
    const leading = values[column]![column]!;
    result *= leading;
    for (let row = column + 1; row < size; row += 1) {
      const factor = values[row]![column]! / leading;
      for (let next = column + 1; next < size; next += 1) {
        values[row]![next] = values[row]![next]! - factor * values[column]![next]!;
      }
    }
  }
  return Math.abs(result) < 1e-12 ? 0 : result;
}

export function inverse(matrix: Matrix): Matrix | null {
  if (matrix.rows !== matrix.cols) return null;
  const size = matrix.rows;
  const augmented = matrix.values.map((row, index) => [
    ...row,
    ...Array.from({ length: size }, (_, column) => (index === column ? 1 : 0)),
  ]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(augmented[row]![column]!) > Math.abs(augmented[pivot]![column]!)) pivot = row;
    }
    if (Math.abs(augmented[pivot]![column]!) < 1e-12) return null;
    if (pivot !== column) [augmented[pivot], augmented[column]] = [augmented[column]!, augmented[pivot]!];
    const leading = augmented[column]![column]!;
    for (let next = 0; next < size * 2; next += 1)
      augmented[column]![next] = augmented[column]![next]! / leading;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = augmented[row]![column]!;
      for (let next = 0; next < size * 2; next += 1) {
        augmented[row]![next] = augmented[row]![next]! - factor * augmented[column]![next]!;
      }
    }
  }
  return {
    rows: size,
    cols: size,
    values: augmented.map((row) => row.slice(size).map((value) => (Math.abs(value) < 1e-10 ? 0 : value))),
  };
}

export function rowReducedEchelon(matrix: Matrix): Matrix {
  const values = matrix.values.map((row) => [...row]);
  let pivotRow = 0;
  for (let column = 0; column < matrix.cols && pivotRow < matrix.rows; column += 1) {
    let pivot = pivotRow;
    for (let row = pivotRow + 1; row < matrix.rows; row += 1) {
      if (Math.abs(values[row]![column]!) > Math.abs(values[pivot]![column]!)) pivot = row;
    }
    if (Math.abs(values[pivot]![column]!) < 1e-12) continue;
    [values[pivot], values[pivotRow]] = [values[pivotRow]!, values[pivot]!];
    const leading = values[pivotRow]![column]!;
    for (let next = 0; next < matrix.cols; next += 1)
      values[pivotRow]![next] = values[pivotRow]![next]! / leading;
    for (let row = 0; row < matrix.rows; row += 1) {
      if (row === pivotRow) continue;
      const factor = values[row]![column]!;
      if (Math.abs(factor) < 1e-12) continue;
      for (let next = 0; next < matrix.cols; next += 1) {
        values[row]![next] = values[row]![next]! - factor * values[pivotRow]![next]!;
      }
    }
    pivotRow += 1;
  }
  return {
    rows: matrix.rows,
    cols: matrix.cols,
    values: values.map((row) => row.map((value) => (Math.abs(value) < 1e-10 ? 0 : value))),
  };
}

function formatCell(value: number): string {
  return formatNumber(value, 10);
}

export function matrixText(matrix: Matrix): string {
  return `[${matrix.values.map((row) => `[${row.map(formatCell).join(', ')}]`).join(', ')}]`;
}

export function matrixLatex(matrix: Matrix): string {
  return `\\begin{bmatrix}${matrix.values
    .map((row) => row.map((value) => formatCell(value)).join(' & '))
    .join(' \\\\ ')}\\end{bmatrix}`;
}

export function runMatrixCommand(input: string): MatrixCommandResult | null {
  const trimmed = input.trim();
  const functionMatch = /^(det|determinant|inv|inverse|transpose|trans|rref)\s*\(([\s\S]*)\)$/i.exec(trimmed);
  if (!functionMatch) {
    const matrix = parseMatrix(trimmed);
    if (!matrix) return null;
    return {
      output: matrixText(matrix),
      latex: matrixLatex(matrix),
      steps: [`Read as a ${matrix.rows} × ${matrix.cols} matrix.`],
    };
  }

  const operation = functionMatch[1]!.toLowerCase();
  const matrix = parseMatrix(functionMatch[2]!);
  if (!matrix) return null;
  const size = `${matrix.rows} × ${matrix.cols}`;
  if (operation === 'det' || operation === 'determinant') {
    const value = determinant(matrix);
    if (value === null) return { output: '', latex: '', steps: ['Determinants require a square matrix.'] };
    return {
      output: formatCell(value),
      latex: formatCell(value),
      steps: [`Read A as a ${size} matrix.`, 'Expand along the first row with Gaussian elimination.'],
    };
  }
  if (operation === 'inv' || operation === 'inverse') {
    const result = inverse(matrix);
    if (!result) return { output: '', latex: '', steps: ['The matrix is singular, so it has no inverse.'] };
    return {
      output: matrixText(result),
      latex: matrixLatex(result),
      steps: [`Read A as a ${size} matrix.`, 'Augment with the identity and row-reduce.'],
    };
  }
  if (operation === 'transpose' || operation === 'trans') {
    const result = transpose(matrix);
    return {
      output: matrixText(result),
      latex: matrixLatex(result),
      steps: [`Read A as a ${size} matrix.`, 'Swap rows and columns.'],
    };
  }
  const result = rowReducedEchelon(matrix);
  return {
    output: matrixText(result),
    latex: matrixLatex(result),
    steps: [`Read A as a ${size} matrix.`, 'Eliminate below and above each pivot.'],
  };
}
