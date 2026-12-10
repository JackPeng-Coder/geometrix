import type { AngleMode } from '../math/ast';
import { detectExpression } from './detect';

export interface ExpressionImportError {
  line: number;
  source: string;
  message: string;
}

export interface ExpressionImportResult {
  sources: string[];
  errors: ExpressionImportError[];
}

const LATEX_FUNCTIONS = [
  'sin',
  'cos',
  'tan',
  'sec',
  'csc',
  'cot',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'abs',
  'exp',
  'ln',
  'log',
  'min',
  'max',
];

function replaceFractions(source: string): string {
  let value = source;
  for (let guard = 0; guard < 8; guard += 1) {
    const next = value.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))');
    if (next === value) break;
    value = next;
  }
  return value;
}

function replaceSqrt(source: string): string {
  let value = source;
  for (let guard = 0; guard < 8; guard += 1) {
    const next = value.replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)');
    if (next === value) break;
    value = next;
  }
  return value;
}

/** Converts common Desmos/LaTeX and GeoGebra line conventions into app syntax. */
export function normalizeImportedExpression(source: string): string {
  let value = source.trim();
  value = value
    .replace(/^[•*]\s*/, '')
    .replace(/^[A-Za-z][A-Za-z0-9_]*\s*:\s*(?=[A-Za-z0-9(])/, '')
    .replace(/^\$+|\$+$/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\[,;:!]/g, ' ')
    .replace(/\\quad|\\qquad/g, ' ')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\pi(?![A-Za-z])/g, 'pi')
    .replace(/\\theta(?![A-Za-z])/g, 'theta')
    .replace(/\\alpha(?![A-Za-z])/g, 'alpha')
    .replace(/\\beta(?![A-Za-z])/g, 'beta')
    .replace(/\\le(?![A-Za-z])/g, '<=')
    .replace(/\\ge(?![A-Za-z])/g, '>=')
    .replace(/\\ne(?![A-Za-z])/g, '!=')
    .replace(/\\operatorname\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\mathrm\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\text\s*\{([^{}]*)\}/g, '$1');
  for (const name of LATEX_FUNCTIONS) {
    value = value.replace(new RegExp(`\\\\${name}(?![A-Za-z])`, 'g'), name);
  }
  value = replaceFractions(value);
  value = replaceSqrt(value);
  value = value
    .replace(/\^\s*\{([^{}]*)\}/g, '^($1)')
    .replace(/_\s*\{([^{}]*)\}/g, '')
    .replace(/[\u2212]/g, '-')
    .replace(/[\u00D7]/g, '*')
    .replace(/[\u00F7]/g, '/')
    .replace(/[\u03C0]/g, 'pi')
    .replace(/[\u03B8]/g, 'theta')
    .replace(/\s+/g, ' ')
    .trim();
  return value;
}

export function importExpressions(
  text: string,
  options: { angleMode?: AngleMode } = {},
): ExpressionImportResult {
  const sources: string[] = [];
  const errors: ExpressionImportError[] = [];
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/).slice(0, 200);
  lines.forEach((raw, index) => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) return;
    const source = normalizeImportedExpression(trimmed);
    if (!source) return;
    if (source.length > 400) {
      errors.push({ line: index + 1, source: trimmed, message: 'Expression is too long.' });
      return;
    }
    if (seen.has(source)) return;
    const detected = detectExpression(source, { angleMode: options.angleMode ?? 'rad' });
    if (detected.kind === 'empty' || detected.kind === 'invalid') {
      errors.push({
        line: index + 1,
        source: trimmed,
        message: detected.error?.message ?? 'Invalid expression.',
      });
      return;
    }
    seen.add(source);
    sources.push(source);
  });
  return { sources: sources.slice(0, 100), errors };
}
