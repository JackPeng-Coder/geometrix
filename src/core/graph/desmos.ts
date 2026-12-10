import type { ViewportState } from '../document/types';
import { evaluate } from '../math';
import { detectExpression } from './detect';
import { normalizeImportedExpression } from './import';

export interface DesmosExpression {
  source: string;
  color?: string;
  hidden: boolean;
}

export interface DesmosPoint {
  x: number;
  y: number;
}

export interface DesmosSkip {
  index: number;
  type: string;
  reason: string;
}

export interface DesmosImportResult {
  ok: boolean;
  expressions: DesmosExpression[];
  data: DesmosPoint[];
  viewport?: ViewportState;
  skipped: DesmosSkip[];
  error?: string;
}

const MAX_EXPRESSIONS = 100;
const MAX_POINTS = 2000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function color(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
}

function numericCell(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const normalized = normalizeImportedExpression(value);
  if (!normalized) return null;
  try {
    const result = evaluate(normalized, {});
    return Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

function viewportOf(graph: unknown): ViewportState | undefined {
  if (!isRecord(graph) || !isRecord(graph.viewport)) return undefined;
  const raw = graph.viewport;
  const xMin = Number(raw.xmin);
  const xMax = Number(raw.xmax);
  const yMin = Number(raw.ymin);
  const yMax = Number(raw.ymax);
  if (
    ![xMin, xMax, yMin, yMax].every((value) => Number.isFinite(value)) ||
    xMin >= xMax ||
    yMin >= yMax ||
    Math.abs(xMax - xMin) > 1e9 ||
    Math.abs(yMax - yMin) > 1e9
  ) {
    return undefined;
  }
  return { xMin, xMax, yMin, yMax };
}

export function parseDesmosState(textValue: string): DesmosImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(textValue);
  } catch {
    return { ok: false, expressions: [], data: [], skipped: [], error: 'The file is not valid JSON.' };
  }
  if (!isRecord(parsed)) {
    return {
      ok: false,
      expressions: [],
      data: [],
      skipped: [],
      error: 'Expected a Desmos graph-state object.',
    };
  }
  const rawExpressions =
    isRecord(parsed.expressions) && Array.isArray(parsed.expressions.list)
      ? parsed.expressions.list
      : isRecord(parsed.graph) &&
          isRecord(parsed.graph.expressions) &&
          Array.isArray(parsed.graph.expressions.list)
        ? parsed.graph.expressions.list
        : null;
  if (!rawExpressions) {
    return {
      ok: false,
      expressions: [],
      data: [],
      skipped: [],
      error: 'The graph state has no expressions.list.',
    };
  }
  const expressions: DesmosExpression[] = [];
  const data: DesmosPoint[] = [];
  const skipped: DesmosSkip[] = [];
  const seen = new Set<string>();

  rawExpressions.slice(0, 500).forEach((value, index) => {
    if (!isRecord(value)) {
      skipped.push({ index, type: 'unknown', reason: 'Unsupported item.' });
      return;
    }
    const type = typeof value.type === 'string' ? value.type : 'expression';
    if (type === 'expression') {
      const latex = typeof value.latex === 'string' ? value.latex.trim() : '';
      if (!latex) {
        skipped.push({ index, type, reason: 'Empty expression.' });
        return;
      }
      const source = normalizeImportedExpression(latex);
      if (!source) {
        skipped.push({ index, type, reason: 'Empty expression.' });
        return;
      }
      if (source.length > 400) {
        skipped.push({ index, type, reason: 'Expression is too long.' });
        return;
      }
      if (seen.has(source)) {
        skipped.push({ index, type, reason: 'Duplicate expression.' });
        return;
      }
      const detected = detectExpression(source);
      if (detected.kind === 'empty' || detected.kind === 'invalid') {
        skipped.push({
          index,
          type,
          reason: `Invalid expression: ${detected.error?.message ?? 'Invalid expression.'}`,
        });
        return;
      }
      if (expressions.length >= MAX_EXPRESSIONS) {
        skipped.push({ index, type, reason: 'Expression limit reached.' });
        return;
      }
      seen.add(source);
      expressions.push({
        source,
        hidden: value.hidden === true,
        ...(color(value.color) ? { color: color(value.color) } : {}),
      });
      return;
    }
    if (type === 'table') {
      if (!Array.isArray(value.columns) || value.columns.length < 2) {
        skipped.push({ index, type, reason: 'A table needs at least two columns.' });
        return;
      }
      const xColumn = isRecord(value.columns[0]) ? value.columns[0] : null;
      const yColumn = isRecord(value.columns[1]) ? value.columns[1] : null;
      const xValues = xColumn && Array.isArray(xColumn.values) ? xColumn.values : [];
      const yValues = yColumn && Array.isArray(yColumn.values) ? yColumn.values : [];
      if (!xValues.length || !yValues.length) {
        skipped.push({ index, type, reason: 'The table has no values.' });
        return;
      }
      const count = Math.min(xValues.length, yValues.length);
      let added = 0;
      for (let row = 0; row < count; row += 1) {
        const x = numericCell(xValues[row]);
        const y = numericCell(yValues[row]);
        if (x === null || y === null) continue;
        if (data.length >= MAX_POINTS) break;
        data.push({ x, y });
        added += 1;
      }
      if (!added) skipped.push({ index, type, reason: 'No valid numeric rows.' });
      return;
    }
    skipped.push({ index, type, reason: `Unsupported item type "${type}".` });
  });

  return {
    ok: true,
    expressions,
    data,
    ...(viewportOf(parsed.graph) ? { viewport: viewportOf(parsed.graph) } : {}),
    skipped,
  };
}
