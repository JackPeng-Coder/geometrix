export function formatNumber(value: number, digits = 4): string {
  if (!Number.isFinite(value)) return '—';
  if (Object.is(value, -0)) return '0';
  const absolute = Math.abs(value);
  if (Number.isInteger(value) && absolute < 1e12) return value.toString();
  if (absolute !== 0 && (absolute < 1e-4 || absolute >= 1e7)) {
    return value.toExponential(Math.min(6, Math.max(2, digits - 1))).replace('e+', 'e');
  }
  const fixed = value.toFixed(digits);
  return fixed.replace(/\.?0+$/, '');
}

export function formatRange(value: number): string {
  return formatNumber(value, 3);
}

export function formatDegrees(value: number): string {
  return `${formatNumber(value, 2)}°`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
