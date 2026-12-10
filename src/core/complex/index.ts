import { formatNumber } from '../math/format';

export interface Complex {
  re: number;
  im: number;
}

export interface ComplexCommandResult {
  output: string;
  latex: string;
  steps: string[];
}

const EPSILON = 1e-12;

function clean(value: number): number {
  return Math.abs(value) < EPSILON ? 0 : value;
}

export function add(a: Complex, b: Complex): Complex {
  return { re: clean(a.re + b.re), im: clean(a.im + b.im) };
}

export function subtract(a: Complex, b: Complex): Complex {
  return { re: clean(a.re - b.re), im: clean(a.im - b.im) };
}

export function multiply(a: Complex, b: Complex): Complex {
  return { re: clean(a.re * b.re - a.im * b.im), im: clean(a.re * b.im + a.im * b.re) };
}

export function divide(a: Complex, b: Complex): Complex | null {
  const denominator = b.re * b.re + b.im * b.im;
  if (denominator < EPSILON) return null;
  return {
    re: clean((a.re * b.re + a.im * b.im) / denominator),
    im: clean((a.im * b.re - a.re * b.im) / denominator),
  };
}

export function magnitude(value: Complex): number {
  return Math.hypot(value.re, value.im);
}

export function argument(value: Complex): number {
  return Math.atan2(value.im, value.re);
}

export function conjugate(value: Complex): Complex {
  return { re: value.re, im: clean(-value.im) };
}

function power(value: Complex, exponent: number): Complex | null {
  if (!Number.isInteger(exponent)) return null;
  if (exponent === 0) return { re: 1, im: 0 };
  const negative = exponent < 0;
  let result: Complex = { re: 1, im: 0 };
  for (let index = 0; index < Math.abs(exponent); index += 1) result = multiply(result, value);
  if (!negative) return result;
  return divide({ re: 1, im: 0 }, result);
}

class ComplexParser {
  private index = 0;

  constructor(private readonly source: string) {}

  private skip(): void {
    while (/\s/.test(this.source[this.index] ?? '')) this.index += 1;
  }

  private peek(): string | undefined {
    this.skip();
    return this.source[this.index];
  }

  private take(char: string): boolean {
    if (this.peek() !== char) return false;
    this.index += 1;
    return true;
  }

  private parseNumber(): number | null {
    this.skip();
    const match = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(this.source.slice(this.index));
    if (!match) return null;
    this.index += match[0].length;
    const value = Number(match[0]);
    return Number.isFinite(value) ? value : null;
  }

  private startsPrimary(): boolean {
    const char = this.peek();
    return char !== undefined && (/[\d.]/.test(char) || char === 'i' || char === '(');
  }

  private primary(): Complex | null {
    if (this.take('(')) {
      const value = this.expression();
      if (!value || !this.take(')')) return null;
      return value;
    }
    if (this.take('i')) return { re: 0, im: 1 };
    const value = this.parseNumber();
    if (value === null) return null;
    if (this.take('i')) return { re: 0, im: value };
    return { re: value, im: 0 };
  }

  private unary(): Complex | null {
    if (this.take('+')) return this.unary();
    if (this.take('-')) {
      const value = this.unary();
      return value ? { re: clean(-value.re), im: clean(-value.im) } : null;
    }
    return this.primary();
  }

  private factor(): Complex | null {
    let value = this.unary();
    if (!value) return null;
    while (this.peek() === '^') {
      this.take('^');
      const exponent = this.parseNumber();
      if (exponent === null) return null;
      const powered = power(value, exponent);
      if (!powered) return null;
      value = powered;
    }
    return value;
  }

  private term(): Complex | null {
    let value = this.factor();
    if (!value) return null;
    while (true) {
      if (this.take('*')) {
        const next = this.factor();
        if (!next) return null;
        value = multiply(value, next);
      } else if (this.take('/')) {
        const next = this.factor();
        if (!next) return null;
        const quotient = divide(value, next);
        if (!quotient) return null;
        value = quotient;
      } else if (this.startsPrimary()) {
        const next = this.factor();
        if (!next) return null;
        value = multiply(value, next);
      } else {
        return value;
      }
    }
  }

  private expression(): Complex | null {
    let value = this.term();
    if (!value) return null;
    while (true) {
      if (this.take('+')) {
        const next = this.term();
        if (!next) return null;
        value = add(value, next);
      } else if (this.take('-')) {
        const next = this.term();
        if (!next) return null;
        value = subtract(value, next);
      } else {
        return value;
      }
    }
  }

  parse(): Complex | null {
    const value = this.expression();
    this.skip();
    return value && this.index >= this.source.length ? value : null;
  }
}

export function parseComplex(source: string): Complex | null {
  return new ComplexParser(source.trim()).parse();
}

export function formatComplex(value: Complex): string {
  const re = clean(value.re);
  const im = clean(value.im);
  if (im === 0) return formatNumber(re, 10);
  const imaginary = Math.abs(im) === 1 ? 'i' : `${formatNumber(Math.abs(im), 10)}i`;
  if (re === 0) return `${im < 0 ? '-' : ''}${imaginary}`;
  return `${formatNumber(re, 10)} ${im < 0 ? '-' : '+'} ${imaginary}`;
}

export function complexLatex(value: Complex): string {
  return formatComplex(value).replace(/-/g, '-');
}

export function runComplexCommand(input: string): ComplexCommandResult | null {
  const trimmed = input.trim();
  const command = /^(abs|arg|conj|conjugate|re|real|im|imag|polar)\s*\(([\s\S]*)\)$/i.exec(trimmed);
  if (command) {
    const value = parseComplex(command[2]!);
    if (!value) return null;
    const name = command[1]!.toLowerCase();
    if (name === 'abs') {
      const result = magnitude(value);
      return {
        output: formatNumber(result, 10),
        latex: formatNumber(result, 10),
        steps: [`Write |z| = sqrt(a^2 + b^2) for ${formatComplex(value)}.`],
      };
    }
    if (name === 'arg') {
      const result = formatNumber((argument(value) * 180) / Math.PI, 8);
      return {
        output: `${result}°`,
        latex: `${result}^{\\circ}`,
        steps: [`The argument is atan2(b, a) in degrees for ${formatComplex(value)}.`],
      };
    }
    if (name === 'polar') {
      const radius = formatNumber(magnitude(value), 8);
      const angle = formatNumber((argument(value) * 180) / Math.PI, 8);
      return {
        output: `${radius}(cos ${angle}° + i sin ${angle}°)`,
        latex: `${radius}\\left(\\cos ${angle}^{\\circ} + i\\sin ${angle}^{\\circ}\\right)`,
        steps: ['Convert to polar form with r = |z| and θ = arg(z).'],
      };
    }
    if (name === 're' || name === 'real' || name === 'im' || name === 'imag') {
      const result = name === 're' || name === 'real' ? value.re : value.im;
      return {
        output: formatNumber(result, 10),
        latex: formatNumber(result, 10),
        steps: [`Read the ${name.startsWith('re') ? 'real' : 'imaginary'} part of ${formatComplex(value)}.`],
      };
    }
    const result = conjugate(value);
    return {
      output: formatComplex(result),
      latex: complexLatex(result),
      steps: [`Flip the sign of the imaginary part of ${formatComplex(value)}.`],
    };
  }

  if (!/i/i.test(trimmed) || /^[a-hj-z]$/i.test(trimmed)) return null;
  const value = parseComplex(trimmed);
  if (!value) return null;
  return {
    output: formatComplex(value),
    latex: complexLatex(value),
    steps: ['Combine real and imaginary parts.'],
  };
}
