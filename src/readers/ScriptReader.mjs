import { Belt } from '../Belt.mjs';
import { config, HookEvent } from '../HookEvent.mjs';
import { Net } from '../Net.mjs';
import { LongPause } from '../stations/LongPause.mjs';
import { NumberReader } from './NumberReader.mjs';
import { ShellReader } from './ShellReader.mjs';

const js = config.script;
const heartbeatCalls = new Set(config.heartbeatCalls);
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
    this.loopSteps = config.maxLoopSteps;
    this.helperChars = config.maxExpansionChars;
    this.pollSteps = config.maxExpansionChars;
    this.arguments = new Map();
    this.numeric = new Map();
    this.numericStrings = new Map();
    this.trailing = new Set();
    this.unreadEnds = [];
    this.shellRead = false;
    this.intervals = [];
    this.workSeen = 0;
    this.bareSeen = 0;
    this.heartbeatSteps = config.maxHelperSteps;
    this.hung = undefined;
    try {
      this.collect();
      this.walk(0, this.words.length, { count: 1, loop: false, values: this.constants });
    } catch {
      this.unread(0);
    }
    // A script the reader could not fully read gives no heartbeat. Neither does
    // a script run as its own process: an interval that is never cleared keeps
    // that process alive, so the plain interval policy stays in force there.
    if (!this.processTimers && !this.unreadEnds.length) this.heartbeats();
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
    this.updated = new Set();
    this.memberUpdates = new Set();
    const parallel = [];
    const bodies = [];
    this.initializers = new Map();
    this.members = new Map();
    if (w.includes('?')) this.ternaries();
    this.toolCalls = new Map();
    const visible = Object.assign(Object.create(null), Object.fromEntries(config.shellTools.map(name => [name, name])));
    const declarations = new Map();
    const scopes = [-1];
    const declare = (name, value) => {
      const start = scopes.at(-1);
      if (start === -1) visible[name] = value;
      else {
        if (!declarations.has(start)) declarations.set(start, new Map());
        declarations.get(start).set(name, value);
      }
    };
    for (let i = 0; i < w.length; i++) {
      while (bodies.length && bodies.at(-1).end <= i) bodies.pop();
      const owner = bodies.at(-1);
      while (scopes.length > 1 && pairs[scopes.at(-1)] <= i) scopes.pop();
      if (w[i] === '{' && pairs[i] > i) {
        scopes.push(i);
        if (owner?.start === i + 1) {
          for (const [a] of owner.parameters) declare(w[a], null);
        }
      }
      if (js.declarations.includes(w[i]) || w[i] === 'function') {
        if (identifier.test(w[i + 1])) declare(w[i + 1], null);
      }
      if (w[i] === '}' && w[i + 1] === '=' && js.declarations.includes(w[pairs[i] - 1])) {
        for (const [a, b] of this.parts(pairs[i])) {
          declare(w[b - 1], w[i + 2] === js.tools && config.shellTools.includes(w[a]) ? w[a] : null);
        }
      }
      if (owner && i >= owner.start) {
        if (js.timers.includes(w[i])) owner.timer = true;
        if (w[i] === owner.name && w[i - 1] !== '.' && w[i - 1] !== '?.' &&
            (w[i + 1] === '(' || (w[i - 1] === '(' && js.references.includes(w[i - 2])))) {
          owner.recursive = true;
        }
      }
      if (w[i] === 'if' && w[i + 1] === '(' && pairs[i + 1]) this.alternatives(i);
      if (w[i] === 'switch' && w[i + 1] === '(') this.switchCases(i);
      if (w[i] === 'Promise') {
        if (w[i - 1] === 'new' && w[i + 1] === '(') this.resolverTimers(i);
        if (w[i + 1] === '.' && js.parallel.includes(w[i + 2]) &&
            w[i + 3] === '(' && pairs[i + 3]) parallel.push(i);
      }
      if (w[i] === 'await') this.awaited.add(w[i + 1]);
      // A const binding can still gain enumerable keys through a member write.
      if (w[i] === '.' || w[i] === '[') {
        const after = w[i] === '.' ? i + 2 : pairs[i] + 1;
        if (w[after] === '(' || /^(?:=|\+\+|--|\+=|-=)$/.test(w[after]) ||
            w[after + 1] === '=' || w[i - 2] === '++' || w[i - 2] === '--') {
          this.memberUpdates.add(w[i - 1]);
        }
      }
      if (w[i] === '++' || w[i] === '--' || w[i] === '+=' || w[i] === '-=') {
        this.updated.add(w[i - 1]);
        if (w[i] === '++' || w[i] === '--') this.updated.add(w[i + 1]);
        this.constants.delete(w[i - 1]);
        if (w[i] === '++' || w[i] === '--') this.constants.delete(w[i + 1]);
      }
      if (w[i] === 'function' || w[i] === '=>') {
        const fn = this.define(i);
        if (fn) bodies.push(fn);
      }
      if (w[i] !== '=') continue;
      if (/^[*/%&|^<>]$/.test(w[i - 1])) this.updated.add(w[i - 2]);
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
    // Resolve after collecting declarations so a later function can shadow a global.
    // Restore bindings on block exit. Empty blocks cost no lookup depth.
    const undo = [];
    for (let i = 0; i < w.length; i++) {
      while (undo.length && undo.at(-1).end <= i) {
        const { name, previous } = undo.pop();
        visible[name] = previous;
      }
      const bindings = declarations.get(i);
      if (bindings) {
        for (const [name, value] of bindings) {
          undo.push({ end: pairs[i], name, previous: visible[name] });
          visible[name] = value;
        }
      }
      if (w[i + 1] === '(' && w[i - 1] !== '.' && w[i - 1] !== '?.' && visible[w[i]]) {
        this.toolCalls.set(i, visible[w[i]]);
      }
    }
    for (const i of parallel) this.parallel(i);

    // A race member or clock test can contain another complete one.
    // Index their contents once so each range query costs constant time.
    // An interval asks the same question of the call the script awaits.
    if (w.some(word => js.race.includes(word) || js.clock.includes(word) || word === js.interval || word === 'for')) {
      this.timers = new Uint32Array(w.length + 1);
      this.clocks = new Uint32Array(w.length + 1);
      this.awaits = new Uint32Array(w.length + 1);
      for (let i = 0; i < w.length; i++) {
        const timer = Object.hasOwn(js.pauseArgs, w[i]) || this.aliases.has(w[i]) || this.functions.get(w[i])?.timer;
        this.timers[i + 1] = this.timers[i] + Number(!!timer);
        this.clocks[i + 1] = this.clocks[i] + Number(js.clock.includes(w[i]));
        this.awaits[i + 1] = this.awaits[i] + Number(w[i] === 'await');
      }
    }
  }

  // The two bodies share the same maximum as members of a parallel join.
  // Use token boundaries so a condition still counts before either body.
  // Scan backwards so each colon already knows where its false arm ends.
  // Separate delimiter levels keep object properties out of outer expressions.
  ternaries() {
    const { words: w, pairs, ends } = this;
    const levels = [];
    let end = w.length;
    let colons = [];
    for (let i = w.length - 1; i >= 0; i--) {
      if (pairs[i] < i) {
        levels.push({ end, colons });
        end = i;
        colons = [];
      } else if (pairs[i] > i) {
        ({ end, colons } = levels.pop());
      } else if (w[i] === ';' || w[i] === ',') {
        end = i;
        colons = [];
      } else if (w[i] === ':') {
        colons.push({ colon: i, end });
        end = i;
      } else if (w[i] === '?' && colons.length && w[i - 1] !== '?' && w[i + 1] !== '?') {
        const arm = colons.pop();
        end = arm.end;
        this.members.set(i + 1, { join: i, end: arm.colon });
        this.members.set(arm.colon + 1, { join: i, end: Math.min(end, ends[arm.colon + 1]) });
      }
    }
  }

  switchCases(join) {
    const { words: w, pairs } = this;
    const open = pairs[join + 1] + 1;
    if (w[open] !== '{') return;
    const close = pairs[open];
    let start = open + 1;
    let exits = false;
    let body = -1;
    for (let i = start; i < close; i++) {
      // A case's own block runs unconditionally. Keep skipping nested
      // blocks so a conditional break cannot hide fall-through.
      if (w[i] === '{' && w[i - 1] === ':' && i > body) {
        body = pairs[i];
        continue;
      }
      if (pairs[i] > i) {
        i = pairs[i];
        continue;
      }
      if ((w[i] === 'case' || w[i] === 'default') && w[i - 1] !== '.') {
        if (exits) {
          this.members.set(start, { join, end: i });
          start = i;
          exits = false;
        }
      }
      // Only unconditional transfers split a fall-through chain.
      if ((pairs[i - 1] === body || w[i - 1] === ';' || w[i - 1] === ':' || w[i - 1] === '}') &&
          (w[i] === 'break' || w[i] === 'return' || w[i] === 'throw' || w[i] === 'continue')) exits = true;
    }
    if (start > open + 1) this.members.set(start, { join, end: close });
  }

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
      this.members.set(start, { join: i, end, awaited });
    }
  }

  // Sibling timers scheduled on the same resolver represent one wait.
  // Skip nested callbacks: a timer started by another timer is sequential.
  resolverTimers(i) {
    const { words: w, pairs } = this;
    const executor = this.executor(i);
    if (!executor) return;
    const { resolve, first, last } = executor;
    for (let k = first; k < last; k++) {
      if (pairs[k] > k) k = pairs[k];
      else if (w[k] === js.timer && w[k + 1] === '(' && w[k + 2] === resolve && w[k + 3] === ',') {
        this.members.set(k, { join: i, end: pairs[k + 1] + 1 });
      }
    }
  }

  // The inline executor of `new Promise(` at token i: its parameter names and
  // the token range inside its braced body. Other forms have no such range.
  executor(i) {
    const { words: w, pairs } = this;
    const first = i + 2 + Number(w[i + 2] === 'async');
    const params = w[first] === 'function' ? first + 1 : first;
    const open = w[params] === '(';
    const close = open ? pairs[params] : params;
    const resolve = open ? w[params + 1] : w[params];
    const reject = open && w[params + 2] === ',' && identifier.test(w[params + 3]) ? w[params + 3] : undefined;
    const body = close + (w[close + 1] === '=>' ? 2 : 1);
    if (w[body] !== '{' || !identifier.test(resolve)) return;
    return { resolve, reject, first: body + 1, last: pairs[body] };
  }

  // Look for a settlement call, or a resolver passed directly to a real
  // call. Timer arguments, nested promises and uncalled helpers cannot prove
  // that this executor settles through work.
  settles(first, last, name, depth = 0) {
    if (depth > config.maxDepth) return false;
    const { words: w, pairs } = this;
    for (let k = first; k < last; k++) {
      const fn = this.definitions.get(k);
      if (fn) { k = fn.end; continue; }
      if (w[k] === 'new' && w[k + 1] === 'Promise' && w[k + 2] === '(') {
        k = pairs[k + 2];
        continue;
      }
      if (Object.hasOwn(js.pauseArgs, w[k]) && w[k + 1] === '(') {
        k = pairs[k + 1];
        continue;
      }
      if (w[k] === name && w[k - 1] !== '.' && w[k - 1] !== '?.' && w[k + 1] === '(') return true;
      if (w[k] !== '(' || !(pairs[k] > k)) continue;
      // Parameter lists are not calls. Skip shadowed callback bodies.
      const close = pairs[k];
      if (w[close + 1] === '=>') {
        const helper = this.definitions.get(close + 1);
        if (helper) { k = helper.end; continue; }
        if (this.parts(k).some(([a]) => w[a] === name)) {
          k = w[close + 2] === '{' ? pairs[close + 2] : this.ends[close + 2];
        } else k = close + 1;
        continue;
      }
      const callee = w[k - 1];
      if (!identifier.test(callee) && callee !== ')') continue;
      for (const [a, b] of this.parts(k)) {
        if ((b === a + 1 && w[a] === name) || this.settles(a, b, name, depth + 1)) return true;
      }
      k = close;
    }
    return false;
  }

  // Only rejecting timers beside a non-timer settlement limit real work.
  limits(i) {
    const { words: w, pairs } = this;
    const executor = this.executor(i);
    if (!executor?.reject) return;
    const { resolve, reject, first, last } = executor;
    const timers = new Set();
    for (let k = first; k < last; k++) {
      if (w[k] === js.timer && w[k + 1] === '(' && pairs[k + 1] > k) {
        const [a, b] = this.parts(k + 1)[0] ?? [k, k];
        const direct = b === a + 1 && w[a] === reject;
        if ((direct || this.settles(a, b, reject)) && !w.slice(a, b).includes(resolve)) timers.add(k);
        k = pairs[k + 1];
      }
    }
    return this.settles(first, last, resolve) ? timers : undefined;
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

  // Repeated floating-point addition can drift by more than one iteration. Emulate when the
  // shared budget permits; otherwise bound the count using a lower bound on each increment.
  // Exactly representable binary steps on the safe integer lattice need no emulation budget.
  countFloatLoop(first, bound, step, comparison, estimate) {
    const up = comparison.startsWith('<');
    const next = i => (up ? i + step : i - step);
    const holds = { '<': i => i < bound, '<=': i => i <= bound, '>': i => i > bound, '>=': i => i >= bound }[comparison];
    if (!holds(first)) return 0;
    if (next(first) === first) return Infinity;
    const distance = up ? bound - first : first - bound;
    if (step === 2 ** Math.round(Math.log2(step)) &&
        [first / step, bound / step, distance / step].every(Number.isSafeInteger)) return estimate;
    // A full ulp at the largest operand magnitude bounds the rounding error, including
    // binade crossings. A nonpositive lower increment cannot establish termination.
    const error = Math.max(Math.abs(first), Math.abs(bound), step) * Number.EPSILON;
    const minimumStep = step - error;
    const upper = minimumStep > 0 ? Math.ceil(distance / minimumStep) + 1 : Infinity;
    if (estimate + 1 > this.loopSteps) return upper;
    let count = 0;
    for (let i = first; holds(i); i = next(i)) {
      if (this.loopSteps <= 0) return upper;
      this.loopSteps--;
      count++;
      if (next(i) === i) return Infinity;
    }
    return count;
  }

  // Only a fixed earlier reading of the same clock bounds a live reading.
  clockBound([a, b], values) {
    const w = this.words;
    if (!this.clockRead(a)) return;
    const elapsed = w[a + 5] === '-';
    const name = w[a + 6];
    const init = this.initializers.get(name);
    if (!init || this.updated.has(name)) return;
    const [start, end] = init;
    if (end > a || !js.declarations.includes(w[start - 3]) ||
        w[start] !== w[a] || !this.clockRead(start)) return;
    if (elapsed) {
      if (end !== start + 5 || w[a + 7] !== '<' || b !== a + 9) return;
    } else if (w[a + 5] !== '<' || b !== a + 7 || w[start + 5] !== '+' || end !== start + 7) return;
    const ms = this.remaining(a, b, values);
    if (Number.isFinite(ms)) return ms;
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
    // The tokens that decide whether another round runs, when the header has them.
    let repeatIf;
    if (isDo) {
      const trailing = w[end] === ';' ? end + 1 : end;
      if (w[trailing] === 'while') {
        this.trailing.add(trailing);
        if (pairs[trailing + 1] > trailing + 1) repeatIf = [trailing + 2, pairs[trailing + 1]];
      }
    } else if (w[i] === 'while') repeatIf = [open + 1, pairs[open]];

    let times = NaN;
    let spin = true;
    let commands, collection;
    if (w[i] === 'for') {
      const close = pairs[open];
      let list, firstSemi, lastSemi;
      for (let k = open + 1; k < close; k++) {
        if (pairs[k] > k) k = pairs[k];
        else if (w[k] === 'of' || w[k] === 'in') list = k;
        else if (w[k] === ';') {
          firstSemi ??= k;
          lastSemi = k;
        }
      }
      if (list !== undefined && firstSemi === undefined && !context.loop) {
        collection = { id: i, pauses: [], work: false };
      }
      spin = list === undefined && (lastSemi === undefined || lastSemi + 1 === close);
      if (spin && firstSemi !== undefined) repeatIf = [firstSemi + 1, lastSemi];
      const start = open + (js.declarations.includes(w[open + 1]) ? 2 : 1);
      const index = w[start];
      // A negative start or bound is a '-' token before its literal or name. It
      // shifts the fixed header positions; any other operand stays unknown.
      const negatedStart = w[start + 2] === '-';
      const semi = start + 3 + Number(negatedStart);
      const negatedBound = w[semi + 3] === '-';
      const boundAt = semi + 3 + Number(negatedBound);
      // A boolean guard joined with && can only shorten the counted loop.
      // Keep other expressions unknown: OR, calls and assignments may bypass
      // the bound or change the counter while evaluating the condition.
      let conditionEnd = boundAt + 1;
      while (conditionEnd < lastSemi && w[conditionEnd] === '&' && w[conditionEnd + 1] === '&') {
        let guard = conditionEnd + 2;
        while (w[guard] === '!') guard++;
        if (!identifier.test(w[guard] ?? '')) break;
        conditionEnd = guard + 1;
      }
      if (conditionEnd === lastSemi && w[start + 1] === '=' && w[semi] === ';' && w[semi + 1] === index) {
        const resolve = (token, negated = false) => {
          const value = this.asNumber(context.values.get(token) ?? token);
          return negated ? -value : value;
        };
        const first = resolve(w[semi - 1], negatedStart), bound = resolve(w[boundAt], negatedBound);
        const comparison = w[semi + 2];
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
          const numbers = [first, bound, step];
          if (numbers.every(Number.isFinite) && !numbers.every(Number.isInteger)) {
            times = this.countFloatLoop(first, bound, step, comparison, times);
          }
        }
      } else if (w[list] === 'in') {
        const [literal, end] = this.initializer(list + 1, close);
        const name = w[list + 1];
        const stable = literal === list + 1 || (end <= list && w[literal - 3] === 'const' &&
          !this.updated.has(name) && !this.memberUpdates.has(name));
        const object = w[literal] === '{';
        if (stable && (object || w[literal] === '[') && pairs[literal] === end - 1) {
          const entries = this.parts(literal);
          if (entries.every(([a, b]) => {
            if (w[a] === '.' && w[a + 1] === '.' && w[a + 2] === '.') return false;
            return !object || (w[a] !== '[' && (b === a + 1 || w[a + 1] === ':' || w[a + 1] === '('));
          })) times = entries.length;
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
    let clock = this.clockRead(first) && first + 5 + Number(w[first + 5] === ';') === end - Number(braced);
    if (w[body + 1] === 'if' && w[body + 2] === '(') {
      const condition = body + 2;
      clock = w[pairs[condition] + 1] === 'break' && this.clocks &&
        this.clocks[pairs[condition]] > this.clocks[condition];
    }
    const busy = spin && (empty || clock);
    const ms = repeatIf ? this.clockBound(repeatIf, context.values) : undefined;
    const deadline = ms === undefined ? undefined : { ms, from: this.items.length };
    if (busy && empty && ms < config.waitMs) {
      const { count, loop, limit, branch } = context;
      this.items.push({ type: 'pause', count, loop, limit, branch, ms, text: this.text(i, end) });
    } else if (busy) this.items.push({ type: 'busy', text: this.text(i, end) });
    // A loop that only probes is judged when its scope closes, once its
    // body has shown whether it pauses.
    const poll = !busy && spin && repeatIf && this.polls(repeatIf, braced ? body + 1 : body, braced ? end - 1 : end)
      ? { text: this.text(i, end), from: this.items.length } : undefined;
    if (!busy) this.clockWait(i, end, context);
    return { end, loop: true, count: times * context.count, collection: Number.isFinite(times) ? undefined : collection, commands, poll, deadline: busy ? undefined : deadline };
  }

  // A probe asks about something outside the script: a shell command, a
  // tool call, or one of the calls named in the config.
  isProbe(i) {
    const w = this.words;
    if (w[i] === '$') return w[i + 1] === tick || w[i + 1] === '(';
    if (this.toolCalls.has(i)) return true;
    if (w[i] === js.tools) return w[i + 1] === '.';
    return js.probes.includes(w[i]) && w[i + 1] === '(';
  }

  some(start, end, test) {
    for (let i = start; i < end; i++) if (test(i)) return true;
    return false;
  }

  // The `=` of an assignment or declaration at the top level of a statement.
  assignment(start, end) {
    const { words: w, pairs } = this;
    for (let i = start; i < end; i++) {
      if (pairs[i] > i) i = pairs[i];
      else if (w[i] === '=' && w[i - 1] !== '=' && w[i - 1] !== '!' && w[i + 1] !== '=') return i;
    }
    return -1;
  }

  // A poll runs probes again and again with no pause until one answers.
  // Its header never ends the loop alone: it is endless, or it tests what
  // the loop read. Each statement of the body probes, derives from a probe
  // or leaves on a test. Nothing counts and nothing else is done, so a
  // bounded loop of work and a loop over a list are never polls.
  polls([from, to], start, end) {
    const { words: w, pairs, ends } = this;
    // Its own budget: a poll check must never use up what the shell
    // commands and numbers of the script still need to be read.
    if ((this.pollSteps -= to - from) < 0) return false;
    const counts = i => js.counters.includes(w[i]);
    if (this.some(from, to, counts)) return false;
    const probe = i => this.isProbe(i);
    const names = new Set();
    const seen = new Set();
    let probes = false;
    for (let s = start; s < end;) {
      if (w[s] === ';') {
        s++;
        continue;
      }
      // A block or a label is more than one probe: leave it to the other readers.
      if (js.blocks.includes(w[s]) || w[s + 1] === ':') return false;
      let stop = Math.min(ends[s], end);
      if (stop <= s) return false;
      const leaves = w[s] === 'if' && w[s + 1] === '(' && pairs[s + 1] > s + 1;
      const then = leaves ? pairs[s + 1] + 1 : -1;
      const braced = w[then] === '{';
      if (braced) stop = Math.min(pairs[then] + 1, end);
      // Each statement is read once, so the whole check stays linear.
      if ((this.pollSteps -= stop - s) < 0 || this.some(s, stop, counts)) return false;
      if (leaves) {
        // Leaving on a test: `if (...) break`, with or without braces.
        if (!js.exits.includes(w[braced ? then + 1 : then])) return false;
        probes ||= this.some(s, pairs[s + 1], probe);
      } else {
        const equals = this.assignment(s, stop);
        const probed = this.some(s, stop, probe);
        const derived = equals >= 0 && this.some(equals + 1, stop, i => names.has(w[i]));
        if (!probed && !derived) return false;
        probes ||= probed;
        if (equals >= 0) {
          // Updating an input of an earlier probe advances the work (pagination,
          // queue position, etc.) rather than asking the same question again.
          if (seen.has(w[equals - 1])) return false;
          // `a =` or `{ a, b } =`: every name this statement sets.
          const open = pairs[equals - 1] < equals - 1 ? pairs[equals - 1] : equals - 2;
          for (let k = open + 1; k < equals; k++) if (identifier.test(w[k])) names.add(w[k]);
        }
      }
      for (let k = s; k < stop; k++) seen.add(w[k]);
      s = stop;
    }
    const asks = this.some(from, to, probe);
    const endless = from === to || (to === from + 1 && js.forever.includes(w[from]));
    return (probes || asks) && (endless || asks || this.some(from, to, i => names.has(w[i])));
  }

  // Close a scope. A poll with nothing else read inside it is a busy loop:
  // a pause, or any wait item but a bare mention, leaves it to the pause stations.
  leave({ parent, poll, deadline, collection }) {
    // Account for one round of settling time on runtime collections.
    if (collection?.work && collection.pauses.reduce((sum, p) => sum + p.ms, 0) < config.intervalMs) {
      for (const pause of collection.pauses) pause.count = parent.count;
    }
    if (deadline && !deadline.nested) {
      const pauses = this.items.slice(deadline.from).filter(item => item.type === 'pause');
      // The final sleep can start just before the deadline.
      if (pauses.length === 1 && pauses[0].loop && Number.isFinite(pauses[0].ms)) {
        pauses[0].ms = deadline.ms + pauses[0].ms;
        pauses[0].count = parent.count;
      }
    }
    if (poll && this.items.slice(poll.from).every(item => item.type === 'mention')) {
      this.items.push({ type: 'busy', text: poll.text });
    }
    return parent;
  }

  // A read of the clock at token i: Date.now(), performance.now().
  clockRead(i) {
    const { words: w, pairs } = this;
    return js.clock.includes(w[i]) && w[i + 1] === '.' && w[i + 2] === 'now' &&
      w[i + 3] === '(' && pairs[i + 3] === i + 4;
  }

  // A loop that tests the clock and awaits nothing only spins until its
  // deadline. Count it as a pause of the time left, so the pause stations
  // decide: a long or unknown deadline blocks, a short one passes.
  clockWait(i, end, context) {
    const { words: w, pairs } = this;
    if (!this.clocks) return;
    let open = w[i + 1] === 'await' ? i + 2 : i + 1;
    if (w[i] === 'do') {
      open = (w[end] === ';' ? end + 1 : end) + 1;
      if (w[open - 1] !== 'while') return;
    }
    if (w[open] !== '(' || !pairs[open]) return;
    let a = open + 1, b = pairs[open];
    if (w[i] === 'for') {
      // Only the middle clause of for (start; test; step) is the test.
      const semicolons = [];
      for (let k = a; k < b; k++) {
        if (pairs[k] > k) k = pairs[k];
        else if (w[k] === ';') semicolons.push(k);
      }
      if (semicolons.length !== 2) return;
      [a, b] = [semicolons[0] + 1, semicolons[1]];
    }
    if (this.clocks[b] === this.clocks[a]) return;
    // Awaited work in the head, the body or the do-while tail is real work.
    const last = Math.max(end, pairs[open] + 1);
    if (this.awaits[last] > this.awaits[i]) return;
    const { count, loop, limit, branch } = context;
    this.items.push({ type: 'pause', count, loop, limit, branch, ms: this.remaining(a, b, context.values), text: this.text(i, last) });
  }

  // Milliseconds the test [a, b) can hold a loop, or NaN when unreadable. It
  // must compare a clock read with a deadline made of a clock read plus an
  // offset, such as end = Date.now() + 60000 or Date.now() - start < 60000.
  remaining(a, b, values) {
    const { words: w, pairs } = this;
    // AND can only shorten the wait. OR can outlast the clock.
    const tests = [];
    for (let k = a, begin = a; k <= b; k++) {
      if (pairs[k] > k) k = pairs[k];
      else if (w[k] === '|') return NaN;
      else if (k === b || w[k] === '&') {
        if (this.clocks[k] > this.clocks[begin]) tests.push([begin, k]);
        begin = k + 1;
      }
    }
    if (tests.length !== 1) return NaN;
    const [from, to] = tests[0];
    let compare = -1;
    for (let k = from; k < to; k++) {
      if (pairs[k] > k) k = pairs[k];
      else if (/^[<>]=?$/.test(w[k])) {
        if (compare >= 0) return NaN;
        compare = k;
      }
    }
    if (compare < 0) return NaN;
    const [leftClocks, leftMs] = this.sum(from, compare, values);
    const [rightClocks, rightMs] = this.sum(compare + 1, to, values);
    // The loop runs while the smaller side is below the larger one.
    const less = w[compare].startsWith('<');
    const clocks = less ? rightClocks - leftClocks : leftClocks - rightClocks;
    const ms = less ? rightMs - leftMs : leftMs - rightMs;
    return clocks === 0 && Number.isFinite(ms) ? Math.max(0, ms) : NaN;
  }

  // A sum as [clock reads, milliseconds]. A name that holds a clock read
  // stands for what it was set to, so a deadline and its start cancel out.
  sum(a, b, values, depth = 0) {
    const { words: w, pairs } = this;
    let clocks = 0, ms = 0, sign = 1, start = a;
    for (let i = a; i <= b; i++) {
      if (pairs[i] > i) i = pairs[i];
      if (i < b && w[i] !== '+' && w[i] !== '-') continue;
      if (i > start) {
        const [termClocks, termMs] = this.sumTerm(start, i, values, depth);
        clocks += sign * termClocks;
        ms += sign * termMs;
      }
      sign = w[i] === '-' ? -1 : 1;
      start = i + 1;
    }
    return [clocks, ms];
  }

  sumTerm(a, b, values, depth) {
    const { words: w, pairs } = this;
    if (w[a] === '(' && pairs[a] === b - 1) return this.sum(a + 1, b - 1, values, depth);
    if (b === a + 5 && this.clockRead(a)) return [1, 0];
    const held = b === a + 1 && this.initializers.get(w[a]);
    if (held && !values.has(w[a])) {
      const [from, to] = held;
      if (depth > config.maxDepth || !this.spend(this.offsets[to] - this.offsets[from])) {
        this.unread(from, to);
        return [0, NaN];
      }
      return this.sum(from, to, values, depth + 1);
    }
    return [0, this.number([a, b], values)];
  }

  isAwaited(i, context) {
    const w = this.words;
    while (w[i - 1] === '(' && w[i - 2] === 'await') i--;
    return context.awaited || w[i - 1] === 'await' || (w[i - 1] === '=' && this.awaited.has(w[i - 2]));
  }

  promise(i, context) {
    const w = this.words;
    if (w[i - 1] === 'new' && w[i + 1] === '(' && this.isAwaited(i - 1, context)) {
      if (this.unsettled().has(i)) this.never(i - 1, this.pairs[i + 1] + 1, context);
      const executor = this.functions.get(w[i + 2]);
      const first = i + 2;
      const params = w[first] === 'function' ? first + 1 : first;
      const resolve = executor ? w[executor.parameters[0]?.[0]] : w[w[params] === '(' ? params + 1 : params];
      const promise = { resolve };
      if (executor) this.invoke(executor, [], { ...context, promise });
      return { end: this.pairs[i + 1], promise, limits: this.limits(i) };
    }
    if (w[i + 1] !== '.' || w[i + 3] !== '(') return;
    const end = this.pairs[i + 3];
    const awaited = this.isAwaited(i, context);
    if (awaited && js.emptyHangs.includes(w[i + 2]) && w[i + 4] === '[' && w[i + 5] === ']' && end === i + 6) {
      this.never(i, end + 1, context);
    }
    if (js.parallel.includes(w[i + 2])) return { end, awaited };
    if (!js.race.includes(w[i + 2])) return;
    let limit = context.limit;
    if (w[i + 4] === '[') {
      limit ||= this.parts(i + 4).some(([a, b]) => this.timers[a] === this.timers[b]);
    }
    return { end, awaited, limit };
  }

  // An awaited promise that nothing can settle holds the script until its time
  // limit. It enters the belt as a pause that never ends, which the
  // unknown-length station blocks.
  never(start, end, context) {
    const { count, loop, limit, branch } = context;
    this.items.push({ type: 'pause', count, loop, limit, branch, ms: NaN, text: this.text(start, end) });
  }

  // The positions of the `new Promise(` calls whose inline executor can never
  // settle: it has no parameter, or each parameter, and each name it is copied
  // to with `name = param`, is neither called nor passed on anywhere in the
  // script. That needs the whole script, so one scan answers every promise.
  unsettled() {
    if (this.hung) return this.hung;
    const { words: w } = this;
    const throws = new Uint32Array(w.length + 1);
    for (let i = 0; i < w.length; i++) throws[i + 1] = throws[i] + Number(w[i] === 'throw' || w[i] === 'arguments');
    const executors = [], inert = new Set(), names = new Set();
    for (let i = 0; i < w.length; i++) {
      if (w[i] !== 'Promise' || w[i - 1] !== 'new' || w[i + 1] !== '(') continue;
      const params = this.executorParams(i + 1, throws);
      if (!params) continue;
      executors.push({ at: i, params });
      for (const param of params) {
        inert.add(param);
        names.add(w[param]);
      }
    }
    // A copy neither calls nor passes the parameter. Anything after the
    // copied name, such as a call or an operator, is a use.
    const copies = new Map(), targets = new Set();
    for (let i = 0; i < w.length; i++) {
      if (w[i + 1] !== '=' || w[i + 2] === '=' || w[i - 1] === '.' || !identifier.test(w[i]) || !names.has(w[i + 2])) continue;
      const next = w[i + 3];
      if (next !== undefined && !this.breaks.has(i + 3) && ![';', ')', ',', '}', ']'].includes(next)) continue;
      inert.add(i + 2);
      targets.add(w[i]);
      if (!copies.has(w[i + 2])) copies.set(w[i + 2], new Set());
      copies.get(w[i + 2]).add(w[i]);
    }
    // Any other mention of these names counts as a use. A declaration or an
    // assignment target only stores a value.
    const used = new Set();
    let declaring = false;
    for (let i = 0; i < w.length; i++) {
      const word = w[i];
      if (js.declarations.includes(word)) {
        declaring = true;
        continue;
      }
      const declared = declaring && identifier.test(word);
      if (declaring && word !== ',') declaring = declared && w[i + 1] === ',';
      if (declared || inert.has(i) || used.has(word) || !(names.has(word) || targets.has(word))) continue;
      if (w[i + 1] === '=' && w[i + 2] !== '=' && w[i - 1] !== '.') continue;
      used.add(word);
    }
    const settles = new Map();
    const canSettle = name => {
      if (!settles.has(name)) {
        settles.set(name, used.has(name) || [...(copies.get(name) ?? [])].some(copy => used.has(copy)));
      }
      return settles.get(name);
    };
    this.hung = new Set();
    for (const { at, params } of executors) {
      if (!params.some(param => canSettle(w[param]))) this.hung.add(at);
    }
    return this.hung;
  }

  // The parameter positions of the plain inline function given to
  // `new Promise(`. Any other executor, and any body that can throw (a throw
  // rejects the promise at once), is left unread.
  executorParams(open, throws) {
    const { words: w, pairs } = this;
    const arg = this.parts(open)[0];
    if (!arg) return;
    let [a, end] = arg;
    if (w[a] === 'async') a++;
    let list, body, params;
    if (w[a] === 'function') {
      a++;
      if (w[a] !== '(') a++;
      list = a;
      body = pairs[a] + 1;
      if (w[a] !== '(' || w[body] !== '{') return;
    } else if (w[a] === '(' && w[pairs[a] + 1] === '=>') {
      list = a;
      body = pairs[a] + 2;
    } else if (identifier.test(w[a]) && w[a + 1] === '=>') {
      params = [a];
      body = a + 2;
    } else {
      return;
    }
    if (list !== undefined) {
      if (!(pairs[list] > list)) return;
      params = [];
      for (const [x, y] of this.parts(list)) {
        if (y !== x + 1 || !identifier.test(w[x])) return;
        params.push(x);
      }
    }
    const braced = w[body] === '{';
    if (braced && pairs[body] !== end - 1) return;
    if (throws[braced ? end - 1 : end] > throws[braced ? body + 1 : body]) return;
    return params;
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
    if (w[i] === 'map') {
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
    const key = JSON.stringify([count, loop, !!awaited, !!promise, !!limit, context.collection?.id, ...params.values()]);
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
    limit ||= context.limits?.has(i);
    if (processTimer) {
      // Sibling callbacks are scheduled together; nested callbacks start
      // after their enclosing timer, using that timer's branch as parent.
      if (!this.timerGroups.has(branch)) this.timerGroups.set(branch, { parent: branch });
      branch = { group: this.timerGroups.get(branch) };
      if (Number.isFinite(count)) count = count === 0 ? 0 : 1;
    }
    // A callback that directly resolves the executor is a bounded timer.
    const callback = this.parts(open)[0];
    let [a, b] = callback ?? [];
    if (w[a] === 'async') a++;
    if (w[a] === '(' && w[pairs[a] + 1] === '=>') a = pairs[a] + 2;
    else if (w[a + 1] === '=>') a += 2;
    if (w[a] === '{' && pairs[a] === b - 1) {
      a++; b--;
      if (w[b - 1] === ';') b--;
    }
    // A process timer whose callback ends the process is a watchdog deadline.
    // Only this timer is a limit; pauses elsewhere, including its callback,
    // keep their own facts and remain subject to the ordinary pause rules.
    const exit = pairs[b - 1];
    limit ||= processTimer && w[b - 1] === ')' && exit >= a + 3 &&
      w[exit - 3] === 'process' && w[exit - 2] === '.' && w[exit - 1] === 'exit' &&
      (exit - 3 === a || w[exit - 4] === ';');
    const resolves = context.promise?.resolve && w[a] === context.promise.resolve &&
      (a + 1 === b || (w[a + 1] === '(' && pairs[a + 1] === b - 1));
    const unawaited = !loop && !context.promise && !this.isAwaited(i, context) &&
      !js.atomic.includes(name) && !processTimer &&
      (i === 0 || [';', '{', '}'].includes(w[i - 1])) &&
      (pairs[open] + 1 === w.length || [';', '}'].includes(w[pairs[open] + 1]));
    const item = { type, count, loop, limit, branch, unawaited, promise: !!context.promise && !resolves, ms: Math.max(0, duration), text: this.text(i, pairs[open] + 1) };
    this.items.push(item);
    if (type === 'pause') context.collection?.pauses.push(item);
    if (type === 'interval') this.intervals.push({ item, index: this.items.length - 1, callback });
    // Awaits inside a timer callback are not the script's own awaits.
    if (processTimer) return { end: pairs[open], branch, count, inTimer: true };
    if (type === 'interval' || name === js.timer) return { end: pairs[open], inTimer: true };
  }

  // A heartbeat reports progress while the script waits for real work. It is
  // not part of an awaited promise, its callback only reports (see quiet), and
  // after it starts the script awaits a call that is real work and nothing that
  // is not a call. Any other interval keeps the plain interval policy.
  heartbeats() {
    try {
      for (const { item, index, callback } of this.intervals) {
        item.heartbeat = !item.promise && index < this.workSeen && index >= this.bareSeen && this.quiet(callback);
      }
    } catch {
      // An interval the reader cannot judge is not a heartbeat.
    }
  }

  // The walk meets awaits in running order, so the count of items seen so far
  // tells which intervals had already started. Awaits inside a timer callback
  // belong to that callback, not to the script.
  awaiting(i, context) {
    if (context.inTimer || !this.timers || (!this.intervals.length && !context.collection)) return;
    const call = this.awaitedCall(i);
    if (context.collection && call && this.timers[call[0]] === this.timers[call[1]]) {
      context.collection.work = true;
    }
    if (!this.intervals.length) return;
    // Awaiting anything but a call (await p, await obj.done) may await what an
    // interval settles, so no interval started before it is a heartbeat.
    if (!call) this.bareSeen = this.items.length;
    // Real work is an awaited call with no pause or timer anywhere inside it,
    // made once rather than in a loop.
    else if (!context.loop && this.timers[call[0]] === this.timers[call[1]]) this.workSeen = this.items.length;
  }

  // The tokens [first, end) of the call an await waits for. Nothing when the
  // operand is not a call: a name, a member, or a promise built in place.
  awaitedCall(i) {
    const { words: w, pairs } = this;
    let k = i + 1;
    while (w[k] === '(') k++;
    if (w[k] === 'new' || !identifier.test(w[k] ?? '')) return;
    const from = k;
    while ((w[k + 1] === '.' || w[k + 1] === '?.') && identifier.test(w[k + 2] ?? '')) k += 2;
    const open = k + 1;
    if (!(pairs[open] > open) || (w[open] !== '(' && w[open] !== tick)) return;
    return [from, pairs[open] + 1];
  }

  // True when the interval callback only reports progress: every call in it is
  // on the allow list, and it assigns no name declared outside it. A callback
  // the reader cannot see into is not quiet.
  quiet(callback) {
    if (!callback) return false;
    const { words: w, pairs } = this;
    let [a, b] = callback;
    if (w[a] === 'async') a++;
    const inline = w[a] === 'function' || w[a + 1] === '=>' || (w[a] === '(' && w[pairs[a] + 1] === '=>');
    if (inline) return this.reports(callback[0], b);
    const fn = b === a + 1 ? this.functions.get(w[a]) : undefined;
    return !!fn && (fn.quiet ??= this.reports(fn.start, fn.end));
  }

  // The scan is bounded: running out of steps means not quiet.
  reports(start, end) {
    const { words: w, pairs } = this;
    const declared = new Set();
    for (let k = start; k < end; k++) {
      if (--this.heartbeatSteps < 0) return false;
      const word = w[k];
      if (js.declarations.includes(word)) {
        declared.add(w[k + 1]);
      } else if (word === '(' || (word === tick && pairs[k] > k)) {
        if (this.calls(k) && !this.listed(k)) return false;
      } else if (['++', '--', '+=', '-='].includes(word) ||
          (word === '=' && w[k - 1] !== '=' && w[k - 1] !== '!' && w[k + 1] !== '=')) {
        if (!declared.has(this.target(k))) return false;
      }
    }
    return true;
  }

  // A name that is not a keyword with a group or a condition after it.
  isName(word) {
    return identifier.test(word ?? '') && !js.regexBefore.includes(word) && !js.controls.includes(word);
  }

  // The bracket or template at k is a call when a name or a value comes before it.
  calls(k) {
    const prev = this.words[k - 1];
    return prev === ')' || prev === ']' || prev === '}' || prev === '?.' || this.isName(prev);
  }

  // First token of the dotted name that ends at end, such as a.b.c.
  chainStart(end) {
    const { words: w } = this;
    let j = end;
    while ((w[j - 1] === '.' || w[j - 1] === '?.') && identifier.test(w[j - 2] ?? '')) j -= 2;
    return j;
  }

  // A call is listed by its dotted path, or by its last name for a bare entry
  // such as log or toFixed. A call on a value, such as f()(), is never listed.
  listed(k) {
    const { words: w } = this;
    if (!this.isName(w[k - 1])) return false;
    const path = w.slice(this.chainStart(k - 1), k).join('').replaceAll('?.', '.');
    return heartbeatCalls.has(path) || heartbeatCalls.has(w[k - 1]);
  }

  // The name the operator at k writes to: the root of the target before it, or
  // the name after a prefix ++ or --. Nothing when the target is not a plain name.
  target(k) {
    const { words: w } = this;
    if (!this.isName(w[k - 1])) return (w[k] === '++' || w[k] === '--') && this.isName(w[k + 1]) ? w[k + 1] : undefined;
    const j = this.chainStart(k - 1);
    return w[j - 1] === '.' || w[j - 1] === '?.' ? undefined : w[j];
  }

  // Keep literal siblings of unknown fields. Assign undefined so a later
  // dynamic value also overrides an earlier literal with the same key.
  doorLiteral(a, b, depth = 0) {
    const { words: w, pairs } = this;
    const token = w[a];
    if (depth > config.maxDepth || a >= b) return;
    if (a + 1 === b) {
      if (/^['"]/.test(token)) return this.value([a, b], this.constants);
      if (token === 'true' || token === 'false') return token === 'true';
      if (token === 'null') return null;
      if (Number.isFinite(Number(token))) return Number(token);
      return;
    }
    if (pairs[a] !== b - 1) return;
    if (token === tick && b === a + 2) return this.value([a, b], this.constants);
    const array = token === '[';
    if (!array && token !== '{') return;
    const result = array ? [] : Object.create(null);
    for (const [start, end] of this.parts(a)) {
      let key = w[start];
      if (!array) {
        if (w[start + 1] !== ':') return;
        if (/^['"]/.test(key)) key = this.value([start, start + 1], this.constants);
        else if (!identifier.test(key)) return;
      }
      const value = this.doorLiteral(array ? start : start + 2, end, depth + 1);
      if (array && value === undefined) return;
      if (array) result.push(value);
      else result[key] = value;
    }
    return result;
  }

  // `via` reads tools['Bash'](...): the tool name and the index of its paren.
  snippet(i, context, via) {
    const { words: w, pairs } = this;
    const tool = !!via || w[i] === js.tools;
    const name = via ? via.name : w[i + 2];
    const door = tool && Object.hasOwn(config.doors, name);
    if (tool && ((!via && w[i + 1] !== '.') || (!door && !config.shellTools.includes(name)))) return;
    const open = via ? via.open : tool ? i + 3 : i + 1;
    const end = pairs[open];
    if (!end || (!tool && w[open] !== '(' && w[open] !== tick)) return;
    if (!this.isAwaited(i, context)) return;
    if (door) {
      if (w[open] !== '(' || w[open + 1] !== '{') return;
      const first = this.parts(open)[0];
      if (!first) return;
      const input = this.doorLiteral(...first);
      if (!input) return;
      const event = new HookEvent({ tool_name: name, tool_input: input });
      if (event.kind === 'poll' || event.kind === 'other') return;
      this.shellRead = true;
      for (const item of new Belt().read(event)) {
        item.count = (item.count ?? 1) * context.count;
        item.loop ||= context.loop;
        item.branch ??= context.branch;
        this.items.push(item);
      }
      return;
    }
    let arg, background = false, deadline = Infinity;
    if (tool) {
      for (const [a, b] of this.parts(open + 1)) {
        const key = w[a].replace(/['"]/g, '');
        if (key === js.background && w[a + 2] === 'true') background = true;
        if (key === js.command) arg = [w[a + 1] === ':' ? a + 2 : a, b];
      }
    } else if (w[open] === tick) {
      arg = [open, end + 1];
    } else {
      // $(command, ms) takes its limit as the second argument, like .timeout(ms).
      const parts = this.parts(open);
      arg = parts[0];
      const ms = this.number(parts[1], context.values);
      if (ms >= 0) deadline = ms;
    }
    if (!arg) return;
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
      // The shell sees one run without the script's timeout.
      const ms = Math.round(new LongPause().total(items.map(item => ({
        ...item, count: item.count / place.count
      }))));
      const step = { ms, count: place.count };
      if (deadline < config.waitMs) reader.cap(0, deadline, place);
      const [start, last] = input;
      const template = w[start] === tick && last > start + 2;
      const from = this.offsets[start] + 1;
      const written = template && this.source.slice(from, Math.min(from + config.previewChars, this.offsets[last - 1]));
      for (const item of items) {
        if (Number.isFinite(ms) && ms > 0 && item.type === 'pause' && !item.background && !item.limit) item.step = step;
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
      while (scopes.length && scopes.at(-1).end <= i) context = this.leave(scopes.pop());
      const member = this.members.get(i);
      if (member) {
        // A helper may run several times. Each invocation has its own joins.
        if (!groups.has(member.join)) groups.set(member.join, { parent: context.branch });
        const branch = { group: groups.get(member.join) };
        scopes.push({ end: member.end, parent: context });
        context = { ...context, branch, awaited: context.awaited || member.awaited };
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
      else if (this.toolCalls.has(i)) this.snippet(i, context, { name: this.toolCalls.get(i), open: i + 1 });
      else if (word === '$' || word === js.tools) this.snippet(i, context);
      else if (word === 'await') this.awaiting(i, context);
      else if (word === '(') scope = this.pause(i, context);
      if (scope?.skip) {
        i = scope.end;
      } else if (scope?.end > i) {
        // A nested loop can keep waiting after the outer clock expires.
        if (scope.loop && context.deadline) context.deadline.nested = true;
        scopes.push({ end: scope.end, parent: context, collection: scope.collection, poll: scope.poll, deadline: scope.deadline });
        context = { ...context, ...scope };
      }
    }
    while (scopes.length) this.leave(scopes.pop());
  }
}
