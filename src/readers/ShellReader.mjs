import { config } from '../HookEvent.mjs';
import { EndlessFollow } from '../stations/EndlessFollow.mjs';
import { Net } from '../Net.mjs';
import { NumberReader } from './NumberReader.mjs';

const { shell, waitMs } = config;
const net = new Net();
const watchPattern = new RegExp(shell.watchPattern);

// Piped text and executable arguments can contain a whole command line.
function hasPause(text) {
  for (const [word] of text.matchAll(/[^\s;&|()'"\x60]+/g)) {
    if (shell.pauses.includes(executable(word))) return true;
  }
  return false;
}
const threadSleep = new RegExp(shell.threadSleep, 'i');
const shortestSign = Math.min(...config.signs.map(word => word.length));
const longestHead = Math.max(...shell.loop.map(name => name.length), ...shell.pauses.map(name => name.length));
const sequence = new RegExp(shell.sequence);
const flags = Object.fromEntries(Object.entries(shell.commandFlags).map(([kind, pattern]) =>
  [kind, new RegExp(pattern, 'i')]));

function executable(path) {
  const start = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1;
  return path.slice(start).toLowerCase().replace(/\.exe$/, '');
}

function rangeLength(first, last, step) {
  const stride = (Math.abs(Number(step)) || 1) * (first <= last ? 1 : -1);
  return Math.max(0, Math.floor((last - first) / stride) + 1);
}

function loopCount(header) {
  const range = /(?<!\d)(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?/.exec(header);
  if (range) return rangeLength(+range[1], +range[2], range[3]);
  const seq = sequence.exec(header);
  if (seq) return seq[3] ? rangeLength(+seq[1], +seq[3], seq[2]) :
    seq[2] ? rangeLength(+seq[1], +seq[2]) : +seq[1];
  const cmd = /\((\d+),(\d+),(\d+)\)/.exec(header);
  if (cmd) return rangeLength(+cmd[1], +cmd[3], cmd[2]);
  const counter = /=\s*(\d+)\s*;\s*\$?\w+\s*(<|<=|-lt|-le)\s*(\d+)\s*;\s*\$?\w+\s*\+\+/.exec(header);
  if (counter) return Math.max(0, +counter[3] - counter[1] + Number(/=|le/.test(counter[2])));
  const list = /^for\s+\w+\s+in\s+(.+)$/i.exec(header);
  if (!list || /[$*?]/.test(list[1])) return NaN;
  return list[1].replace(/[{}]/g, '').split(/[\s,]+/).length;
}

// Return the position after a balanced substitution or header. Quotes in it
// belong to the nested command, independently of quotes surrounding it.
function afterGroup(source, start, powershell = false) {
  let level = 1;
  let quote = '';
  for (let i = start + 1; i < source.length; i++) {
    const ch = source[i];
    if (ch === (powershell ? '\x60' : '\\') && quote !== "'") i++;
    else if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') level++;
    else if (ch === ')' && --level === 0) return i + 1;
  }
  return source.length;
}

function readBody(source, start, doc) {
  let from = start;
  while (from < source.length) {
    let end = source.indexOf('\n', from);
    if (end < 0) end = source.length;
    if (source.slice(from, end).trim() === doc.delimiter) {
      doc.body = source.slice(start, from);
      return end + 1;
    }
    from = end + 1;
  }
  doc.body = source.slice(start);
  return source.length;
}

// Open here-documents expand command substitutions even between quote marks.
function* substitutions(body) {
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\') i++;
    else if (body[i] === '$' && body[i + 1] === '(' && body[i + 2] !== '(') {
      const end = afterGroup(body, i + 1);
      yield body.slice(i + 2, end - 1);
      i = end - 1;
    } else if (body[i] === '\x60') {
      const end = body.indexOf('\x60', i + 1);
      if (end < 0) return;
      yield body.slice(i + 1, end);
      i = end;
    }
  }
}

// Split at unquoted control operators. Keep substitutions separate from data
// words so an argument to echo can still run a foreground command.
function* commands(source, powershell, onComment) {
  source = source.replace(powershell ? /\x60\r?\n/g : /\\\r?\n/g, '').replace(/\r\n?/g, '\n');
  const heredoc = /<<-?[ \t]*\\?(['"]?)([\w.-]+)\1/y;
  const hereString = /@(['"])[ \t]*\n/y;
  const variable = /\$?\{[#\-\w.,:$@[\]]+\}/y;
  const redirect = /(?:&>>?|\d*>>?|\d*<)(?:&\d+|[ \t]*(?:"[^"\n]*"|'[^'\n]*'|[^\s;&|()]+))/y;
  const pending = [];
  const line = [];
  let words = [], quotes = [], subs = [], docs = [];
  let quote = '', word = '', quoted = false, drive = false;
  function finish() {
    if (quoted) quotes[words.length] = true;
    if (word || quoted) words.push(word);
    word = '';
    quoted = drive = false;
  }

  for (let i = 0; i <= source.length;) {
    const ch = source[i], next = source[i + 1];
    if (i === source.length) {
      finish();
      if (words.length || subs.length || docs.length) line.push({ words, quotes, subs, docs, end: '' });
      yield* line;
      return;
    }
    if (quote !== "'" && next && (powershell ? ch === '\x60' :
        ch === '\\' && (/["'\\\x60$;&|\s]/.test(next) || !quote && !drive && /[a-z]/i.test(next)))) {
      word += next;
      i += 2;
      continue;
    }
    if (ch === quote) {
      quote = '';
      i++;
      continue;
    }
    if (quote !== "'" && ch === '$' && next === '(') {
      const end = afterGroup(source, i + 1, powershell);
      if (source[i + 2] !== '(') subs.push(source.slice(i + 2, end - 1));
      word += source.slice(i, end);
      i = end;
      continue;
    }
    if (!powershell && quote !== "'" && ch === '\x60') {
      let end = i + 1;
      while (end < source.length && source[end] !== '\x60') {
        if (source[end] === '\\') end++;
        end++;
      }
      if (end > i + 1) subs.push(source.slice(i + 1, end));
      word += '$()';
      i = Math.min(source.length, end + 1);
      continue;
    }
    if (quote) {
      word += ch;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      quoted = true;
      i++;
      continue;
    }
    if (ch === '#' && !word && !quoted) {
      const end = source.indexOf('\n', i);
      onComment(source.slice(i, end < 0 ? source.length : end));
      i = end < 0 ? source.length : end;
      continue;
    }
    if (ch === '<' && next === '#') {
      const end = source.indexOf('#>', i + 2);
      onComment(source.slice(i, end < 0 ? source.length : end));
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (ch === '@') {
      hereString.lastIndex = i;
      const match = hereString.exec(source);
      if (match) {
        const doc = { delimiter: match[1] + '@' };
        i = readBody(source, hereString.lastIndex, doc);
        quoted = true;
        word += doc.body ?? '';
        if (source[i - 1] === '\n') i--;
        continue;
      }
    }
    if (ch === '<' && next === '<') {
      finish();
      if (source[i + 2] === '<') {
        words.push('<<<');
        i += 3;
        continue;
      }
      heredoc.lastIndex = i;
      const match = heredoc.exec(source);
      if (match) {
        const doc = { delimiter: match[2], open: !match[1] && !match[0].includes('\\') };
        docs.push(doc);
        pending.push(doc);
        i = heredoc.lastIndex;
        continue;
      }
    }
    if ((ch === '$' && next === '{') || ch === '{') {
      variable.lastIndex = i;
      const match = variable.exec(source);
      if (match) {
        word += match[0];
        i = variable.lastIndex;
        continue;
      }
    }
    if (ch === '(' && ((words[0]?.length <= longestHead &&
        (shell.loop.includes(words[0].toLowerCase()) || shell.pauses.includes(words[0].toLowerCase()))) ||
        shell.loop.includes(word.toLowerCase()) || threadSleep.test(word))) {
      finish();
      const end = afterGroup(source, i, powershell);
      words.push(source.slice(i, end));
      i = end;
      continue;
    }
    if (ch === '>' || ch === '<' || (ch === '&' && next === '>') || (!word && /\d/.test(ch) && next === '>')) {
      redirect.lastIndex = i;
      if (redirect.test(source)) {
        finish();
        i = redirect.lastIndex;
        continue;
      }
    }
    if (';&|\n{}()'.includes(ch)) {
      finish();
      const pipeBoth = ch === '|' && next === '&';
      const end = (ch === '&' || ch === '|') && next === ch ? ch + ch : ch;
      i += pipeBoth ? 2 : end.length;
      if (words.length || subs.length || docs.length || '{}()&'.includes(end)) {
        const part = { words, quotes, subs, docs, end };
        if (pending.length) line.push(part);
        else yield part;
        words = [];
        quotes = [];
        subs = [];
        docs = [];
      }
      if (end === '\n' && pending.length) {
        for (const doc of pending) i = readBody(source, i, doc);
        yield* line;
        pending.length = line.length = 0;
      }
    } else {
      if (/\s/.test(ch)) finish();
      else {
        if (ch === ':' && word.length === 1) drive = true;
        word += ch;
      }
      i++;
    }
  }
}

export class ShellReader {
  constructor() {
    this.constants = new Map();
    this.numbers = new Map();
    this.items = [];
    this.backgrounds = new Map();
    this.remaining = config.maxExpansionChars;
  }

  read(source, context = {}) {
    try {
      this.scan(source, { count: 1, loop: false, ...context }, 0);
    } catch {
      this.unread(source, context);
    }
    // Merge overlapping background ranges once, even for nested groups.
    if (this.backgrounds.size) {
      let until = 0;
      for (let i = 0; i < this.items.length; i++) {
        until = Math.max(until, this.backgrounds.get(i) ?? 0);
        if (i < until) this.items[i].background = true;
      }
    }
    if (!this.items.length && this.data) {
      this.items.push({ type: 'mention', shell: true, text: source, ...context });
    }
    return this.items;
  }

  unread(source, context) {
    if (!net.catch(source, true).length) return;
    this.items.push({ ...context, text: source.slice(0, config.previewChars), shell: true, type: 'unknown' });
  }

  scan(source, context, depth) {
    if (!source) return;
    if (depth > config.maxDepth || source.length > this.remaining) return this.unread(source, context);
    if (depth) this.remaining -= source.length;
    const stack = [];
    let current = context;
    let previous = '';
    let trailingWhile = false;
    let closed;
    let chainStart;
    let pipe;
    const onComment = text => { this.data ||= net.catch(text).length > 0; };
    for (const part of commands(source, context.powershell, onComment)) {
      let { words, subs, docs, end } = part;
      const originalLength = words.length;
      let head = words[0]?.toLowerCase();
      const start = this.items.length;
      if (trailingWhile && (head === 'until' || head === 'while')) {
        trailingWhile = false;
        continue;
      }
      trailingWhile = false;
      // A POSIX body can start with a second loop on the same line.
      if (head === 'do' && end !== '{') {
        words = words.slice(1);
        head = words[0]?.toLowerCase();
      }
      const job = head === shell.job;
      const pipeline = shell.pipelineLoop.includes(head) && end === '{';
      const loop = pipeline || shell.loop.includes(head) || (head === 'do' && end === '{');
      const group = end === '(' || end === '{';
      const cmdDo = head === 'for' ? words.indexOf('do') : -1;
      if (loop || group) {
        const header = pipeline ? previous : words.join(' ');
        const next = loop || job ? { ...current } : current;
        if (loop) {
          next.count = head === 'for' || pipeline || head === 'foreach' ? current.count * loopCount(header) : NaN;
          next.loop = true;
        }
        if (job) next.background = true;
        const spin = loop && !pipeline && head !== 'foreach' &&
          (head !== 'for' || /^for\s*\(+\s*;\s*;\s*\)+$/i.test(header));
        const closer = group ? (end === '(' ? ')' : '}') : 'done';
        stack.push({ parent: current, start, spin, closer, header, doWhile: head === 'do', empty: true });
        current = next;
        if (loop) {
          if (cmdDo >= 0) words = words.slice(cmdDo + 1);
          else if (head === 'while' || head === 'until') words = words.slice(1);
          else words = [];
        } else if (job) words = [];
      } else if (head === 'case' || head === 'esac') {
        words = [];
      } else if (shell.prefix.includes(head)) {
        words = words.slice(1);
      } else if (head === 'done') words = [];

      const frame = stack.at(-1);
      if (frame && !loop && words.length && !shell.tests.includes(words[0].toLowerCase())) frame.empty = false;
      const active = end === '&' ? { ...current, background: true } : current;
      for (const sub of subs) this.scan(sub, active, depth + 1);
      for (const doc of docs) {
        if (doc.open && doc.body) {
          for (const sub of substitutions(doc.body)) this.scan(sub, active, depth + 1);
        }
      }
      if (words.length) {
        try {
          const quotes = words.length === originalLength ? part.quotes : part.quotes.slice(originalLength - words.length);
          this.command(words, quotes, docs, active, depth, pipe);
        } catch {
          this.unread(words.join(' '), active);
        }
      }
      // A trailing ampersand backgrounds the entire pipeline or AND/OR list.
      const from = chainStart ?? closed ?? start;
      if (end === '&') this.backgrounds.set(from, this.items.length);
      chainStart = end === '|' || end === '&&' || end === '||' ? from : undefined;
      closed = undefined;
      if (frame && (end === frame.closer || (frame.closer === 'done' && head === 'done') || cmdDo >= 0)) {
        if (frame.spin && frame.empty && frame.start === this.items.length) {
          this.items.push({ type: 'busy', text: frame.header, shell: true, ...current });
        }
        closed = frame.start;
        if (end === '&') this.backgrounds.set(frame.start, this.items.length);
        trailingWhile = frame.doWhile;
        current = stack.pop().parent;
        if (stack.length) stack.at(-1).empty = false;
      }
      pipe = end === '|' ? pipe ?? { start } : undefined;
      previous = end === '|' ? words.join(' ') : '';
    }
  }

  assign(name, value, quoted) {
    this.constants.set(name, value);
    this.numbers.set(name, Number(value));
    if (quoted && !value.includes('$(')) this.data ||= net.catch(value).length > 0;
  }

  duration(value, unit = 's') {
    if (!value) return NaN;
    const variable = /^\$\{?(\w+)\}?$/.exec(value);
    if (variable) {
      value = this.constants.get(variable[1]) ?? '';
      if (value.length > this.remaining) throw new RangeError('variable expansion');
      this.remaining -= value.length;
    }
    if (value.startsWith('(') && value.endsWith(')')) value = '$((' + value.slice(1, -1) + '))';
    if (value.startsWith('$((') && value.endsWith('))')) {
      return NumberReader.parse(value.slice(3, -2).replaceAll('$', ''), this.numbers) * shell.units[unit];
    }
    const number = /^(\d+(?:\.\d+)?|\.\d+)([smhd]?)$/i.exec(value);
    return number ? Number(number[1]) * shell.units[number[2].toLowerCase() || unit] : NaN;
  }

  command(words, quotes, docs, context, depth, pipe) {
    if (words.length === 1 && !docs.length && !pipe &&
        words[0].length < shortestSign && !words[0].includes('=')) return;
    let i = 0;
    let deadline = Infinity;
    let name;
    while (i < words.length) {
      const raw = words[i++];
      const assignment = /^\$?(\w+)=(.*)$/s.exec(raw);
      if (assignment) {
        this.assign(assignment[1], assignment[2], quotes[i - 1]);
        continue;
      }
      if (raw.startsWith('$') && words[i] === '=') {
        this.assign(raw.slice(1), words[i + 1] ?? '', quotes[i + 1]);
        return;
      }
      name = executable(raw);
      if (!Object.hasOwn(shell.wrappers, name)) break;
      const wrapper = shell.wrappers[name];
      if (wrapper.subcommands?.includes(words[i])) i++;
      const start = i;
      while (words[i]?.startsWith('-')) {
        const flag = words[i++];
        if (flag === '--') break;
        if (wrapper.values?.includes(flag)) i++;
        else if (wrapper.switches?.includes(flag) && wrapper.exec) break;
      }
      if (wrapper.remote) {
        return this.scan(words.slice(i + 1).join(' '), { ...context, powershell: false }, depth + 1);
      }
      if (name === shell.deadline) {
        const value = this.duration(words[i]);
        if (!(value >= 0) || !words[i + 1] || words[i + 1].toLowerCase() === shell.noBreak) {
          i = start;
          break;
        }
        deadline = Math.min(deadline, value);
        i++;
      }
      name = undefined;
    }
    if (!name || i > words.length) return;
    const posix = shell.posix.includes(name);
    const powershell = shell.powershell.includes(name);
    const interpreter = /^([a-z]+)\d+(?:\.\d+)*$/.exec(name)?.[1] ?? name;
    const args = words.slice(i);
    const text = words.length === 1 ? words[0] : words.join(' ');
    const fact = { ...context, text, shell: true };
    const before = this.items.length;
    if (shell.evaluate.includes(name)) {
      this.scan(args.join(' '), context, depth + 1);
    } else if (posix || powershell || name === shell.cmd) {
      const commandFlag = posix ? flags.posix : powershell ? flags.powershell : flags.cmd;
      const flag = args.findIndex(arg => commandFlag.test(arg) || arg === '<<<');
      let script = docs.at(-1)?.body;
      if (flag >= 0) script = args.slice(flag + 1).join(' ');
      else if (!script && powershell) {
        const start = args.findIndex(arg => !arg.startsWith('-'));
        if (start >= 0) script = args.slice(start).join(' ');
      }
      if (pipe) {
        // Text can pass through other filters before reaching a shell.
        // Consume the prefix once even if there are several shell stages.
        for (let j = pipe.start; j < before; j++) {
          const item = this.items[j];
          if (item.type === 'mention' && hasPause(item.text)) item.type = 'unknown';
        }
        pipe.start = before;
      }
      if (!script && hasPause(args.join(' '))) this.unread(text, context);
      this.scan(script, { ...context, powershell }, depth + 1);
    } else if (Object.hasOwn(shell.interpreters, interpreter) && args.includes(shell.interpreters[interpreter])) {
      const flag = args.indexOf(shell.interpreters[interpreter]);
      this.inline(args[flag + 1], fact);
      if (quotes[i + flag + 1]) this.data ||= net.catch(args[flag + 1]).length > 0;
    } else if (threadSleep.test(name)) {
      this.items.push({ ...fact, type: 'pause', ms: this.duration(args[0]?.slice(1, -1), 'ms') });
    } else if (shell.pauses.includes(name)) {
      const flag = args.findIndex(arg => shell.secondFlags.includes(arg.toLowerCase()) || shell.msFlags.includes(arg.toLowerCase()));
      const unit = shell.msFlags.includes(args[flag]?.toLowerCase()) ? 'ms' : shell.pauseUnits[name] ?? 's';
      let ms = this.duration(args[flag + 1], unit);
      if (name === shell.multiPause && flag < 0) {
        for (const arg of args.slice(1)) ms += this.duration(arg);
      }
      this.items.push({ ...fact, type: 'pause', ms });
    } else if (shell.probe.includes(name) || net.catch(i === 1 ? text : words.slice(i - 1).join(' ')).length) {
      const lower = args.map(arg => arg.toLowerCase());
      if (EndlessFollow.matches(name, lower)) {
        this.items.push({ ...fact, type: 'follow', name });
      } else if (shell.probe.includes(name)) {
        const index = lower.findIndex(arg => shell.countFlags.includes(arg));
        const ms = index >= 0 ? this.duration(lower[index + 1]) : 0;
        this.items.push({ ...fact, type: 'pause', ms });
      } else if (!shell.followTools.includes(name) && !shell.readContent.includes(name)) {
        const exec = Object.hasOwn(shell.execArgs, name) ? lower.findIndex(arg => shell.execArgs[name].includes(arg)) : -1;
        const bare = lower.filter((_, index) => !quotes[i + index]);
        if (shell.data.includes(name) || (exec < 0 && quotes.length &&
            !net.catch(name).length && !net.catch(bare.join(' ')).length)) {
          this.items.push({ ...fact, type: 'mention' });
        } else if (bare.some(arg => shell.pauses.includes(arg) || watchPattern.test(arg)) ||
            (exec >= 0 && hasPause(args.slice(exec + 1).join(' ')))) {
          this.items.push({ ...fact, type: 'unknown' });
        }
      }
    }
    if (!posix && !powershell && name !== shell.cmd) {
      for (const doc of docs) {
        if (doc.body && net.catch(doc.body).length) this.items.push({ ...fact, type: 'mention', text: doc.body });
      }
    }
    if (deadline < waitMs) this.cap(before, deadline, context);
  }

  // A deadline covers the entire guarded command, including nested shells.
  cap(start, deadline, context) {
    for (let i = start; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.background || item.type === 'mention' || item.type === 'unknown') continue;
      const elapsed = item.ms * item.count / context.count;
      const duration = Number.isFinite(elapsed) ? elapsed : deadline;
      item.type = 'pause';
      item.count = context.count;
      item.loop = context.loop;
      item.ms = Math.min(deadline, duration);
      deadline -= item.ms;
    }
  }

  // A comma belongs to the innermost call. Never search the remainder
  // of the program for a missing argument or closing parenthesis.
  inline(code, fact) {
    if (!code) return;
    const tokens = /"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|#[^\n]*|0[xob][\da-f_]+n?|(?:\d[\d_]*(?:\.[\d_]*)?|\.[\d_]+)(?:e[+-]?[\d_]+)?n?|[a-z_$][\w$.]*|\S/gi;
    const stack = [];
    let pending;
    const emit = (name, value) => {
      const ms = NumberReader.parse(value) * shell.units[shell.inlineCalls[name]];
      this.items.push({ ...fact, text: fact.text.slice(0, config.previewChars), type: 'pause', ms });
    };
    for (const [token] of code.matchAll(tokens)) {
      if (token.startsWith('#')) continue;
      const frame = stack.at(-1);
      if (frame?.argument) {
        emit(frame.name, token);
        frame.argument = false;
      }
      if (token === '(') {
        stack.push(pending ? { name: pending, argument: pending !== shell.inlineTimer } : null);
      } else {
        if (pending && pending !== shell.inlineTimer) emit(pending, token);
        if (token === ')') stack.pop();
        else if (token === ',' && frame?.name === shell.inlineTimer && !frame.timerArgument) {
          frame.argument = true;
          frame.timerArgument = true;
        }
      }
      const name = token.toLowerCase();
      pending = Object.hasOwn(shell.inlineCalls, name) ? name : undefined;
    }
  }
}
