export type TokenType =
  | 'number'
  | 'name'
  | 'operator'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'comma'
  | 'eof';

export interface Token {
  type: TokenType;
  value: string;
  position: number;
  length: number;
}

export interface LexError {
  message: string;
  position: number;
  length: number;
}

const UNICODE_OPERATORS: Record<string, string> = {
  '≤': '<=',
  '≥': '>=',
  '≠': '!=',
  '−': '-',
  '–': '-',
  '×': '*',
  '·': '*',
  '÷': '/',
};

function isLetter(char: string): boolean {
  return /[\p{L}_]/u.test(char);
}

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

function isNamePart(char: string): boolean {
  return /[\p{L}\p{N}_]/u.test(char);
}

export function tokenize(source: string): { tokens: Token[]; error: LexError | null } {
  const tokens: Token[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source[index] ?? '';
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (isDigit(char) || (char === '.' && isDigit(source[index + 1] ?? ''))) {
      const start = index;
      let seenDot = false;
      while (index < source.length) {
        const c = source[index] ?? '';
        if (isDigit(c)) {
          index += 1;
        } else if (c === '.' && !seenDot) {
          seenDot = true;
          index += 1;
        } else {
          break;
        }
      }
      if ((source[index] === 'e' || source[index] === 'E') && index > start) {
        let cursor = index + 1;
        if (source[cursor] === '+' || source[cursor] === '-') cursor += 1;
        if (isDigit(source[cursor] ?? '')) {
          cursor += 1;
          while (isDigit(source[cursor] ?? '')) cursor += 1;
          index = cursor;
        }
      }
      const value = source.slice(start, index);
      tokens.push({ type: 'number', value, position: start, length: index - start });
      continue;
    }

    if (isLetter(char)) {
      const start = index;
      index += 1;
      while (index < source.length && isNamePart(source[index] ?? '')) index += 1;
      tokens.push({ type: 'name', value: source.slice(start, index), position: start, length: index - start });
      continue;
    }

    const mapped = UNICODE_OPERATORS[char];
    if (mapped) {
      const length = mapped.length;
      tokens.push({ type: 'operator', value: mapped, position: index, length });
      index += 1;
      continue;
    }

    if (char === '*' && source[index + 1] === '*') {
      tokens.push({ type: 'operator', value: '^', position: index, length: 2 });
      index += 2;
      continue;
    }

    if ('+-*/^!%<>='.includes(char)) {
      const next = source[index + 1] ?? '';
      if ((char === '<' || char === '>' || char === '=' || char === '!') && next === '=') {
        tokens.push({ type: 'operator', value: `${char}=`, position: index, length: 2 });
        index += 2;
        continue;
      }
      if (char === '=' && next === '=') {
        tokens.push({ type: 'operator', value: '=', position: index, length: 2 });
        index += 2;
        continue;
      }
      tokens.push({ type: 'operator', value: char, position: index, length: 1 });
      index += 1;
      continue;
    }

    if (char === '(') {
      tokens.push({ type: 'lparen', value: char, position: index, length: 1 });
      index += 1;
      continue;
    }
    if (char === ')') {
      tokens.push({ type: 'rparen', value: char, position: index, length: 1 });
      index += 1;
      continue;
    }
    if (char === '[') {
      tokens.push({ type: 'lbracket', value: char, position: index, length: 1 });
      index += 1;
      continue;
    }
    if (char === ']') {
      tokens.push({ type: 'rbracket', value: char, position: index, length: 1 });
      index += 1;
      continue;
    }
    if (char === ',') {
      tokens.push({ type: 'comma', value: char, position: index, length: 1 });
      index += 1;
      continue;
    }

    return {
      tokens,
      error: {
        message: `Unexpected character “${char}”.`,
        position: index,
        length: 1,
      },
    };
  }

  tokens.push({ type: 'eof', value: '', position: source.length, length: 0 });
  return { tokens, error: null };
}
