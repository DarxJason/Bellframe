export type ArithmeticErrorCode =
  | 'empty-expression'
  | 'expression-too-long'
  | 'invalid-token'
  | 'unexpected-token'
  | 'missing-parenthesis'
  | 'division-by-zero'
  | 'non-finite-result'
  | 'too-deep';

export class ArithmeticError extends Error {
  readonly code: ArithmeticErrorCode;
  readonly position: number;

  constructor(code: ArithmeticErrorCode, message: string, position: number) {
    super(message);
    this.name = 'ArithmeticError';
    this.code = code;
    this.position = position;
  }
}

type Token =
  | { type: 'number'; value: number; position: number }
  | { type: 'operator'; value: '+' | '-' | '*' | '/' | '%'; position: number }
  | { type: 'left'; position: number }
  | { type: 'right'; position: number }
  | { type: 'end'; position: number };

const tokenize = (expression: string): Token[] => {
  const tokens: Token[] = [];
  let index = 0;
  while (index < expression.length) {
    const character = expression[index];
    if (character === undefined) break;
    if (/\s/.test(character)) {
      index += 1;
      continue;
    }
    if (/[0-9.]/.test(character)) {
      const start = index;
      let dots = 0;
      let digits = 0;
      while (index < expression.length) {
        const current = expression[index];
        if (current === '.') {
          dots += 1;
          index += 1;
          continue;
        }
        if (current !== undefined && /[0-9]/.test(current)) {
          digits += 1;
          index += 1;
          continue;
        }
        break;
      }
      const raw = expression.slice(start, index);
      if (dots > 1 || digits === 0) {
        throw new ArithmeticError(
          'invalid-token',
          `Invalid number at position ${start + 1}.`,
          start,
        );
      }
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        throw new ArithmeticError('non-finite-result', 'Number is too large.', start);
      }
      tokens.push({ type: 'number', value, position: start });
      continue;
    }
    if (
      character === '+' ||
      character === '-' ||
      character === '*' ||
      character === '/' ||
      character === '%'
    ) {
      tokens.push({ type: 'operator', value: character, position: index });
      index += 1;
      continue;
    }
    if (character === '(') {
      tokens.push({ type: 'left', position: index });
      index += 1;
      continue;
    }
    if (character === ')') {
      tokens.push({ type: 'right', position: index });
      index += 1;
      continue;
    }
    throw new ArithmeticError(
      'invalid-token',
      `Unsupported character “${character}” at position ${index + 1}.`,
      index,
    );
  }
  tokens.push({ type: 'end', position: expression.length });
  return tokens;
};

class Parser {
  private index = 0;
  private depth = 0;

  constructor(private readonly tokens: readonly Token[]) {}

  parse(): number {
    const value = this.expression();
    const token = this.peek();
    if (token.type !== 'end') {
      throw new ArithmeticError(
        'unexpected-token',
        'Unexpected input after the expression.',
        token.position,
      );
    }
    return this.ensureFinite(value, token.position);
  }

  private expression(): number {
    let value = this.term();
    while (true) {
      const token = this.peek();
      if (token.type !== 'operator' || (token.value !== '+' && token.value !== '-')) break;
      this.index += 1;
      const right = this.term();
      value = token.value === '+' ? value + right : value - right;
      this.ensureFinite(value, token.position);
    }
    return value;
  }

  private term(): number {
    let value = this.unary();
    while (true) {
      const token = this.peek();
      if (token.type !== 'operator' || (token.value !== '*' && token.value !== '/')) break;
      this.index += 1;
      const right = this.unary();
      if (token.value === '/' && right === 0) {
        throw new ArithmeticError('division-by-zero', 'Cannot divide by zero.', token.position);
      }
      value = token.value === '*' ? value * right : value / right;
      this.ensureFinite(value, token.position);
    }
    return value;
  }

  private unary(): number {
    const token = this.peek();
    if (token.type === 'operator' && (token.value === '+' || token.value === '-')) {
      this.index += 1;
      const value = this.unary();
      return token.value === '-' ? -value : value;
    }
    return this.postfix();
  }

  private postfix(): number {
    let value = this.primary();
    while (this.peek().type === 'operator' && this.peekOperatorValue() === '%') {
      const token = this.peek();
      this.index += 1;
      value /= 100;
      this.ensureFinite(value, token.position);
    }
    return value;
  }

  private primary(): number {
    const token = this.peek();
    if (token.type === 'number') {
      this.index += 1;
      return token.value;
    }
    if (token.type === 'left') {
      this.index += 1;
      this.depth += 1;
      if (this.depth > 100) {
        throw new ArithmeticError('too-deep', 'Expression is nested too deeply.', token.position);
      }
      const value = this.expression();
      const closing = this.peek();
      if (closing.type !== 'right') {
        throw new ArithmeticError(
          'missing-parenthesis',
          'Missing closing parenthesis.',
          closing.position,
        );
      }
      this.index += 1;
      this.depth -= 1;
      return value;
    }
    throw new ArithmeticError(
      'unexpected-token',
      'Expected a number or parenthesis.',
      token.position,
    );
  }

  private peek(): Token {
    return this.tokens[this.index] ?? { type: 'end', position: 0 };
  }

  private peekOperatorValue(): string | null {
    const token = this.peek();
    return token.type === 'operator' ? token.value : null;
  }

  private ensureFinite(value: number, position: number): number {
    if (!Number.isFinite(value)) {
      throw new ArithmeticError(
        'non-finite-result',
        'Result is outside the supported range.',
        position,
      );
    }
    return value;
  }
}

export function evaluateArithmetic(expression: string): number {
  const normalized = expression.trim();
  if (normalized.length === 0) {
    throw new ArithmeticError('empty-expression', 'Enter an expression.', 0);
  }
  if (normalized.length > 500) {
    throw new ArithmeticError('expression-too-long', 'Expression is too long.', 500);
  }
  return new Parser(tokenize(normalized)).parse();
}

export type ArithmeticResult = { ok: true; value: number } | { ok: false; error: ArithmeticError };

export function tryEvaluateArithmetic(expression: string): ArithmeticResult {
  try {
    return { ok: true, value: evaluateArithmetic(expression) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof ArithmeticError
          ? error
          : new ArithmeticError('invalid-token', 'Expression could not be calculated.', 0),
    };
  }
}
