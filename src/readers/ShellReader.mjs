import { resolve, extname } from 'node:path';
import { config } from '../HookEvent.mjs';
import { EndlessFollow } from '../stations/EndlessFollow.mjs';
import { Net } from '../Net.mjs';
import { NumberReader } from './NumberReader.mjs';
import { ScriptFile } from './ScriptFile.mjs';
import { ScriptReader } from './ScriptReader.mjs';

const { shell, waitMs } = config;
const net = new Net();
const watchPattern = new RegExp(shell.watchPattern);
const absolutePath = new RegExp(shell.absolutePath, 'i');
const endless = shell.endless;
const codeText = /"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|\x60(?:\\.|[^\x60\\])*\x60?|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/g;
const endlessCode = new Map(Object.entries(endless.inline).map(([interpreter, rule]) =>
  [interpreter, { pattern: new RegExp(rule.pattern), unless: new RegExp(rule.unless) }]));

// Piped text can contain a shell command or an interpreter call.
function hasPause(text) {
  for (const [word] of text.matchAll(/[^\s;&|()'"\x60]+/g)) {
    const name = executable(word);
    if (shell.pauses.includes(name) || Object.hasOwn(shell.inlineCalls, name)) return true;
  }
  return false;
}

// A file-watching server runs until it is stopped. A help or version call ends at once.
function watchesFiles(name, args) {
  const lower = args.map(arg => arg.toLowerCase());
  const server = shell.waiterRunners.includes(name) ? lower.find(arg => !arg.startsWith('-')) : name;
  return shell.watchServers.includes(server) && !lower.some(arg => shell.watchQueries.includes(arg));
}

// These end only when something outside the command ends them, so under a
// deadline they hold the foreground for as long as the deadline. A reader at
// the end of a pipe closes it, and that ends them too.
function runsForever(name, pipe) {
  return shell.neverEnds.includes(name) && !pipe?.output;
}
const asyncPause = new RegExp(shell.asyncPause, 'i');
const awaitedPause = new RegExp(shell.awaitedPause, 'i');
const dotnetPause = new RegExp(shell.dotnetPause, 'i');
const processWait = new RegExp(shell.processWait, 'i');
const shortestSign = Math.min(...config.signs.map(word => word.length));
const longestHead = Math.max(...shell.loop.map(name => name.length), ...shell.pauses.map(name => name.length));
const sequence = new RegExp(shell.sequence);
const rangeHeader = new RegExp(shell.rangeHeader);
const flags = Object.fromEntries(Object.entries(shell.commandFlags).map(([kind, pattern]) =>
  [kind, new RegExp(pattern, 'i')]));
const mayWait = shell.mayWait.map(rule => ({ ...rule, pattern: rule.pattern && new RegExp(rule.pattern) }));
const waiterSuffix = new RegExp(shell.waiterSuffix, 'i');
const startWait = new RegExp(shell.startProcess.wait, 'i');

function executable(path) {
  const start = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1;
  return path.slice(start).toLowerCase().replace(/\.exe$/, '');
}

// A relative path (./watch, tools/watch) names a file of the project, not a tool from PATH.
function isLocalFile(path) {
  return /[\\/]/.test(path) && !absolutePath.test(path);
}

// A loop body that only tests or asks does no work, also with a PowerShell
// name set in front of the command, as in: $found = Test-Path x
const idle = [...shell.tests, ...shell.checks];
function isIdle(words) {
  const [first, equals, value] = words;
  const glued = /^\$\w+=(.+)$/s.exec(first)?.[1];
  const head = glued ?? (/^\$\w+$/.test(first) && equals === '=' ? value : first);
  return idle.includes(head?.toLowerCase());
}

// The family of a program: python3.12 is python.
function baseName(name) {
  return /^([a-z]+)\d+(?:\.\d+)*$/.exec(name)?.[1] ?? name;
}

// A dev server, a static server or a prompt never ends by itself. Awaited in
// the foreground it holds the turn until the shell's own limit, so it reads as
// a follow: EndlessFollow denies it unless a deadline or the background ends it.
function neverEnds(name, interpreter, args) {
  if (Object.hasOwn(endless.runners, name)) {
    // A runner starts the first word that is not one of its options. Only that
    // word names the program: npx echo serve runs echo.
    let start = 0;
    while (args[start]?.startsWith('-')) {
      const flag = args[start++];
      if (flag === '--') break;
      if (endless.runners[name].values.includes(flag)) start++;
    }
    if (start >= args.length) return false;
    const program = executable(args[start]);
    return neverEnds(program, baseName(program), args.slice(start + 1));
  }
  const rules = endless.commands.filter(rule => rule.tools.includes(name) || rule.tools.includes(interpreter));
  if (!rules.length) return false;
  const lower = args.map(arg => arg.toLowerCase());
  // Help and version output end at once.
  if (lower.some(arg => endless.exempt.includes(arg))) return false;
  // Selectors may precede either word of a script prefix. Stop at the first
  // non-selector so a later argument cannot become the script name.
  function matchesPrefix(prefix) {
    const options = Object.hasOwn(endless.scriptOptions, name) ? endless.scriptOptions[name] : [];
    let i = 0;
    return prefix.every(word => {
      while (i < args.length) {
        const option = args[i];
        if (Object.hasOwn(endless.scriptFlags, name) && endless.scriptFlags[name].includes(option)) i++;
        else if (options.includes(option)) i += 2;
        else if (option.startsWith('-') && option.includes('=') && options.includes(option.split('=')[0])) i++;
        else break;
      }
      return lower[i++] === word;
    });
  }
  // prefix: the first words. after: the word right behind a flag (python -m
  // unittest http.server runs unittest). has: a word anywhere.
  return rules.some(rule =>
    (!rule.prefix || matchesPrefix(rule.prefix)) &&
    (!rule.after || Object.entries(rule.after).every(([flag, word]) => {
      const at = lower.indexOf(flag);
      return at >= 0 && lower[at + 1] === word;
    })) &&
    (!rule.exactPrefix || rule.exactPrefix.every((word, i) => args[i] === word)) &&
    (!rule.argv || (args.length === rule.argv.length &&
      rule.argv.every((pattern, i) => new RegExp('^(?:' + pattern + ')$').test(args[i])))) &&
    (!rule.flags || rule.flags.every(flag => args.includes(flag))) &&
    (!rule.any || rule.any.some(word => args.includes(word))) &&
    (!rule.has || rule.has.every(word => lower.includes(word))) &&
    !rule.without?.some(word => lower.includes(word)));
}

// Inline code that starts an interval and has nothing to stop it keeps the process alive.
function neverEndingCode(interpreter, code) {
  const rule = endlessCode.get(interpreter);
  if (!rule) return false;
  // Text inside a string or a comment is not a call.
  const bare = code.replace(codeText, '""');
  return rule.pattern.test(bare) && !rule.unless.test(bare);
}

// A long flag (node --eval) stands for the short one that the interpreters list names.
function shortFlag(arg) {
  return Object.hasOwn(shell.flagAliases, arg) ? shell.flagAliases[arg] : arg;
}

// A readiness waiter, run by name or as a local script file (wait-for-it.sh).
function waiter(word) {
  const name = executable(word).replace(waiterSuffix, '');
  return shell.waiters.includes(name) ? name : undefined;
}

// The waiter a command runs, with the arguments that belong to it. A package
// runner (npx) names the waiter as its first word that is not an option.
function waiterOf(name, args) {
  const direct = waiter(name);
  if (direct) return { name: direct, args };
  if (!shell.waiterRunners.includes(name)) return;
  const at = args.findIndex(arg => !arg.startsWith('-'));
  const wrapped = at >= 0 ? waiter(args[at]) : undefined;
  return wrapped && { name: wrapped, args: args.slice(at + 1) };
}

// A time limit for a stalled connection (git -c http.lowSpeedTime=N) means
// the command may wait that long.
function limitsNetwork(name, args) {
  return Object.hasOwn(shell.networkLimits, name) && args.some((arg, k) =>
    args[k - 1] === '-c' && shell.networkLimits[name].includes(arg.split('=')[0].toLowerCase()));
}

// A variable reference: a name, a name in braces, or a special parameter such as $@.
const reference = /\$(?:\w+|\{[#\-\w.,:$@[\]]+\}|[@*#?$!])/y;

// What is left of a word when every command substitution and variable is taken out.
function literalPart(word) {
  let rest = '';
  let found = false;
  for (let i = 0; i < word.length;) {
    if (word[i] === '$') {
      const group = word[i + 1] === '(' && word[i + 2] !== '(';
      reference.lastIndex = i;
      if (group || reference.test(word)) {
        i = group ? afterGroup(word, i + 1) : reference.lastIndex;
        found = true;
        continue;
      }
    }
    rest += word[i++];
  }
  return { rest, found };
}

// What an echo or printf command writes, or nothing for any other command.
function echoed(words) {
  if (!shell.echoes.includes(executable(words[0] ?? ''))) return;
  const start = words.findIndex((word, index) => index && !/^-[neE]+$/.test(word));
  return start < 0 ? '' : words.slice(start).join(' ').replaceAll('\\n', '\n');
}

// What a list of only echo and printf commands writes, or nothing when anything else runs.
function written(source, powershell = false) {
  const lines = [];
  for (const { words, subs, docs, end } of commands(source, powershell, () => {})) {
    const text = subs.length || docs.length || !['', '\n', ';'].includes(end) ? undefined : echoed(words);
    if (text === undefined) return;
    lines.push(text);
  }
  return lines.length ? lines.join('\n') : undefined;
}

function rangeLength(first, last, step) {
  const stride = (Math.abs(Number(step)) || 1) * (first <= last ? 1 : -1);
  return Math.max(0, Math.floor((last - first) / stride) + 1);
}

function loopCount(header, numbers) {
  const each = /^foreach\s+\(\s*\$\w+\s+in\s+([\s\S]+)\)$/i.exec(header);
  if (each) {
    const collection = each[1].trim();
    const bounds = /^([+-]?\d+)\s*\.\.\s*([+-]?\d+)$/.exec(collection);
    if (bounds) return rangeLength(+bounds[1], +bounds[2]);
    const array = /^@\(([\s\S]*)\)$/.exec(collection);
    const items = (array ? array[1] : collection).trim();
    // Consume whole literals before looking for commas. Reject interpolation.
    const literal = /\s*(?:[+-]?\d+(?:\.\d+)?|'(?:''|[^'])*'|"(?:""|\x60[^\r\n]|[^"$\x60])*")\s*/y;
    let count = 0;
    while (literal.test(items)) {
      count++;
      if (literal.lastIndex === items.length) return count;
      if (items[literal.lastIndex++] !== ',') return NaN;
    }
    return NaN;
  }
  const range = /(?<!\d)(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?/.exec(header);
  if (range) return rangeLength(+range[1], +range[2], range[3]);
  const seq = sequence.exec(header);
  if (seq) {
    const args = seq[1].trim().split(/\s+/).map(arg => {
      const value = arg.replace(/^["']|["']$/g, '');
      const variable = /^\$\{?(\w+)\}?$/.exec(value);
      return variable ? numbers.get(variable[1]) : Number(value);
    });
    if (!args.every(Number.isFinite)) return NaN;
    if (args.length === 1) return args[0];
    if (args.length === 2) return rangeLength(args[0], args[1]);
    return args.length === 3 ? rangeLength(args[0], args[2], args[1]) : NaN;
  }
  const cmd = /\((\d+),(\d+),(\d+)\)/.exec(header);
  if (cmd) return rangeLength(+cmd[1], +cmd[3], cmd[2]);
  const counter = /=\s*(\d+)\s*;\s*\$?\w+\s*(<|<=|-lt|-le)\s*(\d+)\s*;\s*\$?\w+\s*\+\+/.exec(header);
  if (counter) return Math.max(0, +counter[3] - counter[1] + Number(/=|le/.test(counter[2])));
  const list = /^for\s+\w+\s+in\s+(.+)$/i.exec(header);
  if (!list || /[$*?]/.test(list[1])) return NaN;
  return listLength(list[1]);
}

function listLength(items) {
  return items.replace(/[{}]/g, '').split(/[\s,]+/).length;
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
  const redirect = /(?:&>>?|\d*>>?|\d*<)(?:&\d+|[ \t]*(?!<\()(?:"[^"\n]*"|'[^'\n]*'|[^\s;&|()]+))/y;
  const pending = [];
  const line = [];
  let probes = source.length;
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
      word += '$(' + source.slice(i + 1, end) + ')';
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
    // A process substitution runs its command and hands over the output as a file name.
    if (!powershell && ch === '<' && next === '(') {
      const end = afterGroup(source, i + 1);
      subs.push(source.slice(i + 2, end - 1));
      word += source.slice(i, end);
      i = end;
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
    if (ch === '{' && next === '}' && !powershell) {
      word += '{}';
      i += 2;
      continue;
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
    // Leave the keyword and name for the definition reader at the opening brace.
    if (powershell && ch === '(' && shell.powerShellFunctionKeywords.includes(words[0]?.toLowerCase()) &&
        (words.length === 1 && word || words.length === 2 && !word)) {
      const end = afterGroup(source, i, powershell);
      const brace = /^\s*\{/.exec(source.slice(end));
      if (brace) {
        finish();
        i = end + brace[0].length - 1;
        continue;
      }
    }
    // Keep an empty parameter list with its name until the opening brace.
    if (!powershell && ch === '(' && /^\(\s*\)\s*\{/.test(source.slice(i))) {
      finish();
      words.push('()');
      i = source.indexOf('{', i);
      continue;
    }
    if (ch === '(' && ((words[0]?.length <= longestHead &&
        (shell.loop.includes(words[0].toLowerCase()) || shell.pauses.includes(words[0].toLowerCase()))) ||
        (powershell && (words[0] === 'if' || word === 'if')) ||
        shell.loop.includes(word.toLowerCase()) || dotnetPause.test(word) || (powershell && processWait.test(word)))) {
      finish();
      const end = afterGroup(source, i, powershell);
      words.push(source.slice(i, end));
      if (dotnetPause.test(words.at(-2))) {
        const suffix = /^(?:\s*\.\w+\s*\([^()]*\))*/.exec(source.slice(end))[0];
        if (suffix) words.push(suffix);
        i = end + suffix.length;
      } else i = end;
      continue;
    }
    // An arithmetic command, (( ... )), holds no command: its words are numbers and names.
    // The look-ahead for its end has a budget of one pass over the source.
    if (!powershell && ch === '(' && next === '(' && !word && probes > 0) {
      const inner = afterGroup(source, i + 1);
      probes -= inner - i;
      if (source[inner] === ')') {
        finish();
        words.push(source.slice(i, inner + 1));
        i = inner + 1;
        continue;
      }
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
        const part = { words, quotes, subs, docs, end, source, offset: i };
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
    this.joined = new Map();
    this.remaining = config.maxExpansionChars;
    this.cwd = process.cwd();
  }

  read(source, context = {}, tool, { powershell, argv, interpreter, raw } = {}) {
    // A relative script path starts where the tool call started.
    if (typeof raw?.cwd === 'string' && raw.cwd) this.cwd = raw.cwd;
    context = { count: 1, loop: false, ...context, powershell: powershell ?? tool === config.powerShellTool,
      ampersand: !tool || config.backgroundTools.includes(tool) };
    try {
      if (interpreter === 'node') {
        // Keep the door input available for the shared deadline after parsing.
        this.items = new ScriptReader().read(source, { processTimers: true });
      } else if (interpreter) {
        this.inline(source, { ...context, text: source, shell: true }, interpreter);
        this.data = true;
      } else if (argv) {
        // Already split by the caller. Keep -c and -Command bodies intact
        // until command() hands them to the appropriate nested shell.
        this.command(argv, argv.map(word => /[\s;&|()'"]/.test(word)), [], context, 0);
      } else {
        this.scan(source, context, 0);
      }
    } catch {
      this.unread(source, context);
    }
    // Merge ranges once, even for nested groups. Jobs joined by the same
    // wait are concurrent, so give each one a branch in the same group.
    if (this.backgrounds.size || this.joined.size) {
      let until = 0, job;
      for (let i = 0; i < this.items.length; i++) {
        const item = this.items[i];
        until = Math.max(until, this.backgrounds.get(i) ?? 0);
        job = this.joined.get(i) ?? job;
        if (i < until) {
          item.background = true;
          // Items read from a script file use the shell stations when a job runs them.
          item.shell = true;
        } else if (job && i < job.end && item.branch === job.group.parent) item.branch = job;
      }
    }
    if (!this.items.length && this.data) {
      this.items.push({ type: 'mention', shell: true, text: source, ...context });
    }
    const field = config.doors[tool]?.deadlineMs;
    const deadline = field && raw?.tool_input?.[field];
    if (Number.isFinite(deadline) && deadline > 0 && deadline < waitMs) this.cap(0, deadline, context);
    return this.items;
  }

  unread(source, context) {
    if (!net.catch(source, true).length) return;
    this.items.push({ ...context, text: source.slice(0, config.previewChars), shell: true, type: 'unknown' });
  }

  // A command that runs a local file is judged like the same text typed in its
  // place. True when a file was read; false leaves the command as it was.
  script(kind, args, context, depth, fact) {
    const nested = { ...context, powershell: kind === 'powershell', ampersand: kind !== 'cmd' };
    const reader = shell.scriptFiles[kind]?.reader ?? kind;
    const read = reader === 'python' ? text => this.spend(text, context) && this.inline(text, fact, shell.python) :
      reader === 'node' ? text => this.spend(text, context) && this.nodeFile(text, context) :
      text => this.scan(text, nested, depth + 1);
    const start = this.items.length;
    const result = ScriptFile.judge(kind, args, context.cwd ?? this.cwd, read);
    // Rounds typed in the command around the file stay judged as before.
    if (context.loop && !Number.isFinite(context.count)) return result;
    // A call may never reach the branch of a file that holds a pause or timer of unknown length, so it is only noted (#168).
    for (let i = start; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.type === 'pause' && (!Number.isFinite(item.ms) ||
          (item.loop && !Number.isFinite(item.count)))) item.type = 'unknown';
      if (item.type === 'interval' && !item.promise && !item.heartbeat &&
          !Number.isFinite(item.ms)) item.type = 'unknown';
    }
    return result;
  }

  // File text that is read again costs expansion budget, as a nested shell does.
  spend(text, context) {
    if (text.length > this.remaining) {
      this.unread(text, context);
      return false;
    }
    this.remaining -= text.length;
    return true;
  }

  // A Node file runs as a process, which waits for its timers at exit. Its
  // facts are the ones the script reader gives, repeated as often as the
  // command that runs the file.
  nodeFile(text, context) {
    for (const item of new ScriptReader().read(text, { processTimers: true })) {
      if (typeof item.count === 'number') {
        item.count *= context.count;
        item.loop ||= context.loop;
        item.branch ??= context.branch;
      }
      this.items.push(item);
    }
  }

  scan(source, context, depth, enclosingFunctions, expanding = []) {
    if (!source) return;
    if (depth > config.maxDepth || source.length > this.remaining) return this.unread(source, context);
    if (depth) this.remaining -= source.length;
    const stack = [];
    const jobs = [];
    const jobNames = new Map();
    const boundedJobs = new Set();
    const conditions = [];
    let current = context;
    let previous = '';
    let trailingWhile = false;
    let closed;
    let chainStart;
    let pipedJob;
    let pipe;
    let call = false;
    const onComment = text => { this.data ||= net.catch(text).length > 0; };
    const functions = enclosingFunctions ?? new Map();
    const functionKey = word => context.powershell
      ? word?.toLowerCase().replace(/^(?:global|script|local|private):/, '')
      : word;
    let definition;
    for (const part of commands(source, context.powershell, onComment)) {
      // Use tokenized braces so quotes and comments cannot terminate a body.
      if (definition) {
        if (part.end === '{') definition.level++;
        if (part.end === '}' && --definition.level === 0) {
          functions.set(definition.name, part.source.slice(definition.start, part.offset - 1));
          definition = undefined;
        }
        continue;
      }
      if (part.end === '{' && !part.quotes.length) {
        const keyword = context.powershell
          ? shell.powerShellFunctionKeywords.includes(part.words[0]?.toLowerCase())
          : part.words[0] === shell.functionKeyword;
        const signature = keyword ? part.words.slice(1) : part.words;
        const name = functionKey(signature[0]);
        if ((keyword && signature.length === 1 ||
             !context.powershell && signature.length === 2 && signature[1] === '()') &&
            (context.powershell ? /^[a-zA-Z_][\w-]*$/ : /^[a-zA-Z_]\w*$/).test(name)) {
          definition = { name, start: part.offset, level: 1 };
          continue;
        }
      }
      let { words, subs, docs, end } = part;
      const inputJob = pipedJob;
      pipedJob = undefined;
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
      // Both alternatives feed one maximum in LongPause. A POSIX branch
      // ends at fi, a PowerShell branch at its matching brace.
      if (conditions.at(-1)?.closed && head !== 'else') conditions.pop();
      if (head === 'if') {
        const group = { parent: current.branch };
        conditions.push({ group, parent: current, level: stack.length });
      }
      const condition = conditions.at(-1);
      if (condition && condition.level === stack.length) {
        if (head === 'fi') {
          current = conditions.pop().parent;
          words = [];
        } else if (head === 'then' || head === 'else' || (head === 'if' && end === '{')) {
          condition.closed = false;
          current = { ...condition.parent, branch: { group: condition.group } };
        }
      }
      // Reads preserve identity. A write invalidates only its target.
      const assignment = context.powershell && head?.startsWith('$') &&
        /^\$(?:\w+:)?(\w+)\s*(=|[-+*/%]=|\+\+|--|\?\?=)\s*(\S*)/.exec(words.join(' ').toLowerCase());
      if (assignment) jobNames.delete('$' + assignment[1]);
      if (head === shell.removeVariable) {
        for (const name of words.slice(1).join(' ').toLowerCase().split(/[\s,]+/)) {
          jobNames.delete('$' + name);
        }
      }
      const receive = head === shell.receiveJob && words.some(word => word.toLowerCase() === shell.receiveWait);
      if (head === shell.waitJob || receive) {
        const args = words.slice(1).map(word => word.toLowerCase());
        const timeout = receive ? -1 : args.indexOf(shell.timedWait[head]);
        const refs = args.filter((arg, i) => !shell.jobFlags.includes(arg) && arg !== shell.receiveWait &&
          (timeout < 0 || (i !== timeout && i !== timeout + 1)));
        const bodies = !refs.length && inputJob ? [inputJob] :
          refs.join(' ').split(/\s*,\s*/).map(name => jobNames.get(name));
        if (bodies.every(Boolean)) {
          if (head === shell.waitJob && end === '|' && !refs.length) pipedJob = inputJob;
          // A later unbounded join still needs the full body, even after a timeout.
          for (const body of bodies) {
            if (timeout < 0) {
              if (body === inputJob) {
                for (let i = body.start; i < body.end; i++) this.items[i].background = current.background;
              }
              body.joined = true;
              boundedJobs.delete(body);
            } else if (!body.joined) boundedJobs.add(body);
          }
          if (timeout < 0) words = [];
        } else if (receive) {
          this.items.push({ ...current, type: 'follow', name: head, text: words.join(' '), shell: true });
          words = [];
        }
      }
      const job = shell.job.includes(head);
      const statement = head === 'foreach' && words[1]?.startsWith('(');
      const pipeline = !statement && shell.pipelineLoop.includes(head) && end === '{';
      const loop = pipeline || shell.loop.includes(head) || (head === 'do' && end === '{');
      const group = end === '(' || end === '{';
      const cmdDo = head === 'for' ? words.indexOf('do') : -1;
      if (loop || group) {
        const header = pipeline ? previous : words.join(' ');
        const next = loop || job ? { ...current } : current;
        if (loop) {
          next.count = head === 'for' || pipeline || head === 'foreach' ? current.count * loopCount(header, this.numbers) : NaN;
          next.loop = true;
        }
        if (job) next.background = true;
        const readsInput = head === 'while' && words.find((word, i) => i && !/^\w+=/.test(word)) === 'read';
        const spin = loop && !readsInput && !pipeline && head !== 'foreach' &&
          (head !== 'for' || /^for\s*\(+\s*;\s*;\s*\)+$/i.test(header));
        const closer = group ? (end === '(' ? ')' : '}') : 'done';
        const alternative = end === '{' && (head === 'if' || head === 'else') ? condition : undefined;
        stack.push({ parent: alternative ? condition.parent : current, start, spin, closer, header,
          pipeHead: context.powershell && job && !pipe && end === '{',
          doWhile: head === 'do', empty: true, alternative,
          jobName: end === '{' && assignment?.[2] === '=' && !head.includes(':') &&
            shell.job.includes(assignment[3]) && '$' + assignment[1] });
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
      if (frame && !loop && words.length && !isIdle(words)) frame.empty = false;
      const background = end === '&' && context.ampersand;
      for (const sub of subs) this.scan(sub, current, depth + 1, functions, expanding);
      for (const doc of docs) {
        if (doc.open && doc.body) {
          for (const sub of substitutions(doc.body)) this.scan(sub, current, depth + 1, functions, expanding);
        }
      }
      const functionName = functionKey(words[0]);
      if (functions.has(functionName)) {
        const body = functions.get(functionName);
        if (expanding.includes(functionName)) {
          this.items.push({ ...current, type: 'pause', text: words[0], shell: true });
        } else if (body.length > this.remaining || depth >= config.maxDepth) {
          this.items.push({ ...current, type: 'unknown', text: words[0], shell: true });
        } else {
          this.scan(body, current, depth + 1, functions, [...expanding, functionName]);
        }
      } else if (words.length) {
        try {
          const quotes = words.length === originalLength ? part.quotes : part.quotes.slice(originalLength - words.length);
          const joins = this.command(words, quotes, docs, current, depth, end === '|' ? { ...pipe, output: true } : pipe, call);
          if (end === '&&' && words[0] === shell.changeDirectory && words.length === 2 && words[1]) {
            current = { ...current, cwd: resolve(current.cwd ?? this.cwd, words[1]) };
          }
          if (joins && !background) {
            if (jobs.length > 1) {
              const group = { parent: current.branch };
              for (const [from, end] of jobs) this.joined.set(from, { group, end });
            }
            jobs.length = 0;
          }
        } catch {
          this.unread(words.join(' '), current);
        }
      }
      // A trailing ampersand backgrounds the entire pipeline or AND/OR list.
      const from = chainStart ?? closed ?? start;
      chainStart = end === '|' || end === '&&' || end === '||' ? from : undefined;
      closed = undefined;
      if (frame && (end === frame.closer || (frame.closer === 'done' && head === 'done') || cmdDo >= 0)) {
        if (frame.spin && frame.empty && frame.start === this.items.length) {
          this.items.push({ type: 'busy', text: frame.header, shell: true, ...current });
        }
        if (frame.jobName && stack.length === 1) jobNames.set(frame.jobName, { start: frame.start, end: this.items.length });
        // commands() skips a bare pipe after a closing brace.
        if (frame.pipeHead && /^[ \t]*\|(?![|&])/.test(part.source.slice(part.offset))) {
          pipedJob = { start: frame.start, end: this.items.length };
        }
        closed = frame.start;
        trailingWhile = frame.doWhile;
        current = stack.pop().parent;
        if (frame.alternative) frame.alternative.closed = true;
        if (stack.length) stack.at(-1).empty = false;
      }
      if (background && (closed ?? from) < this.items.length) jobs.push([closed ?? from, this.items.length]);
      pipe = end === '|' ? pipe ?? { start } : undefined;
      previous = end === '|' ? words.join(' ') : '';
      // The PowerShell call operator stands alone in front of the command it runs.
      call = context.powershell && end === '&' && !originalLength;
    }
    for (const body of boundedJobs) jobs.push([body.start, body.end]);
    // Only jobs still outstanding at the end of this shell are background.
    for (const [from, to] of jobs) this.backgrounds.set(from, Math.max(to, this.backgrounds.get(from) ?? 0));
  }

  assign(name, value, quoted) {
    this.constants.set(name, value);
    this.numbers.set(name, Number(value));
    if (quoted && !value.includes('$(')) this.data ||= net.catch(value).length > 0;
  }

  // Every expansion of a variable takes from one budget, so no input can blow it up.
  charge(size) {
    if (size > this.remaining) throw new RangeError('variable expansion');
    this.remaining -= size;
  }

  duration(value, unit = 's') {
    if (!value) return NaN;
    const variable = /^\$\{?(\w+)\}?$/.exec(value);
    if (variable) {
      value = this.constants.get(variable[1]) ?? '';
      this.charge(value.length);
    }
    if (value.startsWith('(') && value.endsWith(')')) value = '$((' + value.slice(1, -1) + '))';
    if (value.startsWith('$((') && value.endsWith('))')) {
      return NumberReader.parse(value.slice(3, -2).replaceAll('$', ''), this.numbers) * shell.units[unit];
    }
    const number = /^(\d+(?:\.\d+)?|\.\d+)([smhd]?)$/i.exec(value);
    return number ? Number(number[1]) * shell.units[number[2].toLowerCase() || unit] : NaN;
  }

  command(words, quotes, docs, context, depth, pipe, call) {
    if (words.length === 1 && !docs.length && !pipe &&
        words[0].length < shortestSign && !/[=$]/.test(words[0])) return;
    let i = 0;
    let deadline = Infinity;
    let name, local;
    while (i < words.length) {
      let raw = words[i++];
      const assignment = /^\$?(\w+)=(.*)$/s.exec(raw);
      if (assignment) {
        const value = assignment[2];
        if (context.powershell && raw.startsWith('$') && value && !quotes[i - 1] && !Number.isFinite(Number(value))) {
          raw = value;
        } else {
          this.assign(assignment[1], value, quotes[i - 1]);
          continue;
        }
      } else if (raw.startsWith('$') && words[i] === '=') {
        i++;
        if (!context.powershell || quotes[i] || Number.isFinite(Number(words[i]))) {
          this.assign(raw.slice(1), words[i] ?? '', quotes[i]);
          return;
        }
        continue;
      }
      // A PowerShell variable names a command only after the call operator.
      const expansion = context.powershell && !call ? undefined : this.computed(raw, quotes[i - 1], context.powershell);
      if (expansion) {
        this.charge(words.length);
        const moved = [];
        quotes.forEach((quoted, k) => { if (quoted) moved[k < i ? k : k + expansion.length - 1] = true; });
        words = [...words.slice(0, i - 1), ...expansion, ...words.slice(i)];
        quotes = moved;
        i--;
        continue;
      }
      name = executable(raw);
      local = isLocalFile(raw);
      if (!Object.hasOwn(shell.wrappers, name)) break;
      const wrapper = shell.wrappers[name];
      if (wrapper.subcommands?.includes(words[i])) i++;
      // A tool such as pnpm is a wrapper only before its run-a-binary subcommand.
      else if (wrapper.subcommandRequired) break;
      const start = i;
      while (words[i]?.startsWith('-')) {
        const flag = words[i++];
        if (flag === '--') break;
        if (wrapper.queries?.includes(flag)) return;
        if (wrapper.values?.includes(flag)) i++;
        else if (wrapper.switches?.includes(flag) && wrapper.exec) break;
      }
      if (wrapper.remote) {
        // Inspect only client options. Remote command arguments belong to the next scan.
        if (neverEnds(name, baseName(name), words.slice(start, i))) {
          i = start;
          break;
        }
        this.noteMayWait(name, words.slice(start), { ...context, text: words.join(' '), shell: true });
        return this.scan(words.slice(i + 1).join(' '), { ...context, powershell: false, ampersand: true }, depth + 1);
      }
      if (name === shell.deadline) {
        const value = this.duration(words[i]);
        if (!words[i + 1] || words[i + 1].toLowerCase() === shell.noBreak ||
            shell.secondFlags.includes(words[i]?.toLowerCase())) {
          i = start;
          break;
        }
        if (value >= 0) deadline = Math.min(deadline, value);
        i++;
      }
      name = undefined;
    }
    if (!name || i > words.length) return;
    const posix = shell.posix.includes(name);
    const powershell = shell.powershell.includes(name);
    const interpreter = baseName(name);
    const inline = Object.hasOwn(shell.interpreters, interpreter);
    const args = words.slice(i);
    const waiting = waiterOf(name, args);
    const text = words.length === 1 ? words[0] : words.join(' ');
    const fact = { ...context, text, shell: true };
    if (name === shell.wait) {
      this.noteMayWait(name, args, fact);
      return true;
    }
    const before = this.items.length;
    const commandFlag = posix ? flags.posix : powershell ? flags.powershell : flags.cmd;
    if (pipe && (posix || powershell || name === shell.cmd || inline)) {
      // Filters can pass input to another interpreter. Consume each prefix once.
      // A shell with no script of its own reads the text that echo or printf wrote.
      const stdin = !inline && !args.some(arg => commandFlag.test(arg) || arg === '<<<');
      for (let j = pipe.start; j < before; j++) {
        const item = this.items[j];
        if (item.type !== 'mention' || !hasPause(item.text)) continue;
        const code = stdin ? echoed(item.text.split(' ')) : undefined;
        if (code === undefined) item.type = 'unknown';
        else this.scan(code, { ...context, powershell, ampersand: name !== shell.cmd }, depth + 1);
      }
      pipe.start = before;
    }
    const endlessCommand = neverEnds(name, interpreter, args);
    if (!endlessCommand && Object.hasOwn(shell.runners, name) &&
        this.runner(shell.runners[name], args, quotes.slice(i), context, depth)) {
      if (deadline < waitMs) this.cap(before, deadline, context);
      return;
    }
    if (context.powershell && shell.startProcess.names.includes(name) &&
        this.startProcess(args, quotes.slice(i), context, depth)) {
      if (deadline < waitMs) this.cap(before, deadline, context);
      return;
    }
    const path = words[i - 1];
    const direct = (local || absolutePath.test(path)) && (!context.powershell || call || !quotes[i - 1]) &&
      shell.directScripts[extname(path).toLowerCase()];
    const fileFlag = powershell ? args.findIndex(arg => arg.toLowerCase() === shell.scriptFiles.powershell.fileFlag) : -1;
    const cmdFlag = name === shell.cmd ? args.findIndex(arg => commandFlag.test(arg)) : -1;
    const file = direct ? [direct, [path]] :
      shell.sourcing.includes(name) ? ['shell', args] :
      Object.hasOwn(shell.scriptLaunchers, name) ? [shell.scriptLaunchers[name], args] :
      fileFlag >= 0 && !args.slice(0, fileFlag).some(arg => commandFlag.test(arg)) ? ['powershell', args.slice(fileFlag + 1)] :
      cmdFlag >= 0 ? ['cmd', args.slice(cmdFlag + 1)] : undefined;
    if (file && this.script(...file, context, depth, fact)) {
      if (deadline < waitMs) this.cap(before, deadline, context);
      return;
    }
    if (shell.sourcing.includes(name)) {
      this.scan(this.substituted(args), { ...context, powershell: false, ampersand: true }, depth + 1);
    }
    if (endlessCommand) {
      this.follow(fact, name, args);
    } else if (shell.evaluate.includes(name)) {
      this.scan(args.join(' '), context, depth + 1);
    } else if (posix || powershell || name === shell.cmd) {
      const flag = args.findIndex(arg => commandFlag.test(arg) || arg === '<<<');
      let script = docs.at(-1)?.body;
      if (flag >= 0) script = args.slice(flag + 1).join(' ');
      else if (!script && powershell) {
        const start = args.findIndex(arg => !arg.startsWith('-'));
        if (start >= 0) script = args.slice(start).join(' ');
      } else if (!script && posix) {
        script = this.substituted(args);
        // A script file named on the command line is read only for a known waiter.
        const file = args.findIndex(arg => !arg.startsWith('-'));
        if (file >= 0 && waiter(args[file])) {
          this.command(args.slice(file), quotes.slice(i + file), [], { ...context, powershell, ampersand: true }, depth + 1);
        }
      }
      const judged = !script && flag < 0 && posix && this.script('shell', args, context, depth, fact);
      if (!judged && !script && hasPause(args.join(' '))) this.unread(text, context);
      this.scan(script, { ...context, powershell, ampersand: name !== shell.cmd }, depth + 1);
    } else if (inline) {
      const codeFlags = shell.interpreters[interpreter];
      const flag = args.findIndex(arg => codeFlags.includes(arg) || codeFlags.includes(shortFlag(arg)) || arg === '<<<');
      const code = flag >= 0 ? args[flag + 1] : docs.at(-1)?.body;
      if (code) {
        this.inline(code, { ...fact, text: flag >= 0 ? text : code }, interpreter);
        this.data ||= net.catch(code).length > 0;
        if (neverEndingCode(interpreter, code)) this.follow(fact, name, args);
      } else if (flag < 0) {
        this.script(interpreter, args, context, depth, fact);
      }
    } else if (name === shell.make && this.script('make', args, context, depth, fact)) {
      // The recipe of the named target was judged in its place.
    } else if (context.powershell && processWait.test(name)) {
      this.items.push({ ...fact, type: 'pause', ms: this.duration(args[0]?.slice(1, -1), 'ms') });
    } else if (dotnetPause.test(name)) {
      if (asyncPause.test(name) && !awaitedPause.test(args.slice(1).join(' '))) return;
      this.items.push({ ...fact, type: 'pause', ms: this.duration(args[0]?.slice(1, -1), 'ms') });
    } else if (shell.pauses.includes(name)) {
      if (Object.hasOwn(shell.pauseQueries, name) && args.some(arg => shell.pauseQueries[name].includes(arg))) return;
      if (context.powershell) {
        for (const [index, arg] of args.entries()) {
          const colon = arg.indexOf(':');
          if (colon < 1) continue;
          const key = arg.slice(0, colon).toLowerCase();
          if (!shell.secondFlags.includes(key) && !shell.msFlags.includes(key)) continue;
          args.splice(index, 1, key, arg.slice(colon + 1));
          break;
        }
      }
      const flag = args.findIndex(arg => shell.secondFlags.includes(arg.toLowerCase()) || shell.msFlags.includes(arg.toLowerCase()));
      const unit = shell.msFlags.includes(args[flag]?.toLowerCase()) ? 'ms' : shell.pauseUnits[name] ?? 's';
      let ms = this.duration(args[flag + 1], unit);
      if (name === shell.multiPause && flag < 0) {
        for (const arg of args.slice(1)) ms += this.duration(arg);
      }
      // An invalid GNU sleep operand makes the whole command fail immediately.
      // Keep numeric forms such as hex unknown rather than mistaking them for suffixes.
      if (name === shell.multiPause && args.some(arg => {
        const literal = /^(?:\d+(?:\.\d+)?|\.\d+)([a-z]+)$/i.exec(arg);
        return literal && !/^0x[\da-f]+$/i.test(arg) &&
          !Object.hasOwn(shell.units, literal[1].toLowerCase());
      })) ms = 0;
      this.items.push({ ...fact, type: 'pause', ms });
    } else if (waiting) {
      // An explicit limit makes the wait measurable. Without one its length is unknown.
      const ms = this.waitLimit(waiting.name, waiting.args);
      this.items.push(ms === undefined ? { ...fact, type: 'unknown' } : { ...fact, type: 'pause', ms });
    } else if (limitsNetwork(name, args) || watchesFiles(name, args)) {
      this.items.push({ ...fact, type: 'unknown' });
    } else if (deadline < Infinity && runsForever(name, pipe)) {
      this.items.push({ ...fact, type: 'follow', name });
    } else if (shell.probe.includes(name) || net.catch(i === 1 ? text : words.slice(i - 1).join(' ')).length) {
      const lower = args.map(arg => arg.toLowerCase());
      // A project script named like an endless tool (./watch) is a file, not that tool.
      const projectScript = local && shell.forever.includes(name);
      const timeout = Object.hasOwn(shell.timedWait, name) ? lower.indexOf(shell.timedWait[name]) : -1;
      if (timeout >= 0) {
        this.items.push({ ...fact, type: 'pause', ms: this.duration(args[timeout + 1]) });
      } else if (!projectScript && EndlessFollow.matches(name, args, lower, context.powershell)) {
        this.items.push({ ...fact, type: 'follow', name });
      } else if (shell.probe.includes(name)) {
        const index = lower.findIndex(arg => shell.countFlags.includes(arg));
        const ms = index >= 0 ? this.duration(args[index + 1]) : 0;
        this.items.push({ ...fact, type: 'pause', ms });
      } else {
        const bare = lower.filter((_, index) => !quotes[i + index]);
        if (shell.data.includes(name) || (quotes.length &&
            !net.catch(name).length && !net.catch(bare.join(' ')).length)) {
          this.items.push({ ...fact, type: 'mention' });
        } else if (bare.some(arg => shell.pauses.includes(arg) || watchPattern.test(arg)) ||
            (shell.watchTools.includes(name) && lower.includes(shell.watchScript))) {
          this.items.push({ ...fact, type: 'unknown' });
        }
      }
    }
    if (!posix && !powershell && name !== shell.cmd && !inline) {
      for (const doc of docs) {
        if (doc.body && net.catch(doc.body).length) this.items.push({ ...fact, type: 'mention', text: doc.body });
      }
    }
    this.noteMayWait(name, args, fact);
    if (deadline < waitMs) this.cap(before, deadline, context);
  }

  // A limit that depends on the network or on another process is a wait that
  // may last that long. The guard cannot measure it, so it notes the command
  // and the clock times it.
  noteMayWait(name, args, fact) {
    const lower = args.map(arg => arg.toLowerCase());
    if (mayWait.some(rule => rule.tools.includes(name) &&
        (!rule.pattern || lower.some(arg => rule.pattern.test(arg))))) {
      this.items.push({ ...fact, type: 'unknown' });
    }
  }

  // The item reads like tail -f, so EndlessFollow answers for it.
  follow(fact, name, args) {
    this.items.push({ ...fact, type: 'follow', name: [name, ...args.slice(0, 2)].join(' ').slice(0, config.previewChars) });
  }

  // A waiter given its own limit waits at most that long. A limit of zero
  // means it never gives up. Words after -- are a command to run afterwards.
  waitLimit(name, args) {
    if (!Object.hasOwn(shell.waiterLimits, name)) return;
    const end = args.indexOf('--');
    const own = end < 0 ? args : args.slice(0, end);
    const at = own.findIndex(arg => shell.waiterLimits[name].includes(arg.split('=')[0]));
    if (at < 0) return;
    const value = own[at].includes('=') ? own[at].slice(own[at].indexOf('=') + 1) : own[at + 1];
    if (value === undefined) return;
    const ms = this.duration(value);
    return ms === 0 ? NaN : ms;
  }

  // Start-Process -Wait waits for the program it starts, so read that program
  // with its arguments as a command of its own. Without -Wait nothing waits.
  startProcess(args, quotes, context, depth) {
    const rule = shell.startProcess;
    const positional = [];
    let program, list, waits = false;
    for (let k = 0; k < args.length; k++) {
      const flag = !quotes[k] && args[k].startsWith('-') ? args[k].toLowerCase() : '';
      if (!flag) positional.push(args[k]);
      else if (startWait.test(flag)) waits = true;
      else if (rule.program.includes(flag)) program = args[++k];
      else if (rule.arguments.includes(flag)) list = args[++k];
      else if (rule.values.includes(flag)) k++;
    }
    program ??= positional.shift();
    list ??= positional.shift() ?? '';
    if (!waits || !program) return false;
    // An argument array arrives as one word, as in -n,60,127.0.0.1.
    const text = /\s/.test(list) ? list : list.replaceAll(',', ' ');
    const file = /\s/.test(program) ? '"' + program + '"' : program;
    this.scan(file + ' ' + text, { ...context, powershell: false, ampersand: false }, depth + 1);
    return true;
  }

  // A command word made only of a substitution or a variable names a command the text does not
  // show. Read it when its text is a literal: a variable set to a literal on this command line,
  // or a substitution that only echoes a literal. Any other word is ordinary work.
  // Gives the words that replace it.
  computed(raw, quoted, powershell) {
    if (!raw.includes('$')) return;
    const { rest, found } = literalPart(raw);
    if (rest || !found) return;
    let text = raw;
    reference.lastIndex = 0;
    if (reference.test(raw) && reference.lastIndex === raw.length) {
      text = this.constants.get(raw[1] === '{' ? raw.slice(2, -1) : raw.slice(1));
    }
    if (text?.startsWith('$(') && afterGroup(text, 1) === text.length) text = written(text.slice(2, -1), powershell);
    if (text === undefined || /[$\x60]/.test(text)) return;
    this.charge(text.length);
    return quoted ? [text] : text.split(/\s+/).filter(Boolean);
  }

  // `bash <(echo sleep 60)` and `source <(echo sleep 60)` run what the inner echo writes.
  substituted(args) {
    return args.filter(arg => arg.startsWith('<('))
      .map(arg => written(arg.slice(2, -1)))
      .filter(code => code !== undefined).join('\n');
  }

  // Preserve argument boundaries for argv runners (especially sh -c).
  // A runner's command-string option, in contrast, starts a fresh shell.
  runner(rule, args, quotes, context, depth) {
    const nested = { ...context, powershell: false, ampersand: true };
    const run = (start, end) => {
      if (start >= end) return;
      const words = args.slice(start, end);
      if (depth >= config.maxDepth) return this.unread(words.join(' '), context);
      if (words.length === 1 && quotes[start]) return this.scan(words[0], nested, depth + 1);
      this.command(words, quotes.slice(start, end), [], nested, depth + 1);
    };
    if (rule.actions) {
      const skipFlags = start => {
        while (args[start]?.startsWith('-')) {
          const flag = args[start++];
          if (flag === '--') break;
          if (rule.values.includes(flag)) start++;
        }
        return start;
      };
      const action = skipFlags(0);
      if (!rule.actions.includes(args[action])) return false;
      const target = skipFlags(action + 1);
      run(skipFlags(target + 1), args.length);
      return true;
    }
    if (rule.action && args[0] !== rule.action) return false;
    let found = false;
    for (let i = 0; i < args.length; i++) {
      if (!rule.flags.includes(args[i])) continue;
      found = true;
      const start = ++i;
      if (rule.terminators) {
        while (i < args.length && !rule.terminators.includes(args[i])) i++;
        run(start, i);
      } else {
        this.scan(args[start], nested, depth + 1);
      }
    }
    return found;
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
  inline(code, fact, interpreter) {
    if (!code) return;
    const tokens = /"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|#[^\n]*|0[xob][\da-f_]+n?|(?:\d[\d_]*(?:\.[\d_]*)?|\.[\d_]+)(?:e[+-]?[\d_]+)?n?|[a-z_$][\w$.]*|\S/gi;
    const stack = [];
    const ranges = [];
    let lineEnd = -1;
    let deferredIndent = -1;
    const modules = new Map();
    let statementStart = true;
    let importEnd = 0;
    const fromImport = /[ \t]+(time|asyncio)[ \t]+import\b[ \t]*\(?/y;
    const importedModule = /[ \t]*([a-z_]\w*(?:\.\w+)*)(?:[ \t]+as[ \t]+([a-z_]\w*))?[ \t]*(,)?/iy;
    const names = new Map();
    if (interpreter === shell.python) {
      for (const [name] of code.matchAll(/[a-z_]\w*/gi)) names.set(name, (names.get(name) ?? 0) + 1);
    }
    let pending, argument;
    const emit = (name, value) => {
      const ms = value === undefined ? NaN : NumberReader.parse(value) * shell.units[shell.inlineCalls[name]];
      const count = ranges.at(-1)?.count ?? fact.count;
      const item = { ...fact, count, loop: fact.loop || ranges.length > 0,
        text: fact.text.slice(0, config.previewChars), type: 'pause', ms };
      this.items.push(item);
      return item;
    };
    for (const match of code.matchAll(tokens)) {
      const token = match[0];
      if (token.startsWith('#')) continue;
      if (interpreter === shell.python && match.index > lineEnd) {
        statementStart = true;
        const indent = match.index - code.lastIndexOf('\n', match.index) - 1;
        lineEnd = code.indexOf('\n', match.index);
        if (lineEnd < 0) lineEnd = code.length;
        while (ranges.length && ranges.at(-1).indent >= indent) ranges.pop();
        if (deferredIndent >= 0 && indent <= deferredIndent) deferredIndent = -1;
        const line = code.slice(match.index, lineEnd);
        // Skip only an unreferenced, undecorated definition with no defaults.
        // References (including aliases) keep the conservative scan.
        const definition = /^def\s+([a-z_]\w*)\s*\(\s*\)\s*:/.exec(line);
        if (definition && names.get(definition[1]) === 1 && !code.includes('@')) deferredIndent = indent;
        const header = rangeHeader.exec(line);
        if (header) {
          const args = header[1].split(',').map(arg => NumberReader.parse(arg.trim()));
          const [start, stop, step = 1] = args.length === 1 ? [0, args[0]] : args;
          const times = step ? Math.max(0, Math.ceil((stop - start) / step)) : NaN;
          ranges.push({ indent, count: times * (ranges.at(-1)?.count ?? fact.count) });
        } else if (/^while\s+.+:/.test(line)) {
          ranges.push({ indent, count: /^while\s+(?:False|0)\s*:/.test(line) ? 0 : NaN });
        }
      }
      if (interpreter === shell.python) {
        // Import names declare bindings. They are not pause calls.
        if (match.index < importEnd) continue;
        if (statementStart && deferredIndent < 0 && (token === 'import' || token === 'from')) {
          fromImport.lastIndex = match.index + token.length;
          const source = token === 'from' && fromImport.exec(code);
          if (token === 'import' || source) {
            importedModule.lastIndex = fromImport.lastIndex;
            let entry;
            while ((entry = importedModule.exec(code))) {
              const [, name, alias, comma] = entry;
              modules.set(alias ?? name, source ? source[1] + '.' + name : name);
              importEnd = importedModule.lastIndex;
              if (!comma) break;
            }
          }
        }
        statementStart = token === ';';
      }
      if (deferredIndent >= 0) continue;
      const frame = stack.at(-1);
      if (frame?.argument) {
        // A nested pause makes the outer length unknown. Only the innermost
        // argument needs tokens, so no two calls rescan the same expression.
        argument = { frame, item: emit(frame.name), words: [] };
        frame.argument = false;
      }
      if (argument) {
        if (frame === argument.frame && (token === ')' || token === ',')) {
          const { words, item } = argument;
          item.ms = NumberReader.read(words) * shell.units[shell.inlineCalls[frame.name]];
          argument = undefined;
        } else argument.words.push(token);
      }
      if (token === '(') {
        // The length is argument number target, counting from zero.
        const target = pending ? shell.inlineArgument[pending] ?? 0 : 0;
        stack.push(pending ? { name: pending, target, index: 0, argument: target === 0 } : null);
      } else {
        if (pending && !shell.inlineArgument[pending]) emit(pending, token);
        if (token === ')') stack.pop();
        else if (token === ',' && frame && ++frame.index === frame.target) frame.argument = true;
      }
      const dot = token.indexOf('.');
      const module = dot > 0 && modules.get(token.slice(0, dot));
      const name = (module ? module + token.slice(dot) : modules.get(token) ?? token).toLowerCase();
      pending = Object.hasOwn(shell.inlineCalls, name) ? name : undefined;
    }
  }
}
