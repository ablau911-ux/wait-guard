import { config } from '../HookEvent.mjs';
import { Net } from '../Net.mjs';
import { NumberReader } from './NumberReader.mjs';
import { ShellReader } from './ShellReader.mjs';

const js = config.script;
const net = new Net();
const signWords = new Set(config.signs.map(word => word.toLowerCase()));
const tick = '\x60';
const identifier = /^[a-z_$][\w$]*$/i;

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
  const scan = /\/\/[^\r\n\u2028\u2029]*|\/\*[\s\S]*?(?:\*\/|$)|(?:\d[\d_]*\.?[\d_]*|\.[\d_]+)[eE][+-]?[\d_]+|0[xob][\da-fA-F_]+n?|(?:\d[\d_]*\.?[\d_]*|\.[\d_]+)n?|[\w$]+|=>|\?\.|\+\+|--|<=|>=|\+=|-=|[\r\n\u2028\u2029]|\S/g;
  let raw = false;
  while (scan.lastIndex < source.length) {
    let word, start;
    if (raw) {
      let i = scan.lastIndex;
      for (; i < source.length; i++) {
        if (source[i] === '\\') i++;
        else if (source[i] === tick || (source[i] === '$' && source[i + 1] === '{')) break;
      }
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
      if (word.startsWith('//') || word.startsWith('/*')) continue;
      const regex = word === '/' && (!words.length || js.regexBefore.includes(words.at(-1)));
      if (regex || word === '"' || word === "'") {
        scan.lastIndex = literalEnd(source, start, regex);
        word = source.slice(start, scan.lastIndex);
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
  return { source, words, pairs, offsets, ends, breaks };
}

export class ScriptReader {
  read(source) {
    Object.assign(this, tokenize(source));
    this.items = [];
    this.constants = new Map();
    this.aliases = new Map();
    this.functions = new Map();
    this.definitions = new Map();
    this.awaited = new Set();
    this.active = new Set();
    this.budget = config.maxExpansionChars;
    this.trailing = new Set();
    this.collect();
    this.walk(0, this.words.length, { count: 1, loop: false, values: this.constants });
    if (!this.items.length) this.items.push({ type: 'mention', text: source });
    return this.items;
  }

  // Top-level arguments or array members. Jump over nested groups in one step.
  parts(open) {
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
    return parts;
  }

  text(start, end) {
    return this.source.slice(this.offsets[start], this.offsets[end]).trim();
  }

  number(range, values, depth = 0) {
    if (!range || depth > config.maxDepth) return NaN;
    const { words: w, pairs } = this;
    let [a, b] = range;
    while (w[a] === '(' && pairs[a] === b - 1) { a++; b--; }
    if (a >= b) return NaN;
    if (a + 1 === b) {
      if (values.has(w[a])) return Number(values.get(w[a]));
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
    return NumberReader.parse(w.slice(a, b).join(' '), values);
  }

  value(range, values) {
    if (!range) return NaN;
    const [a, b] = range;
    const { words: w, pairs } = this;
    if (a + 1 === b && values.has(w[a])) return values.get(w[a]);
    if (w[a] === tick && pairs[a] === b - 1) {
      let result = '', start = this.offsets[a] + 1;
      for (let i = a + 1; i < b - 1 && pairs[i] > i; i = pairs[i] + 1) {
        result += this.source.slice(start, this.offsets[i]);
        result += this.number([i + 1, pairs[i]], values);
        start = this.offsets[pairs[i]] + 1;
      }
      return result + this.source.slice(start, this.offsets[b - 1]);
    }
    if (/^['"]/.test(w[a])) {
      let result = '';
      for (let i = a; i < b; i += 2) {
        if (!/^['"]/.test(w[i]) || (i > a && w[i - 1] !== '+')) return NaN;
        result += w[i].slice(1, -1).replace(/\\(["'\\nrt])/g, (_, ch) =>
          ch === 'n' ? '\n' : ch === 't' ? '\t' : ch === 'r' ? '\r' : ch);
      }
      return result;
    }
    return this.number(range, values);
  }

  collect() {
    const { words: w, pairs, ends } = this;
    const assigned = new Set();
    const parallel = [];
    this.initializers = new Map();
    this.members = new Map();
    for (let i = 0; i < w.length; i++) {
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
      if (w[i] === 'function' || w[i] === '=>') this.define(i);
      if (w[i] !== '=') continue;
      const name = w[i - 1];
      if (name === '}' && js.globals.includes(w[i + 1])) {
        for (const [a, b] of this.parts(pairs[i - 1])) {
          if (w[a] === 'sleep') this.aliases.set(w[b - 1], 'sleep');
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
      if (w[i + 1] === 'sleep' || this.aliases.has(w[i + 1])) this.aliases.set(name, 'sleep');
      if (end > i + 1 && js.declarations.includes(w[i - 2])) {
        const value = this.value([i + 1, end], this.constants);
        if (typeof value === 'string' || Number.isFinite(value)) this.constants.set(name, value);
      }
    }
    for (const i of parallel) this.parallel(i);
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
      else if (w[k] === 'setTimeout' && w[k + 1] === '(' && w[k + 2] === resolve && w[k + 3] === ',') {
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
    for (let i = fn.start; i < end; i++) {
      if (w[i] === name && w[i - 1] !== '.' && w[i - 1] !== '?.' &&
          (w[i + 1] === '(' || (w[i - 1] === '(' && js.references.includes(w[i - 2])))) {
        fn.recursive = true;
      }
      if (js.timers.includes(w[i])) fn.timer = true;
    }
    this.functions.set(name, fn);
    this.definitions.set(index, fn);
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
    if (w[i] === 'for') {
      const header = w.slice(open + 1, pairs[open]).join(' ');
      const counter = /^(?:(?:let|var|const) )?(\w+) = (\w+) ; \1 (<|<=|>|>=) (\w+) ; (?:\1 (\+\+|--|\+=|-=)(?: (\w+))?|(\+\+|--) \1)$/.exec(header);
      if (counter) {
        const resolve = token => Number(context.values.get(token) ?? token);
        const first = resolve(counter[2]), bound = resolve(counter[4]);
        const up = counter[3].startsWith('<');
        const step = resolve(counter[6] ?? 1);
        if (step > 0 && up === (counter[5] ?? counter[7]).startsWith('+')) {
          const distance = (up ? bound - first : first - bound) + Number(counter[3].endsWith('='));
          times = Math.max(0, Math.ceil(distance / step));
        }
      } else {
        const list = open + 1 + w.slice(open + 1, pairs[open]).indexOf('of');
        if (list < pairs[open] && list > open && w[list + 1] === '[') times = this.parts(list + 1).length;
      }
    }
    const empty = braced ? end === body + 2 || (end === body + 3 && w[body + 1] === ';') : body === end;
    const first = braced ? body + 1 : body;
    let clock = js.clock.includes(w[first]) && w[first + 1] === '.' && w[first + 2] === 'now' &&
      w[first + 3] === '(' && pairs[first + 3] === first + 4 &&
      first + 5 + Number(w[first + 5] === ';') === end - Number(braced);
    if (w[body + 1] === 'if' && w[body + 2] === '(') {
      const condition = body + 2;
      clock = w[pairs[condition] + 1] === 'break' &&
        w.slice(condition, pairs[condition]).some(word => js.clock.includes(word));
    }
    if (empty || clock) this.items.push({ type: 'busy', text: this.text(i, end) });
    return { end, loop: true, count: times * context.count };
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
      if (executor) this.invoke(executor, [], { ...context, promise: true });
      return { end: this.pairs[i + 1], promise: true };
    }
    if (w[i + 1] !== '.' || w[i + 3] !== '(') return;
    const end = this.pairs[i + 3];
    const awaited = this.isAwaited(i, context);
    if (js.parallel.includes(w[i + 2])) return { end, awaited };
    if (!js.race.includes(w[i + 2])) return;
    let limit = context.limit;
    if (w[i + 4] === '[') {
      limit ||= this.parts(i + 4).some(([a, b]) => {
        for (let k = a; k < b; k++) {
          if (Object.hasOwn(js.pauseArgs, w[k]) || this.aliases.has(w[k]) || this.functions.get(w[k])?.timer) return false;
        }
        return true;
      });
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
    if (direct && !fn && name === 'sleep') {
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
    const group = { parent: context.branch, longest: 0 };
    for (const input of inputs ?? [undefined]) {
      const branch = { group, elapsed: 0 };
      this.invoke(fn, [input], { ...context, branch });
    }
    return { end, skip: true };
  }

  invoke(fn, args, context) {
    if (this.active.has(fn) || this.active.size >= config.maxDepth) return;
    const values = new Map(context.values);
    for (const [index, [a, b]] of fn.parameters.entries()) {
      const fallback = this.words[a + 1] === '=' ? [a + 2, b] : undefined;
      values.set(this.words[a], this.value(args[index] ?? fallback, context.values));
    }
    const call = { ...context, values };
    if (fn.recursive) {
      call.loop = true;
      call.count = NaN;
    }
    this.active.add(fn);
    this.walk(fn.start, fn.end, call);
    this.active.delete(fn);
  }

  pause(open, context) {
    const { words: w, pairs } = this;
    if (!pairs[open] || (w[pairs[open] + 1] === '{' && !this.breaks.has(pairs[open] + 1))) return;
    let i = w[open - 1] === '?.' ? open - 2 : open - 1;
    let offset = 0;
    if (w[i] === 'call' && w[i - 1] === '.') {
      i -= 2;
      offset++;
    }
    if (w[i] === ')') i--;
    else if (w[i] === ']' && w[i - 1] === '0' && w[i - 3] === ']') i -= 4;
    const name = this.aliases.get(w[i]) ?? w[i];
    if (this.functions.has(name) && w[i - 1] !== '.' && w[i - 1] !== '?.') {
      this.invoke(this.functions.get(name), this.parts(open), { ...context, awaited: this.isAwaited(i, context) });
      return;
    }
    if (!Object.hasOwn(js.pauseArgs, name) || (js.atomic.includes(name) && w[i - 2] !== 'Atomics')) {
      // A sign used as a callee is executable text, even when its semantics
      // are unknown. Chained shell deadlines are handled by snippet().
      if (name && signWords.has(name.toLowerCase()) && !(name === 'timeout' && w[i - 1] === '.')) {
        this.items.push({ type: 'unknown', text: this.text(i, pairs[open] + 1) });
      }
      return;
    }
    if (name === 'setTimeout' && !context.promise && !context.limit) return;
    const range = this.parts(open)[js.pauseArgs[name] + offset];
    const duration = !range && name === 'setTimeout' ? 0 : this.number(range, context.values);
    const type = name === 'setInterval' ? 'interval' : 'pause';
    const { count, loop, limit, branch } = context;
    this.items.push({ type, count, loop, limit, branch, ms: Math.max(0, duration), text: this.text(i, pairs[open] + 1) });
  }

  snippet(i, context) {
    const { words: w, pairs } = this;
    const tool = w[i] === 'tools';
    if (tool && (w[i + 1] !== '.' || !js.shellCalls.includes(w[i + 2]))) return;
    const open = tool ? i + 3 : i + 1;
    const end = pairs[open];
    if (!end || (!tool && w[open] !== '(' && w[open] !== tick)) return;
    if (!this.isAwaited(i, context)) return;
    let command;
    if (tool) {
      for (const [a, b] of this.parts(open + 1)) {
        const key = w[a].replace(/['"]/g, '');
        if (key === 'command') command = this.value([w[a + 1] === ':' ? a + 2 : a, b], context.values);
      }
    } else {
      const arg = w[open] === tick ? [open, end + 1] : this.parts(open)[0];
      command = this.value(arg, context.values);
    }
    if (typeof command !== 'string' || !net.catch(command).length) return;
    let deadline = Infinity;
    for (let j = end + 1; w[j] === '.' && pairs[j + 2] > j; j = pairs[j + 2] + 1) {
      if (w[j + 1] === 'timeout') {
        const ms = this.number(this.parts(j + 2)[0], context.values);
        if (ms >= 0) deadline = Math.min(deadline, ms);
      }
    }
    const reader = new ShellReader();
    const place = { count: context.count, loop: context.loop, branch: context.branch };
    const items = reader.read(command, place);
    if (deadline < config.waitMs) reader.cap(0, deadline, place);
    for (const item of items) this.items.push(item);
  }

  walk(start, end, context) {
    const { words: w } = this;
    const scopes = [];
    const groups = new Map();
    for (let i = start; i < end; i++) {
      if (--this.budget < 0) throw new RangeError('expansion limit');
      while (scopes.length && scopes.at(-1).end <= i) context = scopes.pop().parent;
      const member = this.members.get(i);
      if (member) {
        // A helper may run several times. Each invocation has its own joins.
        if (!groups.has(member.join)) groups.set(member.join, { parent: context.branch, longest: 0 });
        const branch = { group: groups.get(member.join), elapsed: 0 };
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
      else if (word === '$' || word === 'tools') this.snippet(i, context);
      else if (word === '(') this.pause(i, context);
      if (scope?.skip) {
        i = scope.end;
      } else if (scope?.end > i) {
        scopes.push({ end: scope.end, parent: context });
        context = { ...context, ...scope };
      }
    }
  }
}
