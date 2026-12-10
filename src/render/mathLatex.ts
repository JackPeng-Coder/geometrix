import type { AstNode } from '../core/math/ast';
import { formatNumber, parse } from '../core/math';

const GREEK: Record<string, string> = {
  alpha: '\\alpha',
  beta: '\\beta',
  gamma: '\\gamma',
  delta: '\\delta',
  epsilon: '\\epsilon',
  zeta: '\\zeta',
  eta: '\\eta',
  theta: '\\theta',
  iota: '\\iota',
  kappa: '\\kappa',
  lambda: '\\lambda',
  mu: '\\mu',
  nu: '\\nu',
  xi: '\\xi',
  omicron: '\\omicron',
  pi: '\\pi',
  rho: '\\rho',
  sigma: '\\sigma',
  tau: '\\tau',
  upsilon: '\\upsilon',
  phi: '\\varphi',
  chi: '\\chi',
  psi: '\\psi',
  omega: '\\omega',
  α: '\\alpha',
  β: '\\beta',
  γ: '\\gamma',
  δ: '\\delta',
  ε: '\\epsilon',
  θ: '\\theta',
  λ: '\\lambda',
  μ: '\\mu',
  π: '\\pi',
  ρ: '\\rho',
  σ: '\\sigma',
  τ: '\\tau',
  φ: '\\varphi',
  ω: '\\omega',
};

const FUNCTION_TEX: Record<string, string> = {
  sin: '\\sin',
  cos: '\\cos',
  tan: '\\tan',
  csc: '\\csc',
  sec: '\\sec',
  cot: '\\cot',
  arcsin: '\\arcsin',
  arccos: '\\arccos',
  arctan: '\\arctan',
  sinh: '\\sinh',
  cosh: '\\cosh',
  tanh: '\\tanh',
  asinh: '\\operatorname{asinh}',
  acosh: '\\operatorname{acosh}',
  atanh: '\\operatorname{atanh}',
  ln: '\\ln',
  log: '\\log',
  exp: '\\exp',
  min: '\\min',
  max: '\\max',
  gcd: '\\gcd',
  lcm: '\\operatorname{lcm}',
  mod: '\\operatorname{mod}',
  ncr: '\\operatorname{nCr}',
  npr: '\\operatorname{nPr}',
  clamp: '\\operatorname{clamp}',
  if: '\\operatorname{if}',
  sign: '\\operatorname{sign}',
  round: '\\operatorname{round}',
  floor: '\\lfloor',
  ceil: '\\lceil',
};

const COMPARISON_TEX: Record<string, string> = {
  '<': '<',
  '<=': '\\le',
  '>': '>',
  '>=': '\\ge',
  '=': '=',
  '!=': '\\ne',
};

function variableTex(name: string): string {
  const greek = GREEK[name.toLowerCase()];
  if (greek) return greek;
  if (name === 'infinity' || name === 'inf') return '\\infty';
  if (name === 'e') return '\\mathrm{e}';
  if (name.length === 1) return name;
  return `\\mathrm{${name}}`;
}

function precedence(node: AstNode): number {
  switch (node.type) {
    case 'logical':
      return 1;
    case 'chain':
      return 2;
    case 'binary':
      if (node.op === '^') return 6;
      return node.op === '+' || node.op === '-' ? 3 : 4;
    case 'unary':
      return 5;
    case 'postfix':
      return 7;
    default:
      return 8;
  }
}

function parenthesize(value: string, needed: boolean): string {
  return needed ? `\\left(${value}\\right)` : value;
}

function renderCall(node: Extract<AstNode, { type: 'call' }>): string {
  const name = node.name.toLowerCase();
  const args = node.args.map((arg) => renderAst(arg));
  if (name === 'sqrt') return `\\sqrt{${args[0] ?? ''}}`;
  if (name === 'abs') return `\\left|${args[0] ?? ''}\\right|`;
  if (name === 'floor') return `\\left\\lfloor ${args[0] ?? ''} \\right\\rfloor`;
  if (name === 'ceil') return `\\left\\lceil ${args[0] ?? ''} \\right\\rceil`;
  if (name === 'exp') return `\\mathrm{e}^{${args[0] ?? ''}}`;
  const command =
    FUNCTION_TEX[name] ?? (node.name.length === 1 ? variableTex(node.name) : `\\operatorname{${node.name}}`);
  return `${command}\\left(${args.join(',\\; ')}\\right)`;
}

function renderAst(node: AstNode, parentPrecedence = 0): string {
  switch (node.type) {
    case 'number':
      return formatNumber(node.value, 8);
    case 'variable':
      return variableTex(node.name);
    case 'unary': {
      const operand = renderAst(node.operand, 5);
      return `${node.op}${operand}`;
    }
    case 'binary': {
      if (node.op === '/') {
        return `\\frac{${renderAst(node.left)}}{${renderAst(node.right)}}`;
      }
      if (node.op === '^') {
        return `${renderAst(node.left, 6)}^{${renderAst(node.right, 6)}}`;
      }
      const left = renderAst(node.left, precedence(node));
      const rightPrecedence = node.op === '-' ? precedence(node) + 1 : precedence(node);
      const right = renderAst(node.right, rightPrecedence);
      const operator = node.op === '*' ? '\\cdot' : node.op;
      const value = `${left} ${operator} ${right}`;
      return parenthesize(value, precedence(node) < parentPrecedence);
    }
    case 'call':
      return renderCall(node);
    case 'postfix': {
      const operand = renderAst(node.operand, 7);
      return `${operand}${node.op === '!' ? '!' : '\\%'}`;
    }
    case 'chain': {
      const operands = node.operands.map((operand) => renderAst(operand, 3));
      const value = operands
        .map(
          (operand, index) =>
            `${index ? ` ${COMPARISON_TEX[node.operators[index - 1] ?? '=']} ` : ''}${operand}`,
        )
        .join('');
      return parenthesize(value, precedence(node) < parentPrecedence);
    }
    case 'logical': {
      const left = renderAst(node.left, 2);
      const right = renderAst(node.right, 2);
      return parenthesize(
        `${left} ${node.op === 'and' ? '\\land' : '\\lor'} ${right}`,
        precedence(node) < parentPrecedence,
      );
    }
    case 'list':
      return `\\left(${node.items.map((item) => renderAst(item)).join(',\\; ')}\\right)`;
    default:
      return '';
  }
}

function splitDomain(source: string): { body: string; domainSource?: string } {
  const trimmed = source.trim();
  if (!trimmed.endsWith('}')) return { body: trimmed };
  let depth = 0;
  let opening = -1;
  for (let index = trimmed.length - 1; index >= 0; index -= 1) {
    const char = trimmed[index];
    if (char === '}') depth += 1;
    else if (char === '{') {
      depth -= 1;
      if (depth === 0) {
        opening = index;
        break;
      }
    }
  }
  if (opening < 0) return { body: trimmed };
  const body = trimmed.slice(0, opening).trim();
  if (!body) return { body: trimmed };
  return { body, domainSource: trimmed.slice(opening + 1, -1).trim() };
}

function tupleParts(source: string): string[] | null {
  const trimmed = source.trim();
  if (!trimmed.startsWith('(') || !trimmed.endsWith(')')) return null;
  const parts: string[] = [];
  let depth = 0;
  let start = 1;
  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth -= 1;
    else if (char === ',' && depth === 1) {
      parts.push(trimmed.slice(start, index).trim());
      start = index + 1;
    }
  }
  if (depth !== 0 || parts.length === 0) return null;
  parts.push(trimmed.slice(start, -1).trim());
  return parts;
}

/**
 * Best-effort conversion of a Geometrix expression to KaTeX. Returns null for
 * partial or invalid input so the caller can fall back to plain text.
 */
export function mathToLatex(source: string, functions?: Record<string, number>): string | null {
  const normalized = source
    .replace(/[−–—]/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/∞/g, 'infinity');
  const { body, domainSource } = splitDomain(normalized);
  if (!body) return null;

  let latex: string | null = null;
  const tuple = tupleParts(body);
  if (tuple && tuple.length >= 2) {
    const rendered = tuple.map((part) => {
      const parsed = parse(part, functions ? { functions } : {});
      return parsed.ok ? renderAst(parsed.ast) : null;
    });
    if (rendered.every((part): part is string => part !== null)) {
      latex = `\\left(${rendered.join(',\\; ')}\\right)`;
    }
  }

  if (!latex) {
    const parsed = parse(body, functions ? { functions } : {});
    if (!parsed.ok) return null;
    latex = renderAst(parsed.ast);
  }

  if (domainSource) {
    const domain = parse(domainSource, functions ? { functions } : {});
    if (!domain.ok) return null;
    latex += `\\;\\left\\{ ${renderAst(domain.ast)} \\right\\}`;
  }
  return latex;
}
