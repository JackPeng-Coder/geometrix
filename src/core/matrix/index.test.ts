import { describe, expect, it } from 'vitest';
import {
  determinant,
  inverse,
  matrixLatex,
  matrixText,
  parseMatrix,
  rowReducedEchelon,
  runMatrixCommand,
  transpose,
} from './index';

describe('matrix core', () => {
  it('parses rectangular matrices and rejects malformed input', () => {
    expect(parseMatrix('[[1, 2], [3, 4]]')).toEqual({
      rows: 2,
      cols: 2,
      values: [
        [1, 2],
        [3, 4],
      ],
    });
    expect(parseMatrix('[[1, 2], [3]]')).toBeNull();
    expect(parseMatrix('[[1, 2], [3, 4]')).toBeNull();
    expect(parseMatrix('[[a, b]]')).toBeNull();
    expect(parseMatrix('[[1, 2]] trailing')).toBeNull();
  });

  it('computes determinants and rejects non-square matrices', () => {
    expect(determinant(parseMatrix('[[1, 2], [3, 4]]')!)).toBeCloseTo(-2);
    expect(determinant(parseMatrix('[[2, 0, 1], [3, 0, 0], [5, 1, 1]]')!)).toBeCloseTo(3);
    expect(determinant(parseMatrix('[[1, 2, 3], [4, 5, 6]]')!)).toBeNull();
  });

  it('inverts matrices and detects singular ones', () => {
    const result = inverse(parseMatrix('[[2, 1], [1, 1]]')!);
    expect(result?.values[0]?.[0]).toBeCloseTo(1);
    expect(result?.values[1]?.[0]).toBeCloseTo(-1);
    expect(inverse(parseMatrix('[[1, 2], [2, 4]]')!)).toBeNull();
  });

  it('transposes and row-reduces matrices', () => {
    expect(transpose(parseMatrix('[[1, 2, 3], [4, 5, 6]]')!).values).toEqual([
      [1, 4],
      [2, 5],
      [3, 6],
    ]);
    expect(rowReducedEchelon(parseMatrix('[[1, 2], [3, 4]]')!).values).toEqual([
      [1, 0],
      [0, 1],
    ]);
  });

  it('formats text and LaTeX output', () => {
    const matrix = parseMatrix('[[1, 0.5], [0, -2]]')!;
    expect(matrixText(matrix)).toBe('[[1, 0.5], [0, -2]]');
    expect(matrixLatex(matrix)).toContain('\\begin{bmatrix}1 & 0.5 \\\\ 0 & -2\\end{bmatrix}');
  });
});

describe('runMatrixCommand', () => {
  it('handles determinants, inverses, transposes, and rref', () => {
    expect(runMatrixCommand('det([[1,2],[3,4]])')?.output).toBe('-2');
    expect(runMatrixCommand('inverse([[2,0],[0,4]])')?.output).toBe('[[0.5, 0], [0, 0.25]]');
    expect(runMatrixCommand('transpose([[1,2,3]])')?.output).toBe('[[1], [2], [3]]');
    expect(runMatrixCommand('rref([[1,2],[3,4]])')?.output).toBe('[[1, 0], [0, 1]]');
    expect(runMatrixCommand('[[1,2],[3,4]]')?.output).toBe('[[1, 2], [3, 4]]');
  });

  it('returns explanatory steps and singular messages', () => {
    expect(runMatrixCommand('det([[1,2],[3,4]])')?.steps).toHaveLength(2);
    const singular = runMatrixCommand('inv([[1,2],[2,4]])');
    expect(singular?.output).toBe('');
    expect(singular?.steps[0]).toContain('singular');
  });

  it('ignores ordinary CAS expressions', () => {
    expect(runMatrixCommand('x^2 + 1')).toBeNull();
    expect(runMatrixCommand('det(x)')).toBeNull();
  });
});
