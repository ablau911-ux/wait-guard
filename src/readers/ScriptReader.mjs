import { config } from '../HookEvent.mjs';
import { Net } from '../Net.mjs';
import { NumberReader } from './NumberReader.mjs';
import { ShellReader } from './ShellReader.mjs';

const js = config.script;
const net = new Net();
const shortestSign = Math.min(...config.signs.map(word => word.length));
const mentionsSign = text => text.length >= shortestSign && net.catch(text).length > 0;
const tick = '\x60';
const identifier = /^[a-z_$][\w$]*$/i;
// Calls that turn text into code or commands, as token sequences (Buffer . from).
const decoders = js.decoders.map(name => name.split('.').flatMap((part, i) => i ? ['.', part] : [part]));

function literalEnd(source, start, regex) {
  const delimiter = source[start];
  let inClass = false;
  for (let i = start + 1; i < source.length; i++) {
    const ch = source[i];
    if (ch === '\\') i++;
    else if (regex && ch === '[') inClass = true;
    else if (regex && ch === ']') inClass = false;
    else if (!inClass && ch === delimiter) return i + 1;
    else if (/[\r\n\u2028\u2029]/.test(ch)) return i;
  }
  return source.length;
}

// A template is a paired token. Its raw text stays opaque, while each
// interpolation gets its own balanced group of ordinary JavaScript tokens.
function tokenize(source) {
  const words = [], pairs = [], offsets = [], stack = [];
  const breaks = new Set();
  const scan = /\/\/[^\r\n\u2028\u2029]*|\/\*[\s\S]*?(?:\*\/|$)|0[xXoObB][\da-fA-F_]+n?|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?[\d_]+)?n?|[\w$]+|=>|\?\.|\+\+|--|<=|>=|\+=|-=|[\r\n\u2028\u2029]|\S/g;
  let raw = false, data = false;
  while (scan.lastIndex < source.length) {
    let word, start;
    if (raw) {
      let i = scan.lastIndex;
      for (; i < source.length; i++) {
        if (source[i] === '\\') i++;
        else if (source[i] === tick || (source[i] === '$' && source[i + 1] === '{')) break;
      }
      data ||= mentionsSign(source.slice(scan.lastIndex, i));
      if (i >= source.length) break;
      word = source[i] === tick ? tick : '$' + '{';
      start = i;
      scan.lastIndex = i + word.length;
      raw = false;
    } else {
      const match = scan.exec(source);
      if (!match) break;
      word = match[0];
      start = match.index;
      if (/^[\r\n\u2028\u2029]$/.test(word)) {
        breaks.add(words.length);
        continue;
      }
      if (word.startsWith('//') || word.startsWith('/*')) {
        data ||= mentionsSign(word);
        continue;
      }
      const regex = word === '/' && (!words.length || js.regexBefore.includes(words.at(-1)));
      if (regex || word === '"' || word === "'") {
        scan.lastIndex = literalEnd(source, start, regex);
        word = source.slice(start, scan.lastIndex);
        data ||= mentionsSign(word);
      } else if (word === tick) raw = true;
    }
    const index = words.length;
    if ('([{'.includes(word) || word === '$' + '{' || (word === tick && raw)) stack.push(index);
    else if ((')]}'.includes(word) || word === tick) && stack.length) {
      const open = stack.pop();
      pairs[open] = index;
      pairs[index] = open;
      if (words[open] === '$' + '{') raw = true;
    }
    words.push(word);
    offsets.push(start);
  }
  offsets.push(source.length);
  // A backward scan finds unbraced statement ends without repeatedly walking
  // nested expressions. The index after the last token is exclusive.
  const ends = new Uint32Array(words.length + 1);
  ends[words.length] = words.length;
  for (let i = words.length - 1; i >= 0; i--) {
    const next = pairs[i] > i ? pairs[i] + 1 : i + 1;
    ends[i] = words[i] === ';' || words[i] === '}' || words[i] === ',' ? i :
      breaks.has(next) ? next : ends[next];
  }
  return { source, words, pairs, offsets, ends, breaks, data };
}

export class ScriptReader {
  read(source, { processTimers = false, depth = 0 } = {}) {
    Object.assign(this, tokenize(source));
    this.processTimers = processTimers;
    this.depth = depth;
    this.timerGroups = new Map();
    this.items = [];
    this.constants = new Map();
    this.aliases = new Map();
    this.functions = new Map();
    this.definitions = new Map();
    this.awaited = new Set();
    this.active = new Set();
    this.budget = config.maxExpansionChars;
    this.helperSteps = config.maxHelperSteps;
    this.helperChars = config.maxExpansionChars;
    this.arguments = new Map();
    this.numeric = new Map();
    this.numericStrings = new Map();
    this.trailing = new Set();
    this.unreadEnds = [];
    this.shellRead = false;
    try {
      this.collect();
      this.walk(0, this.words.length, { count: 1, loop: false, values: this.constants });
    } catch {
      this.unread(0);
    }
    // Merge overlapping unread ranges before scanning. Many invocations
    // can exhaust the budget at the same helper or inside nested helpers.
    for (let i = 0; i < this.unreadEnds.length; i++) {
      let end = this.unreadEnds[i];
      if (!end) continue;
      const start = i;
      while (i + 1 < end) end = Math.max(end, this.unreadEnds[++i] ?? 0);
      if (net.catch(source.slice(this.offsets[start], this.offsets[end])).length) {
        this.items.push({ type: 'unknown', text: this.text(start, end) });
      }
    }
    if (!this.items.length && !this.shellRead && this.data) {
      this.items.push({ type: 'mention', text: source });
    }
    return this.items;
  }

  unread(start, end = this.words.length) {
    this.unreadEnds[start] = Math.max(this.unreadEnds[start] ?? 0, end);
  }

  // Charge only expansions and revisits. A bad expression or helper must
  // never consume the main walk's chance to see a later statement.
  spend(amount) {
    if (amount > this.budget) return false;
    this.budget -= amount;
    return true;
  }

  // Top-level arguments or array members. Jump over nested groups in one step.
  parts(open) {
    if (!(this.pairs[open] > open)) return [];
    const cached = this.arguments.get(open);
    if (cached) {
      if (this.spend(cached.length)) return cached;
      this.unread(open, this.pairs[open] + 1);
      return [];
    }
    const parts = [];
    let start = open + 1;
    const end = this.pairs[open];
    for (let i = start; i < end; i++) {
      if (this.pairs[i] > i) i = this.pairs[i];
      else if (this.words[i] === ',') {
        parts.push([start, i]);
        start = i + 1;
      }
    }
    if (start < end) parts.push([start, end]);
    this.arguments.set(open, parts);
    return parts;
  }

  text(start, end) {
    const from = this.offsets[start];
    return this.source.slice(from, Math.min(from + config.previewChars, this.offsets[end])).trim();
  }

  asNumber(value) {
    if (typeof value !== 'string') return Number(value);
    if (!this.numericStrings.has(value)) this.numericStrings.set(value, Number(value));
    return this.numericStrings.get(value);
  }

  number(range, values, depth = 0) {
    if (!range) return NaN;
    const [start, end] = range;
    if (start >= end) return NaN;
    // A stored array may feed many maps. Cache even a single literal,
    // since one token can occupy most of the input.
    const cached = this.numeric.get(start);
    if (cached?.end === end && cached.values === values) return cached.result;
    if (end > start + 1 && this.words[start] !== 'Number' && this.words[start + 1] === '(' &&
        this.pairs[start + 1] === end - 1 && identifier.test(this.words[start])) return NaN;
    // A direct literal is part of the main scan. Exhausting a helper's
    // expansion budget must not hide a later literal pause.
    const direct = end === start + 1 && !this.active.size;
    if (depth > config.maxDepth || (!direct && !this.spend(this.offsets[end] - this.offsets[start]))) {
      this.unread(start, end);
      return NaN;
    }
    let result;
    try {
      result = this.numericValue(range, values, depth);
    } catch {
      this.unread(start, end);
      return NaN;
    }
    this.numeric.set(start, { end, values, result });
    return result;
  }

  numericValue(range, values, depth) {
    const { words: w, pairs } = this;
    let [a, b] = range;
    while (w[a] === '(' && pairs[a] === b - 1) { a++; b--; }
    if (a >= b) return NaN;
    if (a + 1 === b) {
      if (values.has(w[a])) return this.asNumber(values.get(w[a]));
      if (/^["']/.test(w[a])) return Number(w[a].slice(1, -1));
      if (!/^(?:\d|\.\d)/.test(w[a])) return NaN;
      return Number(w[a].replaceAll('_', '').replace(/n$/, ''));
    }
    if (w[a] === 'Number' && pairs[a + 1] === b - 1) return this.number([a + 2, b - 1], values, depth + 1);
    if (w[a] === 'Math' && w[a + 1] === '.' && w[a + 2] === 'min' && pairs[a + 3] === b - 1) {
      let limit = Infinity;
      for (const arg of this.parts(a + 3)) {
        const value = this.number(arg, values, depth + 1);
        if (Number.isFinite(value)) limit = Math.min(limit, value);
      }
      return limit;
    }
    // Nested calls are not numeric literals. Reject them without copying their
    // arguments again for every enclosing call.
    if (identifier.test(w[a]) && w[a + 1] === '(' && pairs[a + 1] === b - 1) return NaN;
    let branch;
    for (let i = a; i < b; i++) {
      if (pairs[i] > i) i = pairs[i];
      else if (w[i] === '?') branch = i;
      else if (w[i] === ':' && branch) {
        return Math.max(this.number([branch + 1, i], values, depth + 1), this.number([i + 1, b], values, depth + 1));
      }
    }
    return NumberReader.read(w, {
      has: name => values.has(name),
      get: name => this.asNumber(values.get(name)),
    }, a, b);
  }

  value(range, values) {
    if (!range) return NaN;
    const [a, b] = range;
    const { words: w, pairs } = this;
    if (a + 1 === b && values.has(w[a])) return values.get(w[a]);
    if (b <= a) return NaN;
    if (!this.spend(b - a)) {
      this.unread(a, b);
      return NaN;
    }
    if (w[a] === tick && pairs[a] === b - 1) {
      let result = '', start = this.offsets[a] + 1;
      for (let i = a + 1; i < b - 1 && pairs[i] > i; i = pairs[i] + 1) {
        result += this.source.slice(start, this.offsets[i]);
        const value = this.number([i + 1, pairs[i]], values);
        result += Number.isFinite(value) ? value : this.placeholder(i + 1, pairs[i]);
        start = this.offsets[pairs[i]] + 1;
      }
      return result + this.source.slice(start, this.offsets[b - 1]);
    }
    if (/^['"]/.test(w[a]) || typeof values.get(w[a]) === 'string') {
      let result = '';
      for (let i = a; i < b;) {
        let end = i;
        while (end < b && w[end] !== '+') end = pairs[end] > end ? pairs[end] + 1 : end + 1;
        let part;
        if (end === i + 1 && /^['"]/.test(w[i])) {
          if (!this.spend(w[i].length)) {
            this.unread(i, end);
            return NaN;
          }
          part = w[i].slice(1, -1).replace(/\\(["'\\nrt])/g, (_, ch) =>
            ch === 'n' ? '\n' : ch === 't' ? '\t' : ch === 'r' ? '\r' : ch);
        } else if (end === i + 1 && values.has(w[i])) {
          part = values.get(w[i]);
          if (typeof part === 'string' && !this.spend(part.length)) {
            this.unread(i, end);
            return NaN;
          }
        } else {
          part = this.number([i, end], values);
        }
        result += Number.isNaN(part) ? this.placeholder(i, end) : part;
        i = end + 1;
      }
      return result;
    }
    return this.number(range, values);
  }

  placeholder(start, end) {
    const name = end === start + 1 && identifier.test(this.words[start]) ? this.words[start] : '...';
    return '$' + '{' + name + '}';
  }

  collect() {
    const { words: w, pairs, ends } = this;
    const assigned = new Set();
    const parallel = [];
    const bodies = [];
    this.initializers = new Map();
    this.members = new Map();
    for (let i = 0; i < w.length; i++) {
      while (bodies.length && bodies.at(-1).end <= i) bodies.pop();
      const owner = bodies.at(-1);
      if (owner && i >= owner.start) {
        if (js.timers.includes(w[i])) owner.timer = true;
        if (w[i] === owner.name && w[i - 1] !== '.' && w[i - 1] !== '?.' &&
            (w[i + 1] === '(' || (w[i - 1] === '(' && js.references.includes(w[i - 2])))) {
          owner.recursive = true;
        }
      }
      if (w[i] === 'if' && w[i + 1] === '(' && pairs[i + 1]) this.alternatives(i);
      if (w[i] === 'Promise') {
        if (w[i - 1] === 'new' && w[i + 1] === '(') this.resolverTimers(i);
        if (w[i + 1] === '.' && js.parallel.includes(w[i + 2]) &&
            w[i + 3] === '(' && pairs[i + 3]) parallel.push(i);
      }
      if (w[i] === 'await') this.awaited.add(w[i + 1]);
      if (w[i] === '++' || w[i] === '--' || w[i] === '+=' || w[i] === '-=') {
        this.constants.delete(w[i - 1]);
        if (w[i] === '++' || w[i] === '--') this.constants.delete(w[i + 1]);
      }
      if (w[i] === 'function' || w[i] === '=>') {
        const fn = this.define(i);
        if (fn) bodies.push(fn);
      }
      if (w[i] !== '=') continue;
      const name = w[i - 1];
      if (name === '}' && js.globals.includes(w[i + 1])) {
        for (const [a, b] of this.parts(pairs[i - 1])) {
          if (w[a] === js.sleep) this.aliases.set(w[b - 1], js.sleep);
        }
      }
      if (!identifier.test(name) || i + 1 >= w.length) continue;
      if (assigned.has(name)) {
        this.initializers.delete(name);
        this.constants.delete(name);
        this.aliases.delete(name);
        continue;
      }
      assigned.add(name);
      const end = ends[i + 1];
      if (w[i + 1] !== 'await') this.initializers.set(name, [i + 1, end]);
      if (w[i + 1] === js.sleep || this.aliases.has(w[i + 1])) this.aliases.set(name, js.sleep);
      if (end > i + 1 && js.declarations.includes(w[i - 2])) {
        const value = this.value([i + 1, end], this.constants);
        if (typeof value === 'string' || Number.isFinite(value)) this.constants.set(name, value);
      }
    }
    for (const i of parallel) this.parallel(i);

    // A race member or clock test can contain another complete one.
    // Index their contents once so each range query costs constant time.
    if (w.some(word => js.race.includes(word) || js.clock.includes(word))) {
      this.timers = new Uint32Array(w.length + 1);
      this.clocks = new Uint32Array(w.length + 1);
      for (let i = 0; i < w.length; i++) {
        const timer = Object.hasOwn(js.pauseArgs, w[i]) || this.aliases.has(w[i]) || this.functions.get(w[i])?.timer;
        this.timers[i + 1] = this.timers[i] + Number(!!timer);
        this.clocks[i + 1] = this.clocks[i] + Number(js.clock.includes(w[i]));
      }
    }
  }

  // The two bodies share the same maximum as members of a parallel join.
  // Use token boundaries so a condition still counts before either body.
  alternatives(i) {
    const { words: w, pairs, ends } = this;
    const after = start => w[start] === '{' ? pairs[start] + 1 : ends[start];
    const then = pairs[i + 1] + 1;
    const end = after(then);
    const otherwise = w[end] === ';' ? end + 1 : end;
    if (w[otherwise] !== 'else') return;
    const join = this.alternativeJoins?.get(i) ?? i;
    if (end > then) this.members.set(then, { join, end });
    const other = otherwise + 1;
    if (w[other] === 'if') {
      this.alternativeJoins ??= new Map();
      this.alternativeJoins.set(other, join);
    } else if (after(other) > other) {
      this.members.set(other, { join, end: after(other) });
    }
  }

  initializer(start, end) {
    const range = end === start + 1 && this.initializers.get(this.words[start]);
    return range && range[0] < start ? range : [start, end];
  }

  // Mark the actual expressions before walking them. An array, map or
  // individual promise may be stored in a variable before the join.
  parallel(i) {
    const { words: w, pairs } = this;
    const arg = this.parts(i + 3)[0];
    if (!arg) return;
    const [a, b] = this.initializer(...arg);
    const list = w[a] === '[' && pairs[a] === b - 1;
    const members = list ? this.parts(a) : [[a, b]];
    const awaited = this.isAwaited(i, {});
    for (const [first, last] of members) {
      const spread = w[first] === '.' && w[first + 1] === '.' && w[first + 2] === '.';
      const [start, end] = this.initializer(spread ? first + 3 : first, last);
      if (end <= start || (members.length === 1 && list && start === first)) continue;
      this.members.set(start, { join: i, end, awaited, mapEnd: !list || spread ? end : undefined });
    }
  }

  // Sibling timers scheduled on the same resolver represent one wait.
  // Skip nested callbacks: a timer started by another timer is sequential.
  resolverTimers(i) {
    const { words: w, pairs } = this;
    const first = i + 2;
    const params = w[first] === 'function' ? first + 1 : first;
    const close = w[params] === '(' ? pairs[params] : params;
    const resolve = w[params] === '(' ? w[params + 1] : w[params];
    const body = close + (w[close + 1] === '=>' ? 2 : 1);
    if (w[body] !== '{' || !identifier.test(resolve)) return;
    for (let k = body + 1; k < pairs[body]; k++) {
      if (pairs[k] > k) k = pairs[k];
      else if (w[k] === js.timer && w[k + 1] === '(' && w[k + 2] === resolve && w[k + 3] === ',') {
        this.members.set(k, { join: i, end: pairs[k + 1] + 1 });
      }
    }
  }

  define(index) {
    const { words: w, pairs, ends } = this;
    let name, params, body;
    if (w[index] === 'function') {
      const pos = w[index + 1] === '*' ? index + 2 : index + 1;
      name = w[pos];
      params = pos + 1;
      body = pairs[params] + 1;
    } else {
      params = w[index - 1] === ')' ? pairs[index - 1] : index - 1;
      const equal = w[params - 1] === 'async' ? params - 2 : params - 1;
      if (w[equal] !== '=') return;
      name = w[equal - 1];
      body = index + 1;
    }
    const braced = w[body] === '{';
    const end = braced ? pairs[body] : ends[body];
    if (!identifier.test(name) || !(end >= body)) return;
    const parameters = w[params] === '(' ? this.parts(params) : [[params, params + 1]];
    const fn = { name, parameters, start: braced ? body + 1 : body, end };
    this.functions.set(name, fn);
    this.definitions.set(index, fn);
    return fn;
  }

  loop(i, context) {
    const { words: w, pairs, ends } = this;
    const isDo = w[i] === 'do';
    const open = w[i + 1] === 'await' ? i + 2 : i + 1;
    if (!isDo && (w[open] !== '(' || !pairs[open])) return;
    const body = isDo ? i + 1 : pairs[open] + 1;
    if (body >= w.length) return;
    const braced = w[body] === '{';
    let end = braced ? pairs[body] + 1 : ends[body];
    if (w[body] === 'if' && w[end + 1] === 'else') end = ends[end + 2];
    if (!(end >= body)) return;
    if (isDo) {
      const trailing = w[end] === ';' ? end + 1 : end;
      if (w[trailing] === 'while') this.trailing.add(trailing);
    }

    let times = NaN;
    let spin = true;
    let commands;
    if (w[i] === 'for') {
      const close = pairs[open];
      let list, lastSemi;
      for (let k = open + 1; k < close; k++) {
        if (pairs[k] > k) k = pairs[k];
        else if (w[k] === 'of' || w[k] === 'in') list = k;
        else if (w[k] === ';') lastSemi = k;
      }
      spin = list === undefined && (lastSemi === undefined || lastSemi + 1 === close);
      const start = open + (js.declarations.includes(w[open + 1]) ? 2 : 1);
      const index = w[start];
      // A boolean guard joined with && can only shorten the counted loop.
      // Keep other expressions unknown: OR, calls and assignments may bypass
      // the bound or change the counter while evaluating the condition.
      let conditionEnd = start + 7;
      while (conditionEnd < lastSemi && w[conditionEnd] === '&' && w[conditionEnd + 1] === '&') {
        let guard = conditionEnd + 2;
        while (w[guard] === '!') guard++;
        if (!identifier.test(w[guard] ?? '')) break;
        conditionEnd = guard + 1;
      }
      if (conditionEnd === lastSemi && w[start + 1] === '=' && w[start + 3] === ';' && w[start + 4] === index) {
        const resolve = token => this.asNumber(context.values.get(token) ?? token);
        const first = resolve(w[start + 2]), bound = resolve(w[start + 6]);
        const comparison = w[start + 5];
        const prefix = w[lastSemi + 2] === index;
        const operator = w[lastSemi + (prefix ? 1 : 2)];
        const update = (prefix || w[lastSemi + 1] === index) &&
          (/^(?:\+\+|--)$/.test(operator) ? close === lastSemi + 3 :
            !prefix && close === lastSemi + 4);
        const step = close === lastSemi + 4 ? resolve(w[lastSemi + 3]) : 1;
        const up = comparison.startsWith('<');
        if (update && /^(?:<|>)=?$/.test(comparison) && /^(?:\+\+|--|\+=|-=)$/.test(operator) &&
            step > 0 && up === operator.startsWith('+')) {
          const distance = up ? bound - first : first - bound;
          times = Math.max(0, comparison.endsWith('=')
            ? Math.floor(distance / step) + 1 : Math.ceil(distance / step));
        }
      } else if (w[list] === 'of') {
        const [array, end] = this.initializer(list + 1, close);
        if (w[array] === '[' && pairs[array] === end - 1) {
          times = this.parts(array).length;
          commands = { name: index, array, count: context.count };
        }
      }
    }
    const empty = braced ? end === body + 2 || (end === body + 3 && w[body + 1] === ';') : body === end;
    const first = braced ? body + 1 : body;
    let clock = js.clock.includes(w[first]) && w[first + 1] === '.' && w[first + 2] === 'now' &&
      w[first + 3] === '(' && pairs[first + 3] === first + 4 &&
      first + 5 + Number(w[first + 5] === ';') === end - Number(braced);
    if (w[body + 1] === 'if' && w[body + 2] === '(') {
      const condition = body + 2;
      clock = w[pairs[condition] + 1] === 'break' && this.clocks &&
        this.clocks[pairs[condition]] > this.clocks[condition];
    }
    if (spin && (empty || clock)) this.items.push({ type: 'busy', text: this.text(i, end) });
    return { end, loop: true, count: times * context.count, commands };
  }

  isAwaited(i, context) {
    const w = this.words;
    while (w[i - 1] === '(' && w[i - 2] === 'await') i--;
    return context.awaited || w[i - 1] === 'await' || (w[i - 1] === '=' && this.awaited.has(w[i - 2]));
  }

  promise(i, context) {
    const w = this.words;
    if (w[i - 1] === 'new' && w[i + 1] === '(' && this.isAwaited(i - 1, context)) {
      const executor = this.functions.get(w[i + 2]);
      const first = i + 2;
      const params = w[first] === 'function' ? first + 1 : first;
      const resolve = executor ? w[executor.parameters[0]?.[0]] : w[w[params] === '(' ? params + 1 : params];
      const promise = { resolve };
      if (executor) this.invoke(executor, [], { ...context, promise });
      return { end: this.pairs[i + 1], promise };
    }
    if (w[i + 1] !== '.' || w[i + 3] !== '(') return;
    const end = this.pairs[i + 3];
    const awaited = this.isAwaited(i, context);
    if (js.parallel.includes(w[i + 2])) return { end, awaited };
    if (!js.race.includes(w[i + 2])) return;
    let limit = context.limit;
    if (w[i + 4] === '[') {
      limit ||= this.parts(i + 4).some(([a, b]) => this.timers[a] === this.timers[b]);
    }
    return { end, awaited, limit };
  }

  iteration(i, context) {
    const w = this.words;
    if (w[i - 1] !== '.' || w[i + 1] !== '(') return;
    let times = NaN;
    const [, finish] = this.initializer(i - 2, i - 1);
    const inputs = w[finish - 1] === ']' ? this.parts(this.pairs[finish - 1]) : undefined;
    if (inputs) times = inputs.length;
    if (w[i - 2] === ')') {
      const open = this.pairs[i - 2];
      if (w[open - 1] === 'from' && w[open + 2] === 'length') times = this.number([open + 4, open + 5], context.values);
      if (w[open - 1] === 'Array') times = this.number(this.parts(open)[0], context.values);
    }
    const end = this.pairs[i + 1];
    // A parallel map keeps the enclosing loop count. Its own length
    // never multiplies the elapsed time.
    if (w[i] === 'map' && end + 1 === context.mapEnd) {
      if (times === 0) return { end, skip: true };
      return this.parallelMap(i, end, inputs, context);
    }
    return { end, loop: true, count: context.count * times };
  }

  parallelMap(i, end, inputs, context) {
    const { words: w, pairs } = this;
    const callback = i + 2;
    const direct = callback + 1 === end;
    const name = this.aliases.get(w[callback]) ?? w[callback];
    let fn = direct && this.functions.get(name);
    if (direct && !fn && name === js.sleep) {
      let ms = inputs ? 0 : NaN;
      for (const arg of inputs ?? []) ms = Math.max(ms, this.number(arg, context.values));
      const { loop, count, branch, limit } = context;
      this.items.push({ type: 'pause', loop, count, branch, limit, ms, text: this.text(i, end + 1) });
      return { end };
    }

    // The longest delay need not come from the largest input. Use the
    // helper reader for each literal argument when the callback takes one.
    if (!direct && inputs) {
      const param = w[callback] === 'async' ? callback + 1 : callback;
      const arrow = w[param] === '(' ? pairs[param] + 1 : param + 1;
      if (w[arrow] === '=>') {
        const parameters = w[param] === '(' ? this.parts(param) : [[param, arrow]];
        if (parameters.length) fn = { parameters, start: arrow + 1, end };
      }
    }
    if (!fn) return { end };
    const group = { parent: context.branch };
    for (const input of inputs ?? [undefined]) {
      const branch = { group };
      this.invoke(fn, [input], { ...context, branch });
    }
    return { end, skip: true };
  }

  invoke(fn, args, context) {
    if (this.active.has(fn)) {
      fn.recursive = true;
      return;
    }
    if (this.active.size >= config.maxDepth || !this.spend(fn.parameters.length)) return this.unread(fn.start, fn.end);
    const params = new Map();
    const outer = context.values;
    for (const [index, [a, b]] of fn.parameters.entries()) {
      const fallback = this.words[a + 1] === '=' ? [a + 2, b] : undefined;
      const value = this.value(args[index] ?? fallback, outer);
      if (typeof value === 'string' && !this.spend(value.length)) return this.unread(fn.start, fn.end);
      params.set(this.words[a], value);
    }
    // Cache facts for identical arguments and execution modes. Keep caller
    // edges so even a diamond of calls costs only its written edges.
    const { count, loop, awaited, promise, limit } = context;
    const key = JSON.stringify([count, loop, !!awaited, !!promise, !!limit, ...params.values()]);
    fn.cache ??= new Map();
    const cached = fn.cache.get(key);
    if (cached) {
      cached.callers.push(context.branch);
      return;
    }
    // Different parameter values need fresh evaluation. Bound source
    // characters as well as tokens (one token may be a large string).
    const chars = this.offsets[fn.end] - this.offsets[fn.start];
    if (this.helperSteps <= 0 || chars > this.helperChars) return this.unread(fn.start, fn.end);
    this.helperChars -= chars;
    const group = { callers: [context.branch] };
    fn.cache.set(key, group);
    const values = !params.size ? outer : {
      has: name => params.has(name) || outer.has(name),
      get: name => params.has(name) ? params.get(name) : outer.get(name),
    };
    const call = { ...context, values, branch: { group } };
    const start = this.items.length;
    this.active.add(fn);
    try {
      this.walk(fn.start, fn.end, call);
    } finally {
      this.active.delete(fn);
    }
    if (fn.recursive) {
      for (let j = start; j < this.items.length; j++) {
        this.items[j].loop = true;
        this.items[j].count = NaN;
      }
    }
  }

  // `via` reads a call written another way: Reflect.apply(name, null, [args])
  // or globalThis['name'](args). Its i is the first token of the callee.
  pause(open, context, via) {
    const { words: w, pairs } = this;
    if (!pairs[open] || (w[pairs[open] + 1] === '{' && !this.breaks.has(pairs[open] + 1))) return;
    let i = via ? via.i : w[open - 1] === '?.' ? open - 2 : open - 1;
    let offset = 0;
    if (!via) {
      if (w[i] === js.call && w[i - 1] === '.') {
        i -= 2;
        offset++;
      }
      if (w[i] === ')') i--;
      else if (w[i] === ']' && w[i - 1] === '0' && w[i - 3] === ']') i -= 4;
    }
    const name = via?.name ?? this.aliases.get(w[i]) ?? w[i];
    if (this.functions.has(name) && w[i - 1] !== '.' && w[i - 1] !== '?.') {
      this.invoke(this.functions.get(name), this.parts(open), { ...context, awaited: this.isAwaited(i, context) });
      return;
    }
    if (!Object.hasOwn(js.pauseArgs, name) || (js.atomic.includes(name) && w[i - 2] !== js.atomics)) return;
    const processTimer = name === js.timer && !context.promise && !context.limit;
    if (processTimer && !this.processTimers) return;
    // An unreferenced timer does not keep a Node subprocess alive.
    if (processTimer && w[pairs[open] + 1] === '.' && w[pairs[open] + 2] === 'unref' &&
        w[pairs[open] + 3] === '(' && pairs[pairs[open] + 3] === pairs[open] + 4) return;
    const range = this.parts(open)[js.pauseArgs[name] + offset];
    const duration = !range && name === js.timer ? 0 : this.number(range, context.values);
    const type = name === js.interval ? 'interval' : 'pause';
    let { count, loop, limit, branch } = context;
    if (processTimer) {
      // Sibling callbacks are scheduled together; nested callbacks start
      // after their enclosing timer, using that timer's branch as parent.
      if (!this.timerGroups.has(branch)) this.timerGroups.set(branch, { parent: branch });
      branch = { group: this.timerGroups.get(branch) };
      if (Number.isFinite(count)) count = count === 0 ? 0 : 1;
    }
    // A callback that directly resolves the executor is a bounded timer.
    let [a, b] = this.parts(open)[0] ?? [];
    if (w[a] === 'async') a++;
    if (w[a] === '(' && w[pairs[a] + 1] === '=>') a = pairs[a] + 2;
    else if (w[a + 1] === '=>') a += 2;
    if (w[a] === '{' && pairs[a] === b - 1) {
      a++; b--;
      if (w[b - 1] === ';') b--;
    }
    const resolves = context.promise?.resolve && w[a] === context.promise.resolve &&
      (a + 1 === b || (w[a + 1] === '(' && pairs[a + 1] === b - 1));
    const unawaited = !loop && !context.promise && !this.isAwaited(i, context) &&
      !js.atomic.includes(name) && !processTimer &&
      (i === 0 || [';', '{', '}'].includes(w[i - 1])) &&
      (pairs[open] + 1 === w.length || [';', '}'].includes(w[pairs[open] + 1]));
    this.items.push({ type, count, loop, limit, branch, unawaited, promise: !!context.promise && !resolves, ms: Math.max(0, duration), text: this.text(i, pairs[open] + 1) });
    if (processTimer) return { end: pairs[open], branch, count };
  }

  // `via` reads tools['Bash'](...): the tool name and the index of its paren.
  snippet(i, context, via) {
    const { words: w, pairs } = this;
    const tool = w[i] === js.tools;
    const name = via ? via.name : w[i + 2];
    if (tool && ((!via && w[i + 1] !== '.') || !config.shellTools.includes(name))) return;
    const open = via ? via.open : tool ? i + 3 : i + 1;
    const end = pairs[open];
    if (!end || (!tool && w[open] !== '(' && w[open] !== tick)) return;
    if (!this.isAwaited(i, context)) return;
    let arg, background = false;
    if (tool) {
      for (const [a, b] of this.parts(open + 1)) {
        const key = w[a].replace(/['"]/g, '');
        if (key === js.background && w[a + 2] === 'true') background = true;
        if (key === js.command) arg = [w[a + 1] === ':' ? a + 2 : a, b];
      }
    } else {
      arg = w[open] === tick ? [open, end + 1] : this.parts(open)[0];
    }
    if (!arg) return;
    let deadline = Infinity;
    for (let j = end + 1; w[j] === '.' && pairs[j + 2] > j; j = pairs[j + 2] + 1) {
      if (w[j + 1] === js.timeout) {
        const ms = this.number(this.parts(j + 2)[0], context.values);
        if (ms >= 0) deadline = Math.min(deadline, ms);
      }
    }
    // Each text runs once per enclosing iteration. Other statements in the
    // body still use the full loop count.
    const list = context.commands;
    const fromList = list && arg[1] === arg[0] + 1 && w[arg[0]] === list.name;
    const inputs = fromList ? this.parts(list.array) : [arg];
    const place = {
      count: fromList ? list.count : context.count, loop: context.loop, branch: context.branch, background,
    };
    for (const input of inputs) {
      let command = this.value(input, context.values);
      if (typeof command !== 'string') {
        // Plain strings joined from an array are read. A command made by a
        // decoder is hidden. Any other command built at run time is ordinary work.
        const source = this.initializer(...input);
        command = this.joined(source, context.values);
        if (typeof command !== 'string') {
          if (!tool && this.spend(source[1] - source[0]) && this.decodes(source)) this.hidden(i, end + 1, context, place.count);
          continue;
        }
      }
      if (!this.spend(command.length)) return this.unread(i, end + 1);
      this.shellRead = true;
      if (!net.catch(command, true).length) continue;
      const reader = new ShellReader();
      const items = reader.read(command, place, tool ? name : undefined);
      if (deadline < config.waitMs) reader.cap(0, deadline, place);
      const [start, last] = input;
      const template = w[start] === tick && last > start + 2;
      const from = this.offsets[start] + 1;
      const written = template && this.source.slice(from, Math.min(from + config.previewChars, this.offsets[last - 1]));
      for (const item of items) {
        if (template) item.text = written;
        this.items.push(item);
      }
    }
  }

  // atob(...), Buffer.from(...), eval(...) and the like inside the tokens of a range.
  decodes([start, end]) {
    const { words: w } = this;
    for (let k = start; k < end; k++) {
      if (decoders.some(tokens => tokens.every((token, j) => w[k + j] === token) && w[k + tokens.length] === '(')) return true;
    }
    return false;
  }

  // ['a', 'b'].join(' '): the text of an array of plain strings, or nothing.
  joined([start, end], values) {
    const { words: w, pairs } = this;
    const close = pairs[start];
    if (w[start] !== '[' || !(close > start) || w[close + 1] !== '.' || w[close + 2] !== 'join' ||
        w[close + 3] !== '(' || pairs[close + 3] !== end - 1) return;
    const [separator] = this.parts(close + 3);
    const glue = separator ? this.value(separator, values) : ',';
    const texts = this.parts(start).map(part => this.value(part, values));
    const plain = text => typeof text === 'string' ? !text.includes('$' + '{') : Number.isFinite(text);
    if (plain(glue) && texts.every(plain)) return texts.join(glue);
  }

  // An awaited call whose code or command the reader cannot see. It runs for
  // as long as that code decides, so it is a pause of unknown length.
  hidden(start, end, context, count = context.count) {
    const { loop, limit, branch } = context;
    this.items.push({ type: 'pause', count, loop, limit, branch, unawaited: false, promise: false, ms: NaN, text: this.text(start, end) });
  }

  // Facts read from a nested script run inside the caller's loop, race and join.
  adopt(item, context, awaited) {
    if (item.type === 'mention') return;
    const outer = { ...item };
    if (item.count !== undefined) {
      outer.count = item.count * context.count;
      outer.loop = item.loop || context.loop;
      outer.limit = item.limit || context.limit;
      outer.branch = item.branch ?? context.branch;
      if (awaited) outer.unawaited = false;
    }
    this.items.push(outer);
  }

  // The ( of a plain group around a name, as in (0, eval) or (eval). A ( that
  // opens the arguments of a call is not one.
  grouped(start, close) {
    const { words: w, pairs } = this;
    const open = w[close] === ')' ? pairs[close] : undefined;
    if (!(open < start) || w[open] !== '(' || (open !== start - 1 && w[start - 1] !== ',')) return;
    const before = w[open - 1];
    if (open > 0 && (identifier.test(before) || before === ']') && !js.regexBefore.includes(before)) return;
    return open;
  }

  // The argument that holds the code: the first of eval(code), the last of
  // Function(code), since the ones before it name parameters. call(thisArg, ...)
  // skips its first argument. apply(thisArg, list) takes them from a list; false
  // means a list the reader cannot see.
  codeOf(open, via, maker) {
    const { words: w, pairs } = this;
    let args = this.parts(open);
    if (via === js.apply) {
      const [first, last] = args[1] ? this.initializer(...args[1]) : [];
      if (first === undefined) return;
      if (w[first] !== '[' || pairs[first] !== last - 1) return false;
      args = this.parts(first);
    } else if (via) args = args.slice(1);
    return maker ? args.at(-1) : args[0];
  }

  // eval(code) and new Function(code)(): a code string that resolves to plain
  // text is read as a script of its own. Any other code is hidden. The same
  // holds for window.eval(code), (0, eval)(code), eval.call(thisArg, code) and
  // eval.apply(thisArg, [code]), and for Function in those forms.
  evaluate(i, context) {
    const { words: w, pairs } = this;
    const maker = js.constructors.includes(w[i]);
    let start = i;
    if (w[i - 1] === '.' || w[i - 1] === '?.') {
      if (!js.globals.includes(w[i - 2])) return;
      start = i - 2;
    } else if (maker && w[i - 1] === 'new') start = i - 1;
    let next = i + 1;
    const group = this.grouped(start, next);
    if (group !== undefined) {
      start = group;
      next++;
    }
    const via = w[next] === '.' && w[next + 2] === '(' && [js.call, js.apply].includes(w[next + 1]) ? w[next + 1] : undefined;
    const open = via ? next + 2 : next;
    const close = pairs[open];
    if (w[open] !== '(' || !(close > open)) return;
    let end = close + 1;
    if (maker) {
      // new Function(code) only builds the function. It matters once called.
      if (w[end] !== '(' || !(pairs[end] > end)) return;
      end = pairs[end] + 1;
    }
    const range = this.codeOf(open, via, maker);
    if (range === undefined) return;
    const awaited = this.isAwaited(start, context);
    const code = range && this.value(range, context.values);
    if (typeof code !== 'string' || code.includes('$' + '{') || this.depth >= config.maxDepth) {
      if (awaited) this.hidden(start, end, context);
      return;
    }
    if (!this.spend(code.length + 1)) return this.unread(start, end);
    const inner = new ScriptReader().read(code, { processTimers: this.processTimers, depth: this.depth + 1 });
    for (const item of inner) this.adopt(item, context, awaited);
  }

  // Reflect.apply(name, thisArg, [args]) calls name(args).
  reflect(i, context) {
    const { words: w, pairs } = this;
    if (w[i + 1] !== '.' || w[i + 2] !== js.apply || w[i + 3] !== '(' || !(pairs[i + 3] > i + 3)) return;
    const [target, , list] = this.parts(i + 3);
    if (!list || target[1] !== target[0] + 1) return;
    const [first, last] = this.initializer(...list);
    if (w[first] === '[' && pairs[first] === last - 1) return this.pause(first, context, { i: target[0] });
    // A known pause called with arguments the reader cannot see has no known length.
    if (Object.hasOwn(js.pauseArgs, this.aliases.get(w[target[0]]) ?? w[target[0]])) this.hidden(i, pairs[i + 3] + 1, context);
  }

  // The [ after globalThis, self or tools when a function is looked up by key.
  bracket(i) {
    const { words: w } = this;
    if (w[i - 1] === '.' || w[i - 1] === '?.' || !(js.globals.includes(w[i]) || w[i] === js.tools)) return 0;
    const open = w[i + 1] === '?.' ? i + 2 : i + 1;
    return w[open] === '[' ? open : 0;
  }

  // globalThis[key](...) and tools[key](...): a key that resolves to text names
  // the function. Any other key hides what an awaited call runs.
  computed(i, context) {
    const { words: w, pairs } = this;
    const open = this.bracket(i);
    const close = pairs[open];
    const call = close + 1;
    if (!(close > open) || w[call] !== '(' || !(pairs[call] > call)) return;
    const key = this.value([open + 1, close], context.values);
    if (typeof key !== 'string' || key.includes('$' + '{')) {
      if (this.isAwaited(i, context)) this.hidden(i, pairs[call] + 1, context);
      return;
    }
    if (w[i] === js.tools) return this.snippet(i, context, { name: key, open: call });
    return this.pause(call, context, { i, name: key });
  }

  walk(start, end, context) {
    const { words: w } = this;
    const scopes = [];
    const groups = new Map();
    for (let i = start; i < end; i++) {
      if (this.active.size && --this.helperSteps < 0) return this.unread(i, end);
      while (scopes.length && scopes.at(-1).end <= i) context = scopes.pop().parent;
      const member = this.members.get(i);
      if (member) {
        // A helper may run several times. Each invocation has its own joins.
        if (!groups.has(member.join)) groups.set(member.join, { parent: context.branch });
        const branch = { group: groups.get(member.join) };
        scopes.push({ end: member.end, parent: context });
        context = { ...context, branch, awaited: context.awaited || member.awaited, mapEnd: member.mapEnd };
      }
      const word = w[i];
      const fn = this.definitions.get(i);
      if (fn) {
        if (fn.recursive && !this.awaited.has(fn.name)) this.invoke(fn, [], context);
        i = Math.max(i, fn.end - 1);
        continue;
      }
      let scope;
      if (js.loops.includes(word) && w[i - 1] !== '.' && !this.trailing.has(i)) scope = this.loop(i, context);
      else if (word === 'Promise') scope = this.promise(i, context);
      else if (js.iteration.includes(word)) scope = this.iteration(i, context);
      else if (word === js.reflect) scope = this.reflect(i, context);
      else if (js.evaluators.includes(word) || js.constructors.includes(word)) this.evaluate(i, context);
      else if (this.bracket(i)) scope = this.computed(i, context);
      else if (word === '$' || word === js.tools) this.snippet(i, context);
      else if (word === '(') scope = this.pause(i, context);
      if (scope?.skip) {
        i = scope.end;
      } else if (scope?.end > i) {
        scopes.push({ end: scope.end, parent: context });
        context = { ...context, ...scope };
      }
    }
  }
}
