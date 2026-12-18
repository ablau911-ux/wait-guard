import { config } from '../HookEvent.mjs';
import { Net } from '../Net.mjs';
import { NumberReader } from './NumberReader.mjs';

const { shell, waitMs } = config;
const net = new Net();
const threadSleep = new RegExp(shell.threadSleep, 'i');
const inlinePause = new RegExp(shell.inlinePause, 'gi');

function executable(path) {
  const start = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1;
  return path.slice(start).toLowerCase().replace(/\.exe$/, '');
}

function rangeLength(first, last, step) {
  const stride = (Math.abs(Number(step)) || 1) * (first <= last ? 1 : -1);
  return Math.max(0, Math.floor((last - first) / stride) + 1);
}

function loopCount(header) {
  const range = /(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?/.exec(header);
  if (range) return rangeLength(+range[1], +range[2], range[3]);
  const seq = /\bseq\s+(\d+)(?:\s+(\d+))?(?:\s+(\d+))?/.exec(header);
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
function afterGroup(source, start) {
  let level = 1;
  let quote = '';
  for (let i = start + 1; i < source.length; i++) {
    const ch = source[i];
    if (ch === '\\' && quote !== "'") i++;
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
  return source.length;
}

// Split at unquoted control operators. Keep substitutions separate from data
// words so an argument to echo can still run a foreground command.
function* commands(source) {
  source = source.replace(/\\\r?\n/g, '').replace(/\r\n?/g, '\n');
  const heredoc = /<<-?[ \t]*\\?(['"]?)([\w.-]+)\1/y;
  const hereString = /@(['"])[ \t]*\n/y;
  const variable = /\$?\{[-\w.,:$@[\]]+\}/y;
  const redirect = /(?:\d*>>?|\d*<)(?:&\d+|[ \t]*(?:"[^"\n]*"|'[^'\n]*'|[^\s;&|()]+))/y;
  const pending = [];
  const line = [];
  let words = [], subs = [], docs = [];
  let quote = '', word = '', quoted = false;
  function finish() {
    if (word || quoted) words.push(word);
    word = '';
    quoted = false;
  }

  for (let i = 0; i <= source.length;) {
    const ch = source[i], next = source[i + 1];
    if (i === source.length) {
      finish();
      if (words.length || subs.length || docs.length) line.push({ words, subs, docs, end: '' });
      yield* line;
      return;
    }
    if (ch === '\\' && quote !== "'" && next && /["'\\\x60$;&|\s]/.test(next)) {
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
      const end = afterGroup(source, i + 1);
      if (source[i + 2] !== '(') subs.push(source.slice(i + 2, end - 1));
      word += source.slice(i, end);
      i = end;
      continue;
    }
    if (quote !== "'" && ch === '\x60') {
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
      i = end < 0 ? source.length : end;
      continue;
    }
    if (ch === '<' && next === '#') {
      const end = source.indexOf('#>', i + 2);
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (ch === '@') {
      hereString.lastIndex = i;
      const match = hereString.exec(source);
      if (match) {
        const doc = { delimiter: match[1] + '@' };
        i = readBody(source, hereString.lastIndex, doc);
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
        const doc = { delimiter: match[2] };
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
    if (ch === '(' && (shell.loop.includes(words[0]?.toLowerCase()) || shell.pauses.includes(words[0]?.toLowerCase()) ||
        shell.loop.includes(word.toLowerCase()) || threadSleep.test(word))) {
      finish();
      const end = afterGroup(source, i);
      words.push(source.slice(i, end));
      i = end;
      continue;
    }
    if (ch === '>' || ch === '<' || (!word && /\d/.test(ch) && next === '>')) {
      redirect.lastIndex = i;
      if (redirect.test(source)) {
        finish();
        i = redirect.lastIndex;
        continue;
      }
    }
    if (';&|\n{}()'.includes(ch)) {
      finish();
      const end = (ch === '&' || ch === '|') && next === ch ? ch + ch : ch;
      i += end.length;
      if (words.length || subs.length || docs.length || '{}()&'.includes(end)) {
        const part = { words, subs, docs, end };
        if (pending.length) line.push(part);
        else yield part;
        words = [];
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
      else word += ch;
      i++;
    }
  }
}

export class ShellReader {
  constructor() {
    this.constants = new Map();
    this.items = [];
  }

  read(source, context = {}) {
    this.scan(source, { count: 1, loop: false, ...context }, 0);
    if (!this.items.length) this.items.push({ type: 'mention', shell: true, text: source, ...context });
    return this.items;
  }

  scan(source, context, depth) {
    if (!source || depth > config.maxDepth) return;
    const stack = [];
    let current = context;
    let previous = '';
    let trailingWhile = false;
    let closed;
    let chainStart;
    for (const part of commands(source)) {
      let { words, subs, docs, end } = part;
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
      const job = head === 'start-job';
      const pipeline = shell.pipelineLoop.includes(head) && end === '{';
      const loop = pipeline || shell.loop.includes(head) || (head === 'do' && end === '{');
      const group = end === '(' || end === '{';
      const cmdDo = head === 'for' ? words.indexOf('do') : -1;
      if (loop || group) {
        const header = pipeline ? previous : words.join(' ');
        const next = { ...current };
        if (loop) {
          next.count = head === 'for' || pipeline || head === 'foreach' ? current.count * loopCount(header) : NaN;
          next.loop = true;
        }
        if (job) next.background = true;
        stack.push({ parent: current, start, loop, header, doWhile: head === 'do', empty: true });
        current = next;
        if (loop) {
          if (cmdDo >= 0) words = words.slice(cmdDo + 1);
          else if (head === 'while' || head === 'until') words = words.slice(1);
          else words = [];
        } else if (job) words = [];
      } else if (shell.prefix.includes(head)) {
        words = words.slice(1);
      } else if (head === 'done') words = [];

      const frame = stack.at(-1);
      if (frame && !loop && words.length && !shell.tests.includes(words[0].toLowerCase())) frame.empty = false;
      const active = end === '&' ? { ...current, background: true } : current;
      for (const sub of subs) this.scan(sub, active, depth + 1);
      if (words.length) this.command(words, docs, active, depth);
      // A trailing ampersand backgrounds the entire pipeline or AND/OR list.
      const from = chainStart ?? closed ?? start;
      if (end === '&') {
        for (let i = from; i < this.items.length; i++) this.items[i].background = true;
      }
      chainStart = end === '|' || end === '&&' || end === '||' ? from : undefined;
      closed = undefined;
      if (frame && (end === ')' || end === '}' || head === 'done' || cmdDo >= 0)) {
        if (frame.loop && frame.empty && frame.start === this.items.length) {
          this.items.push({ type: 'busy', text: frame.header, shell: true, ...current });
        }
        closed = frame.start;
        if (end === '&') {
          for (let i = frame.start; i < this.items.length; i++) this.items[i].background = true;
        }
        trailingWhile = frame.doWhile;
        current = stack.pop().parent;
        if (stack.length) stack.at(-1).empty = false;
      }
      previous = end === '|' ? words.join(' ') : '';
    }
  }

  duration(value, unit = 's') {
    if (!value) return NaN;
    const variable = /^\$\{?(\w+)\}?$/.exec(value);
    if (variable) value = this.constants.get(variable[1]) ?? '';
    if (value.startsWith('(') && value.endsWith(')')) value = '$((' + value.slice(1, -1) + '))';
    if (value.startsWith('$((') && value.endsWith('))')) {
      const constants = new Map();
      for (const [name, number] of this.constants) constants.set(name, Number(number));
      return NumberReader.parse(value.slice(3, -2).replaceAll('$', ''), constants) * shell.units[unit];
    }
    const number = /^(\d+(?:\.\d+)?|\.\d+)([smhd]?)$/i.exec(value);
    return number ? Number(number[1]) * shell.units[number[2].toLowerCase() || unit] : NaN;
  }

  command(words, docs, context, depth) {
    let i = 0;
    let deadline = Infinity;
    let name;
    while (i < words.length) {
      const raw = words[i++];
      const assignment = /^\$?(\w+)=(.*)$/s.exec(raw);
      if (assignment) {
        this.constants.set(assignment[1], assignment[2]);
        continue;
      }
      if (raw.startsWith('$') && words[i] === '=') {
        this.constants.set(raw.slice(1), words[i + 1] ?? '');
        return;
      }
      name = executable(raw);
      if (shell.wrappers.includes(name)) {
        if (name === 'rtk' && shell.rtkSubcommands.includes(words[i])) i++;
        while (words[i]?.startsWith('-')) {
          const flag = words[i++].toLowerCase();
          if (flag === '--') break;
          if (shell.wrapperArgs.includes(flag) && !(name === 'sudo' && flag === '-n')) i++;
        }
        if (name === 'ssh') {
          i++;
          return this.scan(words.slice(i).join(' '), context, depth + 1);
        }
        continue;
      }
      if (name === 'timeout' && words[i + 1] && words[i + 1].toLowerCase() !== '/nobreak') {
        const value = this.duration(words[i]);
        if (value >= 0) {
          deadline = Math.min(deadline, value);
          i++;
          continue;
        }
      }
      break;
    }
    if (!name || i > words.length) return;
    if (!docs.length && words.length === 1 && !net.catch(name).length) return;
    const args = words.slice(i);
    const first = args[0]?.toLowerCase();
    const text = words.join(' ');
    const fact = { ...context, text, shell: true };
    const before = this.items.length;
    if (shell.evaluate.includes(name)) {
      this.scan(args.join(' '), context, depth + 1);
    } else if (shell.posix.includes(name) || shell.powershell.includes(name) || name === 'cmd') {
      const commandFlag = name === 'cmd' ? /^\/\/?c$/i :
        shell.powershell.includes(name) ? /^-(?:c|command)$/i : /^-[a-z]*c[a-z]*$/i;
      const flag = args.findIndex(arg => commandFlag.test(arg) || arg === '<<<');
      let script = docs.at(-1)?.body;
      if (flag >= 0) script = args.slice(flag + 1).join(' ');
      else if (!script && shell.powershell.includes(name)) {
        const start = args.findIndex(arg => !arg.startsWith('-'));
        if (start >= 0) script = args.slice(start).join(' ');
      }
      this.scan(script, context, depth + 1);
    } else if (Object.hasOwn(shell.interpreters, name)) {
      const flag = args.indexOf(shell.interpreters[name]);
      if (flag >= 0) this.inline(args[flag + 1], fact);
    } else if (threadSleep.test(name)) {
      this.items.push({ ...fact, type: 'pause', ms: this.duration(first?.slice(1, -1), 'ms') });
    } else if (shell.pauses.includes(name)) {
      const flag = args.findIndex(arg => shell.secondFlags.includes(arg.toLowerCase()) || shell.msFlags.includes(arg.toLowerCase()));
      const unit = shell.msFlags.includes(first) ? 'ms' : name === 'usleep' ? 'us' : 's';
      let ms = this.duration(args[flag + 1], unit);
      if (name === 'sleep' && flag < 0) {
        for (const arg of args.slice(1)) ms += this.duration(arg);
      }
      this.items.push({ ...fact, type: 'pause', ms });
    } else if (shell.probe.includes(name)) {
      const lower = args.map(arg => arg.toLowerCase());
      const index = lower.findIndex(arg => shell.countFlags.includes(arg));
      const ms = index >= 0 ? this.duration(lower[index + 1]) : 0;
      this.items.push({ ...fact, name, args: lower, type: 'pause', ms });
    } else if (net.catch(text).length) {
      const mention = shell.data.includes(name) || !net.catch(name).length &&
        !args.some(arg => shell.followArgs.includes(arg.toLowerCase()));
      this.items.push({ ...fact, name, args: args.map(arg => arg.toLowerCase()), type: mention ? 'mention' : 'command' });
    }
    if (deadline < waitMs) this.cap(before, deadline, context);
  }

  // A deadline covers the entire guarded command, including nested shells.
  cap(start, deadline, context) {
    for (let i = start; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.background || item.type === 'mention') continue;
      const elapsed = item.ms * item.count / context.count;
      const duration = Number.isFinite(elapsed) ? elapsed : deadline;
      item.capped = true;
      item.type = 'pause';
      item.count = context.count;
      item.loop = context.loop;
      item.ms = Math.min(deadline, duration);
      deadline -= item.ms;
    }
  }

  inline(code, fact) {
    if (!code) return;
    const masked = code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\n]*/g, ' ');
    for (const match of masked.matchAll(inlinePause)) {
      const ms = match[3] ? Number(match[3].replaceAll('_', '')) :
        this.duration(match[2], match[1].toLowerCase() === 'usleep' ? 'us' : 's');
      this.items.push({ ...fact, type: 'pause', ms });
    }
  }
}
