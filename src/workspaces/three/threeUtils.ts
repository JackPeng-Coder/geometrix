import type { CompiledExpression } from '../../core/math/ast';
import { compile, parse } from '../../core/math';

export function stripSurfaceSource(source: string): string {
  return source
    .trim()
    .replace(/^\s*z\s*=\s*/i, '')
    .replace(/^\s*f\s*\(\s*x\s*,\s*y\s*\)\s*=\s*/i, '');
}

export function compileSurface(source: string): CompiledExpression | null {
  const body = stripSurfaceSource(source);
  if (!body) return null;
  try {
    const result = parse(body);
    if (!result.ok) return null;
    return compile(result.ast, ['x', 'y', 'time']);
  } catch {
    return null;
  }
}

function splitTopLevel(source: string): string[] | null {
  const trimmed = source.trim();
  if (!trimmed.startsWith('(') || !trimmed.endsWith(')')) return null;
  const inside = trimmed.slice(1, -1);
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < inside.length; index += 1) {
    const char = inside[index];
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (char === ',' && depth === 0) {
      parts.push(inside.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(inside.slice(start).trim());
  return parts.length === 3 && parts.every(Boolean) ? parts : null;
}

export function parseCurve3D(
  source: string,
): { x: CompiledExpression; y: CompiledExpression; z: CompiledExpression } | null {
  const parts = splitTopLevel(source);
  if (!parts) return null;
  const compiled: CompiledExpression[] = [];
  for (const part of parts) {
    try {
      const result = parse(part);
      if (!result.ok) return null;
      compiled.push(compile(result.ast, ['t', 'time']));
    } catch {
      return null;
    }
  }
  return { x: compiled[0]!, y: compiled[1]!, z: compiled[2]! };
}

export function stripImplicitSource(source: string): string {
  return source
    .trim()
    .replace(/^\s*F\s*\(\s*x\s*,\s*y\s*,\s*z\s*\)\s*=\s*/i, '')
    .replace(/\s*=\s*0\s*$/, '')
    .trim();
}

export function compileImplicitSurface(source: string): CompiledExpression | null {
  const body = stripImplicitSource(source);
  if (!body) return null;
  try {
    const result = parse(body);
    if (!result.ok) return null;
    return compile(result.ast, ['x', 'y', 'z', 'time']);
  } catch {
    return null;
  }
}

export function parseParametricSurface(
  source: string,
): { x: CompiledExpression; y: CompiledExpression; z: CompiledExpression } | null {
  const parts = splitTopLevel(source);
  if (!parts) return null;
  const compiled: CompiledExpression[] = [];
  for (const part of parts) {
    try {
      const result = parse(part);
      if (!result.ok) return null;
      compiled.push(compile(result.ast, ['u', 'v', 'time']));
    } catch {
      return null;
    }
  }
  return { x: compiled[0]!, y: compiled[1]!, z: compiled[2]! };
}

export function defaultCurveSource(): string {
  return '(cos(t), sin(t), t / 4)';
}

export function defaultAnimatedCurveSource(): string {
  return '(cos(t), sin(t), time + t / 4)';
}

export function defaultParametricSurfaceSource(): string {
  return '((2 + cos(v)) cos(u), (2 + cos(v)) sin(u), sin(v))';
}

export function defaultImplicitSurfaceSource(): string {
  return 'x^2 + y^2 + z^2 - 4';
}
