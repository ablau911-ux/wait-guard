import { config } from '../HookEvent.mjs';

// Only numeric syntax is accepted. Unknown names and incomplete expressions yield NaN.
export class NumberReader {
  static parse(expression, constants = new Map()) {
    const tokens = expression.match(/0[xob][\da-f_]+n?|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:e[+-]?[\d_]+)?n?|[\w$]+|<<|>>|\S/gi);
    if (!tokens) return NaN;
    return NumberReader.read(tokens, constants, 0, tokens.length);
  }

  // Script tokens already have boundaries. Parse the range in place.
  static read(tokens, constants, start, end) {
    const reader = new NumberReader(tokens, constants, start, end);
    const result = reader.sum();
    return reader.index === end ? result : NaN;
  }

  constructor(tokens, constants, start, end) {
    this.tokens = tokens;
    this.constants = constants;
    this.index = start;
    this.end = end;
  }

  take(symbol) {
    if (this.index >= this.end || this.tokens[this.index] !== symbol) return false;
    this.index++;
    return true;
  }

  sum(depth = 0) {
    if (depth > config.maxDepth) throw new RangeError('expression nesting');
    let n = this.product(depth);
    while (this.index < this.end) {
      if (this.take('+')) n += this.product(depth);
      else if (this.take('-')) n -= this.product(depth);
      else if (this.take('<<')) n <<= this.product(depth);
      else if (this.take('>>')) n >>= this.product(depth);
      else break;
    }
    return n;
  }

  product(depth) {
    let n = this.factor(depth);
    while (this.index < this.end) {
      if (this.take('*')) n *= this.factor(depth);
      else if (this.take('/')) n /= this.factor(depth);
      else if (this.take('%')) n %= this.factor(depth);
      else break;
    }
    return n;
  }

  factor(depth) {
    const sign = this.take('-') ? -1 : 1;
    if (this.take('(')) {
      const n = this.sum(depth + 1);
      return this.take(')') ? sign * n : NaN;
    }
    if (this.index >= this.end) return NaN;
    const token = this.tokens[this.index++];
    if (!token) return NaN;
    if (this.constants.has(token)) return sign * this.constants.get(token);
    if (!/^(?:\d|\.\d)/.test(token)) return NaN;
    return sign * Number(token.replaceAll('_', '').replace(/n$/, ''));
  }
}
