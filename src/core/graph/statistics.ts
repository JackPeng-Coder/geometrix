export interface SummaryStats {
  count: number;
  mean: number;
  median: number;
  stdDev: number;
  q1: number;
  q3: number;
  min: number;
  max: number;
}

export interface HistogramBin {
  from: number;
  to: number;
  count: number;
}

function median(sorted: number[]): number {
  if (!sorted.length) return Number.NaN;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** Tukey hinges: exclude the overall median for odd-sized samples. */
function quartiles(sorted: number[]): { q1: number; q3: number } {
  if (sorted.length === 1) return { q1: sorted[0]!, q3: sorted[0]! };
  const lower = sorted.slice(0, Math.floor(sorted.length / 2));
  const upper = sorted.slice(Math.ceil(sorted.length / 2));
  return { q1: median(lower), q3: median(upper) };
}

export function summarize(values: number[]): SummaryStats | null {
  const finite = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!finite.length) return null;
  const count = finite.length;
  const sum = finite.reduce((total, value) => total + value, 0);
  const mean = sum / count;
  const variance =
    count > 1 ? finite.reduce((total, value) => total + (value - mean) ** 2, 0) / (count - 1) : 0;
  const { q1, q3 } = quartiles(finite);
  return {
    count,
    mean,
    median: median(finite),
    stdDev: Math.sqrt(variance),
    q1,
    q3,
    min: finite[0]!,
    max: finite[count - 1]!,
  };
}

export function histogram(values: number[], requestedBins?: number): HistogramBin[] {
  const finite = values.filter((value) => Number.isFinite(value));
  if (!finite.length) return [];
  const count = Math.max(1, Math.min(20, Math.round(requestedBins ?? Math.ceil(Math.sqrt(finite.length)))));
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min;
  const padding = span < 1e-12 ? Math.max(0.5, Math.abs(min) * 0.1 || 0.5) : 0;
  const start = min - padding;
  const end = max + padding;
  const width = (end - start) / count;
  const bins = Array.from({ length: count }, (_, index) => ({
    from: start + index * width,
    to: start + (index + 1) * width,
    count: 0,
  }));
  for (const value of finite) {
    const index = value === end ? count - 1 : Math.min(count - 1, Math.floor((value - start) / width));
    const bin = bins[Math.max(0, index)];
    if (bin) bin.count += 1;
  }
  return bins;
}
