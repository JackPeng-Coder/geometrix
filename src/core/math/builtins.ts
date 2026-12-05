import type { AngleMode } from './ast';

export interface BuiltinFunction {
  minArgs: number;
  maxArgs: number;
  call: (args: number[], angleMode: AngleMode) => number;
}

export const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  τ: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
  φ: (1 + Math.sqrt(5)) / 2,
  infinity: Number.POSITIVE_INFINITY,
  inf: Number.POSITIVE_INFINITY,
};

function toRadians(value: number, mode: AngleMode): number {
  return mode === 'deg' ? (value * Math.PI) / 180 : value;
}

function fromRadians(value: number, mode: AngleMode): number {
  return mode === 'deg' ? (value * 180) / Math.PI : value;
}

function factorial(value: number): number {
  if (!Number.isFinite(value) || value < 0 || Math.floor(value) !== value) return Number.NaN;
  if (value > 170) return Number.POSITIVE_INFINITY;
  let result = 1;
  for (let i = 2; i <= value; i += 1) result *= i;
  return result;
}

function gcd2(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

function lcm2(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return Math.abs((a * b) / gcd2(a, b));
}

function combinatoric(n: number, r: number): number {
  if (!Number.isFinite(n) || !Number.isFinite(r)) return Number.NaN;
  const nn = Math.trunc(n);
  const rr = Math.trunc(r);
  if (rr < 0 || rr > nn) return 0;
  return factorial(nn) / (factorial(rr) * factorial(nn - rr));
}

function define(
  names: string[],
  minArgs: number,
  maxArgs: number,
  call: (args: number[], angleMode: AngleMode) => number,
): Record<string, BuiltinFunction> {
  return Object.fromEntries(names.map((name) => [name, { minArgs, maxArgs, call }]));
}

export const FUNCTIONS: Record<string, BuiltinFunction> = {
  ...define(['sin', 'sen'], 1, 1, ([x], mode) => Math.sin(toRadians(x ?? Number.NaN, mode))),
  ...define(['cos'], 1, 1, ([x], mode) => Math.cos(toRadians(x ?? Number.NaN, mode))),
  ...define(['tan'], 1, 1, ([x], mode) => Math.tan(toRadians(x ?? Number.NaN, mode))),
  ...define(['sec'], 1, 1, ([x], mode) => 1 / Math.cos(toRadians(x ?? Number.NaN, mode))),
  ...define(['csc'], 1, 1, ([x], mode) => 1 / Math.sin(toRadians(x ?? Number.NaN, mode))),
  ...define(['cot'], 1, 1, ([x], mode) => 1 / Math.tan(toRadians(x ?? Number.NaN, mode))),
  ...define(['asin', 'arcsin'], 1, 1, ([x], mode) => fromRadians(Math.asin(x ?? Number.NaN), mode)),
  ...define(['acos', 'arccos'], 1, 1, ([x], mode) => fromRadians(Math.acos(x ?? Number.NaN), mode)),
  ...define(['atan', 'arctan'], 1, 1, ([x], mode) => fromRadians(Math.atan(x ?? Number.NaN), mode)),
  ...define(['atan2'], 2, 2, ([y, x], mode) => fromRadians(Math.atan2(y ?? Number.NaN, x ?? Number.NaN), mode)),
  ...define(['sinh'], 1, 1, ([x]) => Math.sinh(x ?? Number.NaN)),
  ...define(['cosh'], 1, 1, ([x]) => Math.cosh(x ?? Number.NaN)),
  ...define(['tanh'], 1, 1, ([x]) => Math.tanh(x ?? Number.NaN)),
  ...define(['asinh'], 1, 1, ([x]) => Math.asinh(x ?? Number.NaN)),
  ...define(['acosh'], 1, 1, ([x]) => Math.acosh(x ?? Number.NaN)),
  ...define(['atanh'], 1, 1, ([x]) => Math.atanh(x ?? Number.NaN)),
  ...define(['ln'], 1, 1, ([x]) => Math.log(x ?? Number.NaN)),
  ...define(['log'], 1, 2, ([a, b]) =>
    b === undefined
      ? Math.log10(a ?? Number.NaN)
      : Math.log(b ?? Number.NaN) / Math.log(a ?? Number.NaN),
  ),
  ...define(['log2'], 1, 1, ([x]) => Math.log2(x ?? Number.NaN)),
  ...define(['log10'], 1, 1, ([x]) => Math.log10(x ?? Number.NaN)),
  ...define(['sqrt'], 1, 1, ([x]) => Math.sqrt(x ?? Number.NaN)),
  ...define(['cbrt'], 1, 1, ([x]) => Math.cbrt(x ?? Number.NaN)),
  ...define(['abs'], 1, 1, ([x]) => Math.abs(x ?? Number.NaN)),
  ...define(['exp'], 1, 1, ([x]) => Math.exp(x ?? Number.NaN)),
  ...define(['floor'], 1, 1, ([x]) => Math.floor(x ?? Number.NaN)),
  ...define(['ceil'], 1, 1, ([x]) => Math.ceil(x ?? Number.NaN)),
  ...define(['round'], 1, 1, ([x]) => Math.round(x ?? Number.NaN)),
  ...define(['trunc'], 1, 1, ([x]) => Math.trunc(x ?? Number.NaN)),
  ...define(['sign'], 1, 1, ([x]) => Math.sign(x ?? Number.NaN)),
  ...define(['min'], 1, 32, (args) => Math.min(...args)),
  ...define(['max'], 1, 32, (args) => Math.max(...args)),
  ...define(['mod'], 2, 2, ([a, b]) => {
    const divisor = b ?? Number.NaN;
    return divisor === 0 ? Number.NaN : (a ?? Number.NaN) - divisor * Math.floor((a ?? Number.NaN) / divisor);
  }),
  ...define(['pow'], 2, 2, ([a, b]) => Math.pow(a ?? Number.NaN, b ?? Number.NaN)),
  ...define(['hypot'], 2, 32, (args) => Math.hypot(...args)),
  ...define(['gcd'], 2, 32, (args) => args.reduce((acc, value) => gcd2(acc, value))),
  ...define(['lcm'], 2, 32, (args) => args.reduce((acc, value) => lcm2(acc, value))),
  ...define(['ncr', 'nCr', 'comb'], 2, 2, ([n, r]) => combinatoric(n ?? Number.NaN, r ?? Number.NaN)),
  ...define(['npr', 'nPr', 'perm'], 2, 2, ([n, r]) => {
    const nn = Math.trunc(n ?? Number.NaN);
    const rr = Math.trunc(r ?? Number.NaN);
    if (rr < 0 || rr > nn) return 0;
    return factorial(nn) / factorial(nn - rr);
  }),
  ...define(['clamp'], 3, 3, ([x, lo, hi]) => Math.min(hi ?? Number.NaN, Math.max(lo ?? Number.NaN, x ?? Number.NaN))),
  ...define(['if'], 3, 3, ([condition, whenTrue, whenFalse]) =>
    (condition ?? 0) !== 0 ? (whenTrue ?? Number.NaN) : (whenFalse ?? Number.NaN),
  ),
  ...define(['deg'], 1, 1, ([x]) => ((x ?? Number.NaN) * 180) / Math.PI),
  ...define(['rad'], 1, 1, ([x]) => ((x ?? Number.NaN) * Math.PI) / 180),
  ...define(['factorial'], 1, 1, ([x]) => factorial(x ?? Number.NaN)),
};

export const FUNCTION_NAMES = Object.keys(FUNCTIONS);

export function isFunction(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(FUNCTIONS, name);
}

export function isConstant(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(CONSTANTS, name);
}

export { factorial };
