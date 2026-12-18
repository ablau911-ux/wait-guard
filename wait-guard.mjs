// Round 5. PreToolUse checks foreground waits without executing JS or shell input.
// Allowed REPL calls append START. Both completion hooks append END for the same ID.
// A caller can Poll while it has an unexpired, unmatched START, or within PAIR_MS of its last START
// (the Poll sent in the same reply as a script that already ended). Poll replies are ignored.
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const WAIT_MS = 30_000;
const INTERVAL_MS = 5_000;
const SCRIPT_MAX_MS = 7_200_000;
const PAIR_MS = 3_000;
const MAX_SOURCE_CHARS = 1024 * 1024;
const stateDir = process.env.WAIT_GUARD_STATE_DIR || join(tmpdir(), 'wait-guard');

function callerKey({ session_id, agent_id, transcript_path }) {
  if (typeof session_id !== 'string' || !session_id) return '';
  const prefix = session_id.slice(0, 36).replace(/[^a-zA-Z0-9_-]/g, '_');
  const identity = JSON.stringify({ session_id, agent_id, transcript_path });
  const hash = createHash('sha256').update(identity).digest('hex').slice(0, 16);
  return `${prefix}-${hash}`;
}

function recordScript(event, kind, now) {
  const key = callerKey(event);
  if (!key) return;
  mkdirSync(stateDir, { recursive: true });
  // Legacy calls share one ID. JSON escapes any newlines in real IDs.
  const record = [kind, event.tool_use_id ?? '', now];
  // Start each append on its own line so an interrupted writer cannot swallow the next event.
  appendFileSync(join(stateDir, key + '.log'), '\n' + JSON.stringify(record));
}

function scriptRunning(event, now) {
  let log;
  try {
    const key = callerKey(event);
    if (!key) return false;
    log = readFileSync(join(stateDir, key + '.log'), 'utf8');
  } catch {
    // A Poll needs evidence of a running script, even when storage is unavailable.
    return false;
  }

  const open = new Map();
  let lastStart = -Infinity;
  for (const line of log.split('\n')) {
    if (!line) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue; // Ignore a partial or corrupt record without losing the other events.
    }
    if (!Array.isArray(record) || record.length !== 3) continue;
    const [kind, id, at] = record;
    if (typeof id !== 'string' || !Number.isFinite(at)) continue;
    if (kind === 'START') {
      open.set(id, at);
      lastStart = Math.max(lastStart, at);
    }
    if (kind === 'END') open.delete(id);
  }
  if (now - lastStart <= PAIR_MS) return true;
  for (const start of open.values()) {
    if (now - start <= SCRIPT_MAX_MS) return true;
  }
  return false;
}

const STOP = "BLOCKED by wait-guard: active waiting burns tokens. " +
  "Background agents, builds and scripts wake you when they finish. " +
  "Write one short status line and end the turn. " +
  "If a goal or Stop hook pushes the turn on, answer it in one line with no tool call.";

// Consume a quoted token once, including an unterminated one.
function quotedEnd(text, start, shell = false) {
  const quote = text[start];
  const escape = !shell || quote === '"';
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === quote) return i + 1;
    if (escape && text[i] === '\\') i++;
  }
  return text.length;
}

function literal(word) {
  if (word?.length >= 2 && /^(?:['"]|\x60)/.test(word) && word.at(-1) === word[0]) {
    return word.slice(1, -1);
  }
}

function skipBody(command, start, delimiter) {
  while (start < command.length) {
    const end = command.indexOf('\n', start);
    if (end < 0) return command.length;
    if (command.slice(start, end).trim() === delimiter) return end + 1;
    start = end + 1;
  }
  return start;
}

// Preserve quoted words for shell wrappers. Only unquoted separators split commands.
// A heredoc marker can precede or follow redirections on the same line.
function* shellParts(command) {
  const scan = /(?<!\S)(#[^\n]*)|(?<!<)<<-?[ \t]*(['"]?)([\w.-]+)\2|@(['"])[ \t]*\r?$|[^\s;&|{}()'"<]+|\n|\S/gm;
  const bodies = [];
  let words = [];
  for (let match; (match = scan.exec(command));) {
    const word = match[0];
    if (match[1]) continue;
    if (match[3] || match[4]) {
      bodies.push(match[3] || match[4] + '@');
    } else if (word === '"' || word === "'") {
      scan.lastIndex = quotedEnd(command, match.index, true);
      words.push(command.slice(match.index, scan.lastIndex));
    } else if (';&|\n{}()'.includes(word)) {
      yield [words, word];
      words = [];
      if (word === '\n') {
        for (const delimiter of bodies) scan.lastIndex = skipBody(command, scan.lastIndex, delimiter);
        bodies.length = 0;
      }
    } else {
      words.push(word);
    }
  }
  if (words.length) yield [words, ''];
}

function executable(word) {
  const path = literal(word) ?? word;
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return path.slice(slash + 1).toLowerCase().replace(/\.exe$/, '');
}

function durationMs(value) {
  // The integer and leading-dot cases are disjoint, even on very long invalid input.
  const match = /^(\d+(?:\.\d+)?|\.\d+)([smhd]?)$/.exec(value);
  if (!match) return NaN;
  const seconds = { s: 1, m: 60, h: 3600, d: 86400 };
  return Number(match[1]) * seconds[match[2] || 's'] * 1000;
}

function argument(word) {
  return (literal(word) ?? word)?.toLowerCase();
}

function commandWait(words, start, repeated, depth) {
  let i = start;
  while (i < words.length) {
    const name = executable(words[i++]);
    if (name === 'sudo' || name === '!') continue;
    if (name === 'rtk') {
      if (argument(words[i]) === 'proxy') i++;
      continue;
    }

    const first = argument(words[i]);
    if (name === 'timeout' && words[i + 1] && argument(words[i + 1]) !== '/nobreak') {
      const deadline = durationMs(first);
      if (deadline < WAIT_MS) return;
      if (deadline >= WAIT_MS) {
        i++; // Inspect the command protected by this deadline.
        continue;
      }
    }

    if (name === 'sleep' || name === 'start-sleep' || name === 'timeout') {
      const millis = /^-m(?:illiseconds)?$/.test(first);
      const option = millis || /^(?:-s(?:econds)?|\/t)$/.test(first);
      const value = option ? argument(words[i + 1]) : first;
      if (repeated || value === 'infinity' || (name === 'timeout' && value === '-1')) {
        return name + ' loop or indefinite wait';
      }
      const ms = millis ? Number(value) : durationMs(value);
      if (ms >= WAIT_MS) return name + ' long wait';
      return;
    }

    if (['wait-process', 'wait-job', 'watch'].includes(name)) return name;
    if (name === 'tail' || name === 'get-content' || name === 'ping') {
      const args = words.slice(i).map(argument);
      if (name === 'tail' && args.some(a =>
        /^--follow(?:=|$)/.test(a) || (/^-[a-z]+$/.test(a) && a.includes('f')))) return 'tail follow';
      if (name === 'get-content' && args.includes('-wait')) return 'Get-Content -Wait';
      if (name === 'ping') {
        const count = args.indexOf('-n');
        if (args.includes('-t') || (count >= 0 && Number(args[count + 1]) * 1000 >= WAIT_MS)) return 'ping wait';
      }
      return;
    }

    let flag;
    if (['bash', 'sh', 'zsh'].includes(name)) flag = /^-l?c$/i;
    if (['pwsh', 'powershell'].includes(name)) flag = /^-command$/i;
    if (name === 'cmd') flag = /^\/c$/i;
    if (!flag || depth >= 16) return;
    while (i < words.length && !flag.test(words[i])) i++;
    const nested = literal(words[i + 1]);
    if (nested) return shellWait(nested, repeated, depth + 1);
    return;
  }
}

function shellWait(command, repeated = false, depth = 0) {
  if (typeof command !== 'string' || command.length > MAX_SOURCE_CHARS) return;
  // Track pending loop headers, POSIX do/done loops, and PowerShell body brace depths.
  const loops = [];
  let braces = 0;
  for (const [words, separator] of shellParts(command)) {
    const head = words[0]?.toLowerCase();
    if (['while', 'until', 'for', 'foreach'].includes(head)) loops.push(null);
    if (head === 'do' && loops.length) loops[loops.length - 1] = 0;
    if (head === 'done') loops.pop();
    const skip = ['do', 'then', 'else', 'if', 'while', 'until'].includes(head);
    const reason = commandWait(words, skip ? 1 : 0, repeated || loops.length > 0, depth);
    if (reason) return reason;
    if (separator === '{') {
      braces++;
      if (loops.at(-1) === null) loops[loops.length - 1] = braces;
    } else if (separator === '}' && braces > 0) {
      if (loops.at(-1) === braces) loops.pop();
      braces--;
    }
  }
}

// Keep JS literals opaque and index matching delimiters once. This lets later scans
// jump over nested expressions without searching for the same closing token again.
function scriptTokens(source) {
  const words = [];
  const pairs = [];
  const stack = [];
  const lineEnds = new Set();
  const scan = /\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|[\w$]+|=>|[\r\n]|\S/g;
  for (let match; (match = scan.exec(source));) {
    let word = match[0];
    if (word.startsWith('//') || word.startsWith('/*')) continue;
    if (word === '\n' || word === '\r') {
      lineEnds.add(words.length - 1);
      continue;
    }
    if (/^['"\x60]/.test(word)) {
      scan.lastIndex = quotedEnd(source, match.index);
      word = source.slice(match.index, scan.lastIndex);
    }
    const index = words.length;
    if ('([{'.includes(word)) stack.push(index);
    if (')]}'.includes(word) && stack.length) {
      const open = stack.pop();
      pairs[open] = index;
      pairs[index] = open;
    }
    words.push(word);
  }
  return { words, pairs, lineEnds };
}

function arrowName(words, pairs, arrow) {
  let params = words[arrow - 1] === ')' ? pairs[arrow - 1] : arrow - 1;
  if (words[params - 1] === 'async') params--;
  if (words[params - 1] === '=') return words[params - 2];
}

// A backward pass knows the next statement boundary and nearest call of each name.
// Mark body boundaries, then sum them so nested loops cost one lookup per timer.
function repeatedTokens({ words, pairs, lineEnds }) {
  const repeats = new Int32Array(words.length + 1);
  const nextCall = new Map();
  let boundary = words.length;
  for (let i = words.length - 1; i >= 0; i--) {
    const word = words[i];
    let loop = word === 'do';
    let name;
    if (word === ')') {
      const before = pairs[i] - 1;
      const keyword = words[before];
      const trailingWhile = keyword === 'while' && words[before - 1] === '}' &&
        words[pairs[before - 1] - 1] === 'do';
      loop = keyword === 'for' || (keyword === 'while' && !trailingWhile);
      if (words[before - 1] === 'function') name = keyword;
    } else if (word === '=>') {
      name = arrowName(words, pairs, i);
    }

    const start = i + 1;
    const end = words[start] === '{' ? pairs[start] : boundary;
    if (start < end && (loop || (name && nextCall.get(name) < end))) {
      repeats[start]++;
      repeats[end]--;
    }
    if (words[start] === '(') nextCall.set(word, i);
    if (lineEnds.has(i)) boundary = start;
    if (word === ';' || word === '}') boundary = i;
  }
  for (let i = 1; i < words.length; i++) repeats[i] += repeats[i - 1];
  return repeats;
}

// Yield only top-level arguments or array elements, with an exclusive end.
function* elements({ words, pairs }, open) {
  const end = pairs[open];
  let start = open + 1;
  for (let i = start; i < end; i++) {
    if (pairs[i] > i) i = pairs[i];
    else if (words[i] === ',') {
      yield [start, i];
      start = i + 1;
    }
  }
  if (start < end) yield [start, end];
}

function awaitedExpressions(script) {
  const { words } = script;
  const awaited = new Uint8Array(words.length + 1);
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === 'await' || (word === '(' && awaited[i])) awaited[i + 1] = 1;
    if (awaited[i] && word === 'Promise' && words[i + 1] === '.' &&
        ['all', 'allSettled'].includes(words[i + 2]) && words[i + 3] === '(' && words[i + 4] === '[') {
      for (const [item] of elements(script, i + 4)) awaited[item] = 1;
    }
  }
  return awaited;
}

// Only multiply literal integers. Unknown blocking delays remain potentially long.
function delayMs(script, open, position) {
  for (const [start, end] of elements(script, open)) {
    if (position-- > 0) continue;
    if ((end - start) % 2 !== 1) return NaN;
    let product = 1;
    for (let i = start; i < end; i += 2) {
      const factor = script.words[i];
      if (i > start && script.words[i - 1] !== '*') return NaN;
      if (!/^\d(?:_?\d)*$/.test(factor)) return NaN;
      product *= Number(factor.replaceAll('_', ''));
    }
    return product;
  }
  return NaN;
}

function shellInScript(script, index, repeated) {
  const { words, pairs } = script;
  const call = words[index + 1] === '(';
  const arg = call ? index + 2 : index + 1;
  const command = literal(words[arg]);
  if (!command || (call && ![',', ')'].includes(words[arg + 1]))) return;
  const after = (call ? pairs[index + 1] : arg) + 1;
  if (words[after] === '.' && words[after + 1] === 'timeout' && words[after + 2] === '(' &&
      delayMs(script, after + 2, 0) < WAIT_MS) return;
  const reason = shellWait(command, repeated);
  if (reason) return 'shell inside script: ' + reason;
}

function replWait(source) {
  if (typeof source !== 'string' || source.length > MAX_SOURCE_CHARS) return;
  const script = scriptTokens(source);
  const { words, pairs } = script;
  const repeats = repeatedTokens(script);
  const awaited = awaitedExpressions(script);
  const promises = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (promises.at(-1)?.end === i) promises.pop();
    if (word === 'new' && words[i + 1] === 'Promise' && words[i + 2] === '(' && pairs[i + 2]) {
      promises.push({ end: pairs[i + 2], awaited: awaited[i] });
    }
    const repeated = repeats[i] > 0;
    if (word === '$' && awaited[i]) {
      const reason = shellInScript(script, i, repeated);
      if (reason) return reason;
    }

    const open = i + 1;
    if (words[open] !== '(' || !pairs[open]) continue;
    // Function and method declarations have a body following the parameter list.
    if (words[i - 1] === 'function' || words[pairs[open] + 1] === '{') continue;
    const atomic = word === 'wait' && words[i - 1] === '.' && words[i - 2] === 'Atomics';
    if (!atomic && !['sleep', 'setInterval', 'setTimeout'].includes(word)) continue;
    if (word === 'setTimeout' && !promises.at(-1)?.awaited) continue;
    const ms = delayMs(script, open, atomic ? 3 : word === 'sleep' ? 0 : 1);
    if (word === 'setInterval' ? ms >= INTERVAL_MS : repeated || !Number.isFinite(ms) || ms >= WAIT_MS) {
      return (atomic ? 'Atomics.wait' : word) + ' polling or long delay';
    }
  }
}

function blocked(event) {
  const { hook_event_name = 'PreToolUse', tool_name: tool, tool_input: input = {} } = event;
  const now = Number(process.env.WAIT_GUARD_NOW || Date.now());
  if (hook_event_name === 'PostToolUse' || hook_event_name === 'PostToolUseFailure') {
    if (tool === 'REPL') recordScript(event, 'END', now);
    return;
  }
  if (hook_event_name !== 'PreToolUse') return;

  if (tool === 'Poll') {
    if (!scriptRunning(event, now)) return 'no script of this caller is running';
    return;
  }
  if (tool === 'REPL') {
    const reason = replWait(input.code);
    if (!reason) recordScript(event, 'START', now);
    return reason;
  }
  if (tool === 'Bash' || tool === 'PowerShell') {
    if (input.run_in_background === true) return;
  } else if (tool !== 'mcp__serena__execute_shell_command') return;
  return shellWait(input.command);
}

try {
  const reason = blocked(JSON.parse(readFileSync(0, 'utf8')));
  if (reason) process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: STOP + ' [' + reason + ']',
    },
  }));
} catch {
  // Fail open.
}
