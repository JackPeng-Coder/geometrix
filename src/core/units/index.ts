import { formatNumber } from '../math/format';

export interface UnitCommandResult {
  output: string;
  latex: string;
  steps: string[];
}

interface UnitDefinition {
  category: 'length' | 'mass' | 'time' | 'volume';
  factor: number;
  symbol: string;
}

const UNITS: Record<string, UnitDefinition> = {
  m: { category: 'length', factor: 1, symbol: 'm' },
  meter: { category: 'length', factor: 1, symbol: 'm' },
  meters: { category: 'length', factor: 1, symbol: 'm' },
  metre: { category: 'length', factor: 1, symbol: 'm' },
  metres: { category: 'length', factor: 1, symbol: 'm' },
  km: { category: 'length', factor: 1000, symbol: 'km' },
  kilometer: { category: 'length', factor: 1000, symbol: 'km' },
  kilometers: { category: 'length', factor: 1000, symbol: 'km' },
  cm: { category: 'length', factor: 0.01, symbol: 'cm' },
  mm: { category: 'length', factor: 0.001, symbol: 'mm' },
  in: { category: 'length', factor: 0.0254, symbol: 'in' },
  inch: { category: 'length', factor: 0.0254, symbol: 'in' },
  inches: { category: 'length', factor: 0.0254, symbol: 'in' },
  ft: { category: 'length', factor: 0.3048, symbol: 'ft' },
  foot: { category: 'length', factor: 0.3048, symbol: 'ft' },
  feet: { category: 'length', factor: 0.3048, symbol: 'ft' },
  yd: { category: 'length', factor: 0.9144, symbol: 'yd' },
  yard: { category: 'length', factor: 0.9144, symbol: 'yd' },
  yards: { category: 'length', factor: 0.9144, symbol: 'yd' },
  mi: { category: 'length', factor: 1609.344, symbol: 'mi' },
  mile: { category: 'length', factor: 1609.344, symbol: 'mi' },
  miles: { category: 'length', factor: 1609.344, symbol: 'mi' },
  kg: { category: 'mass', factor: 1, symbol: 'kg' },
  g: { category: 'mass', factor: 0.001, symbol: 'g' },
  gram: { category: 'mass', factor: 0.001, symbol: 'g' },
  grams: { category: 'mass', factor: 0.001, symbol: 'g' },
  mg: { category: 'mass', factor: 0.000001, symbol: 'mg' },
  lb: { category: 'mass', factor: 0.45359237, symbol: 'lb' },
  lbs: { category: 'mass', factor: 0.45359237, symbol: 'lb' },
  pound: { category: 'mass', factor: 0.45359237, symbol: 'lb' },
  pounds: { category: 'mass', factor: 0.45359237, symbol: 'lb' },
  oz: { category: 'mass', factor: 0.028349523125, symbol: 'oz' },
  s: { category: 'time', factor: 1, symbol: 's' },
  sec: { category: 'time', factor: 1, symbol: 's' },
  second: { category: 'time', factor: 1, symbol: 's' },
  seconds: { category: 'time', factor: 1, symbol: 's' },
  min: { category: 'time', factor: 60, symbol: 'min' },
  minute: { category: 'time', factor: 60, symbol: 'min' },
  minutes: { category: 'time', factor: 60, symbol: 'min' },
  h: { category: 'time', factor: 3600, symbol: 'h' },
  hr: { category: 'time', factor: 3600, symbol: 'h' },
  hour: { category: 'time', factor: 3600, symbol: 'h' },
  hours: { category: 'time', factor: 3600, symbol: 'h' },
  day: { category: 'time', factor: 86400, symbol: 'day' },
  days: { category: 'time', factor: 86400, symbol: 'day' },
  l: { category: 'volume', factor: 1, symbol: 'L' },
  liter: { category: 'volume', factor: 1, symbol: 'L' },
  liters: { category: 'volume', factor: 1, symbol: 'L' },
  litre: { category: 'volume', factor: 1, symbol: 'L' },
  ml: { category: 'volume', factor: 0.001, symbol: 'mL' },
  gal: { category: 'volume', factor: 3.785411784, symbol: 'gal' },
  gallon: { category: 'volume', factor: 3.785411784, symbol: 'gal' },
  gallons: { category: 'volume', factor: 3.785411784, symbol: 'gal' },
};

const TEMPERATURE = new Set(['c', '°c', 'f', '°f', 'k']);

function unitKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, '');
}

function convertTemperature(value: number, from: string, to: string): number {
  const celsius =
    from === 'c' || from === '°c'
      ? value
      : from === 'f' || from === '°f'
        ? ((value - 32) * 5) / 9
        : value - 273.15;
  if (to === 'c' || to === '°c') return celsius;
  if (to === 'f' || to === '°f') return (celsius * 9) / 5 + 32;
  return celsius + 273.15;
}

function splitArguments(source: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    else if (char === ',' && depth === 0) {
      parts.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(source.slice(start).trim());
  return parts.filter(Boolean);
}

interface Quantity {
  value: number;
  unit: string;
}

function parseQuantity(source: string): Quantity | null {
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-zA-Z°]+)$/.exec(source.trim());
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? { value, unit: match[2]! } : null;
}

function resolveUnit(unit: string): UnitDefinition | 'temperature' | null {
  const key = unitKey(unit);
  if (TEMPERATURE.has(key)) return 'temperature';
  return UNITS[key] ?? null;
}

export function runUnitCommand(input: string): UnitCommandResult | null {
  const trimmed = input.trim();
  let args: string[] | null = null;
  const convert = /^convert\s*\(([\s\S]*)\)$/i.exec(trimmed);
  if (convert) {
    args = splitArguments(convert[1]!);
    if (args.length === 2) {
      const quantity = parseQuantity(args[0]!);
      if (quantity) args = [String(quantity.value), quantity.unit, args[1]!];
    }
  } else {
    const natural = /^(.+?)\s+(?:to|in|into)\s+([a-zA-Z°]+)$/i.exec(trimmed);
    if (natural) {
      const quantity = parseQuantity(natural[1]!);
      if (quantity) args = [String(quantity.value), quantity.unit, natural[2]!];
    }
  }
  if (!args || args.length !== 3) return null;
  const value = Number(args[0]);
  const from = resolveUnit(args[1]!);
  const to = resolveUnit(args[2]!);
  if (!Number.isFinite(value) || !from || !to) return null;
  const fromTemperature = from === 'temperature';
  const toTemperature = to === 'temperature';
  if (fromTemperature !== toTemperature) return null;
  if (!fromTemperature && (from as UnitDefinition).category !== (to as UnitDefinition).category) return null;
  const result = fromTemperature
    ? convertTemperature(value, unitKey(args[1]!), unitKey(args[2]!))
    : (value * (from as UnitDefinition).factor) / (to as UnitDefinition).factor;
  const targetKey = unitKey(args[2]!);
  const toSymbol = toTemperature
    ? targetKey === 'k'
      ? 'K'
      : `°${targetKey.replace('°', '').toUpperCase()}`
    : (to as UnitDefinition).symbol;
  const output = `${formatNumber(result, 8)} ${toSymbol}`;
  return {
    output,
    latex: `${formatNumber(result, 8)}\\;\\mathrm{${toSymbol.replace(/°/g, '^{\\circ}')}}`,
    steps: [
      `Convert ${formatNumber(value, 8)} ${args[1]!.trim()} to ${toSymbol}.`,
      fromTemperature
        ? 'Apply the affine temperature conversion.'
        : `Multiply by the ratio of the ${(from as UnitDefinition).category} factors.`,
    ],
  };
}
