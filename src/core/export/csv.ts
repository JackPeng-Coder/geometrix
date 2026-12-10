import type { DataPoint } from '../document/types';

function escapeCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(rows: Array<Array<string | number>>): string {
  return rows.map((row) => row.map((cell) => escapeCell(String(cell))).join(',')).join('\n');
}

export function dataToCsv(data: DataPoint[]): string {
  const rows: Array<[string, string]> = [['x', 'y']];
  for (const point of data) {
    rows.push([
      Number.isFinite(point.x) ? String(point.x) : '',
      Number.isFinite(point.y) ? String(point.y) : '',
    ]);
  }
  return toCsv(rows);
}
