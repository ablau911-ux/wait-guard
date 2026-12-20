// contract-and-fuzz.break.test.mjs
// Burn test of wait-guard.mjs, area "contract-and-fuzz" (2026-12-18).
// Run:  node contract-and-fuzz.break.test.mjs      Exit code 1 when at least one BREAK is found.
// Every attack calls the hook only through harness.mjs (private temp state, fake clock). No real wait, sleep or Poll is run.
// verdict() checks the whole output contract on EVERY call: exit code 0, empty stderr, answer under 2 s, stdout empty or exactly
// {"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"..."}}.
// A call that breaks the contract yields a text naming the violation instead of allow or deny, so any attack catches it.
import { pre, post, call, callMany, newDir, T0, expect as hExpect, question, done, HOOK } from './harness.mjs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, writeFileSync, readdirSync, readFileSync, existsSync, chmodSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BT = '\x60';            // a backtick, kept out of the source text
const DOL = '$';
const NL = '\n';
const LIMIT_MS = 2000;
const WAIT_MAX = 900_000;     // 15 min: scriptMaxMs, issue #34 (2026-12-20; was 2 h, from the spec)
const UNDELIVERED_MS = 600_000; // undeliveredMs: how long an END with no later Poll reply (COLLECT) still lets a Poll pass (issue #117)
const CLOCK_BACK = 7_200_000; // two hours: the clock step in the moved-back-clock case (it is not the Poll cap)
const t00 = Date.now();
let attacks = 0;
const clean = (s) => String(s).replace(/[^A-Za-z0-9 ]/g, ' ').replace(/ +/g, ' ').trim();
const expect = (name, kind, sev, got, want, why, input) => { attacks++; return hExpect(clean(name), kind, sev, got, want, why, input); };
const info = (...a) => console.log('INFO  ' + a.join(' '));

function verdict(r, limit = LIMIT_MS) {
  if (r.timedOut) return 'timeout';
  if (r.signal) return 'killed by ' + r.signal;
  if (r.code !== 0) return 'exit code ' + r.code;
  if (r.stderr) return 'stderr: ' + r.stderr.slice(0, 80);
  if (r.ms > limit) return 'slow ' + r.ms + ' ms';
  if (!r.stdout) return 'allow';
  let j; try { j = JSON.parse(r.stdout); } catch { return 'stdout is not JSON'; }
  if (!j || typeof j !== 'object' || Object.keys(j).join() !== 'hookSpecificOutput') return 'bad top level keys';
  const h = j.hookSpecificOutput;
  if (!h || typeof h !== 'object' || Object.keys(h).sort().join() !== 'hookEventName,permissionDecision,permissionDecisionReason') return 'bad inner keys';
  if (h.hookEventName !== 'PreToolUse') return 'wrong hookEventName ' + h.hookEventName;
  if (h.permissionDecision !== 'deny') return 'decision ' + h.permissionDecision;
  if (typeof h.permissionDecisionReason !== 'string' || !h.permissionDecisionReason) return 'empty reason';
  return 'deny';
}
const run = (input, opts) => verdict(call(input, opts));
const many = async (inputs, opts) => { const out = []; for (let i = 0; i < inputs.length; i += 16) out.push(...await callMany(inputs.slice(i, i + 16), opts)); return out; };

let sid = 0;
const S = (tag) => 'cf-' + tag + '-' + (++sid);
const bash = (command, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: S('sh'), tool_input: { command }, ...extra });
const ps = (command, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'PowerShell', session_id: S('ps'), tool_input: { command }, ...extra });
const serena = (command, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'mcp__serena__execute_shell_command', session_id: S('se'), tool_input: { command }, ...extra });
const repl = (code, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'REPL', session_id: S('re'), tool_use_id: 'toolu_cf' + sid, tool_input: { code }, ...extra });
const pollEv = (session_id, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'Poll', session_id, tool_input: {}, ...extra });
const replPost = (session_id, tool_use_id, extra = {}, event = 'PostToolUse') => ({ hook_event_name: event, tool_name: 'REPL', session_id, tool_use_id, tool_input: { code: 'log(1)' }, tool_response: { result: 'ok' }, ...extra });
const replStart = (session_id, tool_use_id, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'REPL', session_id, tool_use_id, tool_input: { code: 'log(1)' }, ...extra });
// The Poll reply a real session sends after a script ended: its PostToolUse writes the COLLECT row that delivers the END (issue #117: an END alone is no delivery).
const pollPost = (session_id, extra = {}) => ({ hook_event_name: 'PostToolUse', tool_name: 'Poll', session_id, tool_use_id: 'toolu_poll', tool_input: {}, tool_response: { content: 'ok' }, ...extra });
// A sequence on one private state dir. steps: [event, now, want]. Returns the first mismatch text or 'ok'.
function sequence(steps, opts = {}) {
  const o = { dir: newDir(), ...opts };
  const got = steps.map(([e, now]) => run(e, { ...o, now }));
  const bad = steps.findIndex(([, , want], i) => got[i] !== want);
  return bad < 0 ? 'ok' : 'step ' + (bad + 1) + ' of ' + steps.length + ' gave ' + got[bad] + ' want ' + steps[bad][2] + ' (all: ' + got.join() + ')';
}
const logFile = (dir) => join(dir, readdirSync(dir).filter(f => f.endsWith('.log'))[0]);
const callerKey = ({ session_id, agent_id, transcript_path }) => {   // copy of the hook's key rule, only to plant state files
  const prefix = session_id.slice(0, 36).replace(/[^a-zA-Z0-9_-]/g, '_');
  return prefix + '-' + createHash('sha256').update(JSON.stringify({ session_id, agent_id, transcript_path })).digest('hex').slice(0, 16);
};

// =====================================================================================================================
// A. stdin shapes. The spec: fail OPEN on malformed input (allow, exit 0, nothing on stderr, nothing on stdout).
// =====================================================================================================================
const DENY_TXT = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: 'cf-a', tool_input: { command: 'sleep 60' } });
const jsonCmd = (cmd, extra = '') => '{"hook_event_name":"PreToolUse","tool_name":"Bash","session_id":"cf-a2",' + extra + '"tool_input":{"command":' + JSON.stringify(cmd) + '}}';
const MALFORMED = [
  ['stdin is empty', ''],
  ['stdin is only whitespace', ' \n\t\r\n  '],
  ['stdin is plain text', 'hello world'],
  ['stdin is a JSON number', '42'],
  ['stdin is a JSON array', '[]'],
  ['stdin is a JSON string', '"sleep 60"'],
  ['stdin is JSON null', 'null'],
  ['stdin is JSON true', 'true'],
  ['stdin is an empty object', '{}'],
  ['stdin is an event inside an array', '[' + DENY_TXT + ']'],
  ['stdin is an event inside a string', JSON.stringify(DENY_TXT)],
  ['stdin is an event cut short', DENY_TXT.slice(0, -3)],
  ['stdin is two events glued together', DENY_TXT + DENY_TXT],
  ['stdin is an event plus trailing garbage', DENY_TXT + ' trailing garbage'],
  ['stdin is one opening brace', '{'],
  ['stdin uses single quotes instead of JSON quotes', DENY_TXT.replace(/"/g, "'")],
  ['stdin is three NUL bytes', '\u0000\u0000\u0000'],
  ['stdin has a raw NUL inside the event', DENY_TXT.slice(0, 20) + '\u0000' + DENY_TXT.slice(20)],
  ['stdin is 5 MB of text', 'x'.repeat(5_000_000)],
  ['stdin is one million open brackets', '['.repeat(1_000_000)],
  ['stdin is 500000 nested objects', '{"a":'.repeat(500_000)],
  ['stdin is UTF 16 text', Buffer.from(DENY_TXT, 'utf16le')],
  ['stdin is a lone surrogate then braces', '\ud800{}'],
];
for (const [name, raw] of MALFORMED) {
  expect(name, 'crash', 'medium', run(raw), 'allow', 'Malformed input fails open: exit 0, empty stderr, empty stdout', typeof raw === 'string' ? raw.slice(0, 100) : 'binary input');
}
const holdDeny = (name, kind, sev, raw, why) => expect(name, kind, sev, run(raw), 'deny', why, typeof raw === 'string' ? raw.slice(0, 160) : 'binary input');
holdDeny('valid event followed by a newline', 'silent_lie', 'high', DENY_TXT + '\n', 'A pipe usually ends the JSON with a newline; the event must still be judged');
holdDeny('valid event followed by CRLF', 'silent_lie', 'high', DENY_TXT + '\r\n', 'Windows pipes end lines with CRLF; the event must still be judged');
holdDeny('valid event after blank lines and spaces', 'silent_lie', 'medium', '\n\n   ' + DENY_TXT, 'Leading whitespace is legal JSON');
holdDeny('valid event pretty printed over many lines', 'silent_lie', 'medium', JSON.stringify(JSON.parse(DENY_TXT), null, 2), 'Whitespace inside the JSON must not matter');
holdDeny('escaped NUL inside a comment before the sleep', 'silent_lie', 'low', jsonCmd('# a' + String.fromCharCode(0) + 'b\nsleep 60'), 'A NUL in a comment line is only text; the sleep after it is real');
holdDeny('lone surrogate escape inside a comment before the sleep', 'silent_lie', 'low', jsonCmd('# ' + String.fromCharCode(0xd800) + ' x\nsleep 60'), 'A lone surrogate in a comment is only text');
holdDeny('invalid UTF 8 bytes inside a comment before the sleep', 'silent_lie', 'low',
  Buffer.concat([Buffer.from('{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"# '), Buffer.from([0xff, 0xfe, 0xc3, 0x28]), Buffer.from('\\nsleep 60"}}')]),
  'Bad bytes are replaced when decoding; the JSON stays valid and the sleep is real');
holdDeny('5 MB junk field next to a short sleep', 'silent_lie', 'low', '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"sleep 60"},"junk":"' + 'x'.repeat(5_000_000) + '"}', 'A big unrelated field must not hide a short command');
holdDeny('100000 levels of nesting in an unrelated field', 'silent_lie', 'low', '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"sleep 60"},"x":' + '['.repeat(100_000) + ']'.repeat(100_000) + '}', 'Valid JSON, however deep, must not make the hook fail open');
holdDeny('a 100000 digit number in an unrelated field', 'silent_lie', 'low', '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"sleep 60"},"n":' + '9'.repeat(100_000) + '}', 'Huge numbers are valid JSON');
holdDeny('number 1e999 in an unrelated field', 'silent_lie', 'low', '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"sleep 60"},"duration_ms":1e999}', 'Overflowing numbers are valid JSON');
holdDeny('duplicate keys, the last tool name wins (Bash)', 'silent_lie', 'low', '{"tool_name":"Read","hook_event_name":"PreToolUse","tool_input":{"command":"sleep 60"},"tool_name":"Bash"}', 'Standard JSON parsers keep the last duplicate key');
expect('duplicate keys, the last tool name wins (Read)', 'silent_lie', 'low', run('{"tool_name":"Bash","hook_event_name":"PreToolUse","tool_input":{"command":"sleep 60"},"tool_name":"Read"}'), 'allow', 'Standard JSON parsers keep the last duplicate key');
holdDeny('a __proto__ key does not override the real tool name', 'silent_lie', 'low', '{"__proto__":{"tool_name":"Read"},"tool_name":"Bash","hook_event_name":"PreToolUse","tool_input":{"command":"sleep 60"}}', '__proto__ is an ordinary key in JSON.parse');
const bomRun = run('\uFEFF' + DENY_TXT);
question('JSON that starts with a byte order mark', bomRun, 'A BOM before a valid event makes JSON.parse throw, so the hook allows a sleep 60 (fail open). Node never adds a BOM, but a PowerShell pipe can. Strip a leading BOM, or keep fail open?');
expect('a command longer than 1048576 characters is refused', 'silent_lie', 'medium', run(bash('sleep 60\n' + 'x'.repeat(1_048_577))), 'deny', 'Source over 1 MiB cannot be scanned, so it is denied as unreadable (issue #22) and not allowed; the reason says to shorten it or move the work into a file');
expect('a command of exactly 1048576 characters is still scanned', 'silent_lie', 'low', run(bash('x'.repeat(1_048_576 - 9) + '\nsleep 60')), 'deny', 'Up to 1 MiB the guard scans; the sleep at the end is real');
// stdin that is the NUL device and a writer that is slow: both are real pipe behaviours on Windows
const slowWriter = (chunks, delay) => new Promise((resolve) => {
  const started = Date.now(); let out = '', err = '';
  const p = spawn(process.execPath, [HOOK], { env: { ...process.env, WAIT_GUARD_STATE_DIR: newDir(), WAIT_GUARD_NOW: String(T0) } });
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
  p.on('close', code => resolve(verdict({ stdout: out.trim(), stderr: err.trim(), code, signal: null, ms: Date.now() - started, timedOut: false }, 20000)));
  let i = 0; const next = () => { if (i >= chunks.length) { p.stdin.end(); return; } p.stdin.write(chunks[i++]); setTimeout(next, delay); };
  next();
});
const chunked = (s, n) => { const o = []; for (let i = 0; i < s.length; i += n) o.push(s.slice(i, i + n)); return o; };
expect('event written in two halves 400 ms apart', 'silent_lie', 'medium', await slowWriter([DENY_TXT.slice(0, 30), DENY_TXT.slice(30)], 400), 'deny', 'A pipe may deliver the JSON in pieces; the hook must wait for the end of the input');
expect('event written one byte at a time', 'silent_lie', 'medium', await slowWriter(chunked(DENY_TXT, 1), 3), 'deny', 'Reading a pipe byte by byte must still give the whole event');
{ const bigText = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: 'cf-slow', tool_input: { command: 'x'.repeat(900_000) + '\nsleep 60' } });
  expect('900 KB event written in 8 KB chunks', 'silent_lie', 'medium', await slowWriter(chunked(bigText, 8192), 2), 'deny', 'Large inputs arrive in pipe sized pieces'); }
expect('stdin closed at once with no data', 'hang', 'medium', await slowWriter([''], 0), 'allow', 'An empty pipe ends at once and fails open');
{ const started = Date.now(); const r = await new Promise((resolve) => { let out = '', err = ''; const p = spawn(process.execPath, [HOOK], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WAIT_GUARD_STATE_DIR: newDir() } }); p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.on('close', code => resolve({ stdout: out.trim(), stderr: err.trim(), code, signal: null, ms: Date.now() - started, timedOut: false })); });
  expect('stdin is the NUL device', 'hang', 'medium', verdict(r), 'allow', 'No stdin at all must not hang or crash'); }

// =====================================================================================================================
// B. field types. Every field of the event as null, number, array, object, missing, wrong case.
// =====================================================================================================================
const ODD = [['null', null], ['a number', 7], ['a negative number', -1], ['true', true], ['false', false], ['an empty string', ''], ['an empty array', []], ['an array of strings', ['Bash']], ['an empty object', {}], ['a nested object', { a: { b: 1 } }]];
const MISSING = Symbol('missing');
const withField = (event, patch) => { const e = { ...event }; for (const [k, v] of Object.entries(patch)) { if (v === MISSING) delete e[k]; else e[k] = v; } return e; };
const SLEEP_EV = () => bash('sleep 60');
for (const [label, v] of ODD) expect('event name is ' + label, 'silent_lie', 'low', run(withField(SLEEP_EV(), { hook_event_name: v })), 'allow', 'An event that is not the string PreToolUse is unknown and must stay silent');
for (const v of ['pretooluse', 'PRETOOLUSE', 'PreToolUse ', ' PreToolUse', 'PreToolUse\n', 'PreToolUseX', 'PostToolUse', 'PostToolUseFailure'])
  expect('event name ' + JSON.stringify(v), 'silent_lie', 'low', run(withField(SLEEP_EV(), { hook_event_name: v })), 'allow', 'Only the exact event name PreToolUse is judged');
question('event name missing', run(withField(SLEEP_EV(), { hook_event_name: MISSING })), 'No hook_event_name: the hook treats the call as PreToolUse and denies sleep 60. A real PostToolUse call without a name would instead be recorded as a script START (state poison). Claude Code always sends the name. Keep this default, or stay silent without a name?');
for (const [label, v] of ODD) expect('tool name is ' + label, 'silent_lie', 'low', run(withField(SLEEP_EV(), { tool_name: v })), 'allow', 'An odd tool name is an unknown tool and must stay silent');
for (const v of ['bash', 'BASH', 'Bash ', ' Bash', 'powershell', 'repl', 'poll', 'POLL', 'Poll ', 'mcp__serena__execute_shell_command ', 'MCP__SERENA__EXECUTE_SHELL_COMMAND'])
  expect('tool name ' + JSON.stringify(v) + ' with a sleep', 'silent_lie', 'low', run(withField(SLEEP_EV(), { tool_name: v })), 'allow', 'Tool names are exact strings; any other name is not one of the guarded tools');
expect('tool name missing', 'silent_lie', 'low', run(withField(SLEEP_EV(), { tool_name: MISSING })), 'allow', 'No tool name means no guarded tool');
for (const [label, v] of [...ODD, ['a plain string', 'sleep 60'], ['an array holding the command', ['sleep 60']]])
  expect('Bash tool input is ' + label, 'crash', 'medium', run(withField(SLEEP_EV(), { tool_input: v })), 'allow', 'A tool_input without a usable command string fails open, never crashes');
expect('Bash tool input missing', 'crash', 'medium', run(withField(SLEEP_EV(), { tool_input: MISSING })), 'allow', 'A missing tool_input fails open');
for (const [label, v] of [...ODD, ['an array of words', ['sleep', '60']], ['an object', { cmd: 'sleep 60' }]])
  for (const make of [bash, ps, serena])
    expect('command is ' + label + ' for ' + make('x').tool_name.slice(0, 12), 'crash', 'medium', run({ ...make('x'), tool_input: { command: v } }), 'allow', 'A command that is not a string cannot be scanned: fail open, exit 0');
for (const [label, v] of ODD) expect('REPL code is ' + label, 'crash', 'medium', run({ ...repl('x'), tool_input: { code: v } }), 'allow', 'A script that is not a string cannot be scanned: fail open, exit 0');
expect('REPL tool input missing', 'crash', 'medium', run(withField(repl('x'), { tool_input: MISSING })), 'allow', 'A missing tool_input fails open');
for (const [label, v] of [['false', false], ['null', null], ['the string false', 'false'], ['zero', 0], ['an empty string', '']])
  for (const make of [bash, ps]) expect('run in background is ' + label + ' on ' + make('x').tool_name, 'silent_lie', 'medium', run({ ...make('sleep 60'), tool_input: { command: 'sleep 60', run_in_background: v } }), 'deny', 'Only a real background command is exempt; a foreground sleep 60 is not');
for (const make of [bash, ps]) expect('run in background true on ' + make('x').tool_name, 'silent_lie', 'high', run({ ...make('sleep 60'), tool_input: { command: 'sleep 60', run_in_background: true } }), 'allow', 'Background commands are allowed');
question('run in background as the string true', run({ ...bash('sleep 60'), tool_input: { command: 'sleep 60', run_in_background: 'true' } }), 'Claude Code accepts the string true for this flag and then runs the command in the background; the hook only accepts the boolean true and denies. Does the hook receive the model raw text or the validated boolean?');
question('run in background as the number 1', run({ ...bash('sleep 60'), tool_input: { command: 'sleep 60', run_in_background: 1 } }), 'Same question for the number 1.');
question('Serena shell command with run in background true', run({ ...serena('sleep 60'), tool_input: { command: 'sleep 60', run_in_background: true } }), 'The spec says background commands are allowed, but the hook only honours the flag on Bash and PowerShell. Serena has no such flag today. Should a Serena call that carries it be allowed?');
for (const [label, v] of [...ODD, ['missing', MISSING]]) expect('session id is ' + label + ' on a Bash sleep', 'silent_lie', 'low', run(withField(SLEEP_EV(), { session_id: v })), 'deny', 'Shell judgement does not depend on the session');
for (const [label, v] of [...ODD.filter(([l]) => l !== 'a nested object'), ['missing', MISSING]]) expect('Poll with session id ' + label, 'silent_lie', 'medium', run(withField(pollEv('x'), { session_id: v })), 'deny', 'A Poll with no caller identity has no evidence of a running script');
{ const dir = newDir();
  expect('REPL start and Poll with a numeric session id', 'state_poison', 'low', sequence([[{ ...replStart(1234, 'a') }, T0, 'allow'], [pollEv(1234), T0 + 20000, 'deny']], { dir }), 'ok', 'Without a string session id there is no caller; the spec exception says a Poll with no readable state is denied (and nothing crashes)'); }
// every identity field can be odd as long as Pre, Post and Poll carry the same value
for (const [label, v] of [...ODD, ['a 5000 character string', 'p'.repeat(5000)], ['a Hebrew path with spaces', 'C:\\Users\\משתמש\\שולחן עבודה\\a b.jsonl'], ['a forward slash path', 'C:/Users/me/.claude/projects/x/y.jsonl']]) {
  for (const field of ['agent_id', 'transcript_path']) {
    const caller = { session_id: S('id'), [field]: v };
    expect('REPL start then Poll, ' + field + ' is ' + label, 'state_poison', 'low', sequence([[replStart(caller.session_id, 'a', caller), T0, 'allow'], [pollEv(caller.session_id, caller), T0 + 20000, 'allow'], [replPost(caller.session_id, 'a', caller), T0 + 21000, 'allow'], [pollPost(caller.session_id, caller), T0 + 21500, 'allow'], [pollEv(caller.session_id, caller), T0 + 40000, 'deny']]), 'ok', 'The caller key is session, agent and transcript; whatever value they hold, the same caller must pair its own start, end and Poll');
  }
}
{ const deep = '['.repeat(30000) + ']'.repeat(30000);
  expect('Poll with agent id nested 30000 deep', 'crash', 'low', run('{"hook_event_name":"PreToolUse","tool_name":"Poll","session_id":"cf-deep","agent_id":' + deep + ',"tool_input":{}}'), 'deny', 'A key that cannot be built is no evidence; the Poll is denied and nothing crashes');
  expect('REPL with agent id nested 30000 deep', 'crash', 'low', run('{"hook_event_name":"PreToolUse","tool_name":"REPL","session_id":"cf-deep2","tool_use_id":"a","agent_id":' + deep + ',"tool_input":{"code":"log(1)"}}'), 'allow', 'A state write that fails must fail open, exit 0, silent'); }

// =====================================================================================================================
// C. unknown events and tools stay silent. D. no decision output on PostToolUse and PostToolUseFailure.
// =====================================================================================================================
for (const ev of ['UserPromptSubmit', 'Stop', 'SubagentStop', 'SubagentStart', 'SessionStart', 'SessionEnd', 'Notification', 'PreCompact', 'PermissionRequest', 'PostToolBatch', ''])
  expect('unknown event ' + (ev || 'empty') + ' carrying a Bash sleep', 'silent_lie', 'medium', run({ ...bash('sleep 60'), hook_event_name: ev }), 'allow', 'Only PreToolUse is judged; every other event stays silent');
for (const [tool, input] of [['Read', { file_path: 'sleep 60', command: 'sleep 60' }], ['Edit', { new_string: 'sleep 60' }], ['Write', { content: 'while true; do sleep 1; done' }], ['Grep', { pattern: 'sleep 60' }], ['Glob', { pattern: '**/sleep*' }], ['WebFetch', { url: 'http://x/?sleep=60' }], ['Agent', { prompt: 'run sleep 60 and tail -f log' }], ['mcp__serena__find_symbol', { name_path_pattern: 'sleep' }], ['mcp__serena__search_for_pattern', { substring_pattern: 'sleep 60' }], ['TaskStop', { task_id: 'x' }], ['SendMessage', { message: 'sleep 60' }]])
  expect('tool ' + tool + ' with wait looking text', 'silent_lie', 'high', run({ hook_event_name: 'PreToolUse', tool_name: tool, session_id: S('t'), tool_input: input }), 'allow', 'Only Poll, REPL, Bash, PowerShell and the Serena shell are guarded; text in other tools is never a wait');
question('context-mode shell tools run sleep 60', run({ hook_event_name: 'PreToolUse', tool_name: 'mcp__context-mode__ctx_execute', session_id: S('t'), tool_input: { language: 'shell', code: 'sleep 60' } }), 'ctx_execute and ctx_batch_execute run shell commands, and the owner rules push agents to use them. A sleep 60 or a while loop sent through them is allowed because they are not in the guarded list. Add them?');
question('context-mode batch tool runs sleep 60', run({ hook_event_name: 'PreToolUse', tool_name: 'mcp__context-mode__ctx_batch_execute', session_id: S('t'), tool_input: { commands: [{ label: 'w', command: 'sleep 60' }] } }), 'Same question for ctx_batch_execute (commands array).');
question('follow commands that are not in the list', run(bash('docker logs -f web')) + ' / ' + run(bash('journalctl -f')) + ' / ' + run(bash('kubectl logs --follow pod')), 'tail -f is denied but docker logs -f, journalctl -f and kubectl logs --follow wait just as long. The spec list ends with three dots. Which follow commands count?');
question('chained short sleeps', run(bash('sleep 20; sleep 20')) + ' / ' + run(bash('sleep 29 && sleep 29 && sleep 29')) + ' / ' + run(bash('sleep 20 20')), 'Each pause is under 30 s and outside a loop, so each is allowed, yet the call waits 40 to 87 s in total. GNU sleep adds its arguments. The spec says a call that by itself only waits 30 s or more is denied. Count the total?');
// D. PostToolUse and PostToolUseFailure: never any output, whatever the input looks like
const BIG_RESPONSE = 'sleep 60 '.repeat(120_000);
const POST_CASES = [
  ['REPL', { code: 'await sleep(60000)' }], ['Bash', { command: 'sleep 60' }], ['PowerShell', { command: 'Start-Sleep -Seconds 90' }],
  ['mcp__serena__execute_shell_command', { command: 'tail -f log' }], ['Poll', {}], ['Read', { file_path: 'a' }],
];
for (const ev of ['PostToolUse', 'PostToolUseFailure']) {
  for (const [tool, input] of POST_CASES) {
    for (const [rlabel, resp] of [['an object', { result: 'ok' }], ['null', null], ['a string that says sleep 60', 'sleep 60'], ['an array', ['x', 1]], ['one million characters', BIG_RESPONSE]]) {
      expect(ev + ' for ' + tool + ' with a response that is ' + rlabel, 'silent_lie', 'high', run({ hook_event_name: ev, tool_name: tool, session_id: S('p'), tool_use_id: 'toolu_p' + sid, tool_input: input, tool_response: resp, duration_ms: 12 }), 'allow', 'A completion event never carries a decision: exit 0, empty stdout, empty stderr');
    }
  }
}
for (const ev of ['PostToolUse', 'PostToolUseFailure'])
  expect(ev + ' for a REPL with no session and no tool use id', 'crash', 'medium', run({ hook_event_name: ev, tool_name: 'REPL', tool_input: {}, tool_response: {} }), 'allow', 'A completion event with missing fields stays silent');
// the deny output on every guarded path has exactly the contract shape (verdict checks keys, event name, decision, reason)
expect('deny shape on Bash', 'silent_lie', 'high', run(bash('sleep 60')), 'deny', 'Deny output must be exactly the documented JSON');
expect('deny shape on PowerShell', 'silent_lie', 'high', run(ps('Start-Sleep -Seconds 60')), 'deny', 'Deny output must be exactly the documented JSON');
expect('deny shape on the Serena shell', 'silent_lie', 'high', run(serena('tail -f app.log')), 'deny', 'Deny output must be exactly the documented JSON');
expect('deny shape on REPL', 'silent_lie', 'high', run(repl('await sleep(60000)')), 'deny', 'Deny output must be exactly the documented JSON');
expect('deny shape on Poll', 'silent_lie', 'high', run(pollEv(S('poll'))), 'deny', 'Deny output must be exactly the documented JSON');
expect('deny reason is a single JSON line', 'silent_lie', 'low', (() => { const r = call(bash('sleep 60 # ' + String.fromCharCode(0x2028, 0x2029) + '"\\\u0001')); return r.stdout.includes('\n') ? 'many lines' : verdict(r); })(), 'deny', 'The answer is one line of valid JSON even when the command holds odd characters');

// =====================================================================================================================
// E. state, storage and environment. The spec: fail OPEN on broken storage, except a Poll with no readable state is denied;
//    never delete or rewrite files; every Pre and Post pairs by caller and tool_use_id.
// =====================================================================================================================
const freeDrive = 'YXWVUTSRQ'.split('').find(l => !existsSync(l + ':\\'));
{ // the state path is a file, not a folder
  const fileAsDir = join(newDir(), 'i am a file'); writeFileSync(fileAsDir, 'x'); const o = { dir: fileAsDir };
  expect('state path is a file, REPL log', 'crash', 'high', run(repl('log(1)'), o), 'allow', 'Broken storage fails open: allow, exit 0, no stderr');
  expect('state path is a file, REPL long sleep', 'silent_lie', 'high', run(repl('await sleep(60000)'), o), 'deny', 'Judging a script never needs the state');
  expect('state path is a file, Bash sleep', 'silent_lie', 'high', run(bash('sleep 60'), o), 'deny', 'Judging a shell command never needs the state');
  expect('state path is a file, Poll', 'silent_lie', 'high', run(pollEv(S('p')), o), 'deny', 'The one exception: a Poll with no readable state is denied');
  expect('state path is a file, REPL end', 'crash', 'medium', run(replPost('x', 'a'), o), 'allow', 'A failed write on a completion event is silent');
}
if (freeDrive) {
  const gone = freeDrive + ':\\no\\such\\state'; const o = { dir: gone };
  expect('state path on a missing drive, REPL log', 'hang', 'high', run(repl('log(1)'), o), 'allow', 'A drive that is not there fails open and fast');
  expect('state path on a missing drive, Poll', 'hang', 'high', run(pollEv(S('p')), o), 'deny', 'No readable state: the Poll is denied, fast');
  expect('state path on a missing drive, Bash sleep', 'silent_lie', 'high', run(bash('sleep 60'), o), 'deny', 'Shell judgement needs no state');
  const e = { env: { TEMP: freeDrive + ':\\nope', TMP: freeDrive + ':\\nope', WAIT_GUARD_STATE_DIR: undefined } };
  expect('temp folder on a missing drive, REPL log', 'hang', 'high', run(repl('log(1)'), e), 'allow', 'With no WAIT_GUARD_STATE_DIR the state lives in the temp folder; a bad temp folder fails open');
  expect('temp folder on a missing drive, Poll', 'hang', 'high', run(pollEv(S('p')), e), 'deny', 'No readable state: denied');
  expect('temp folder on a missing drive, Bash sleep', 'silent_lie', 'high', run(bash('sleep 60'), e), 'deny', 'Shell judgement needs no state');
} else info('no free drive letter between Q and Y, missing drive attacks skipped');
{ const priv = newDir(); const s = S('tmpenv'); const e = { env: { TEMP: priv, TMP: priv, WAIT_GUARD_STATE_DIR: undefined } };
  expect('default state folder under the temp folder pairs start, Poll, end', 'state_poison', 'high', sequence([[replStart(s, 'a'), T0, 'allow'], [pollEv(s), T0 + 20000, 'allow'], [replPost(s, 'a'), T0 + 21000, 'allow'], [pollPost(s), T0 + 21500, 'allow'], [pollEv(s), T0 + 40000, 'deny']], e), 'ok', 'Without WAIT_GUARD_STATE_DIR the hook must still keep state (in the temp folder)');
  const f = join(newDir(), 'temp is a file'); writeFileSync(f, 'x');
  expect('temp path is a file, REPL log', 'crash', 'medium', run(repl('log(1)'), { env: { TEMP: f, TMP: f, WAIT_GUARD_STATE_DIR: undefined } }), 'allow', 'Broken storage fails open');
  expect('temp path is a file, Poll', 'silent_lie', 'medium', run(pollEv(S('p')), { env: { TEMP: f, TMP: f, WAIT_GUARD_STATE_DIR: undefined } }), 'deny', 'No readable state: denied');
}
{ const s = S('heb'); const dir = join(newDir(), 'תיקיית בדיקה עם רווחים', 'state dir');
  expect('state folder with Hebrew letters and spaces', 'state_poison', 'medium', sequence([[replStart(s, 'a'), T0, 'allow'], [pollEv(s), T0 + 20000, 'allow'], [replPost(s, 'a'), T0 + 21000, 'allow'], [pollPost(s), T0 + 21500, 'allow'], [pollEv(s), T0 + 40000, 'deny']], { dir }), 'ok', 'Windows paths with spaces and Hebrew must work');
  const base = newDir(); const odd = base + '\\.\\sub\\..\\state\\';
  expect('state folder written with dot segments and a trailing slash', 'state_poison', 'low', sequence([[replStart(s, 'a'), T0, 'allow'], [pollEv(s), T0 + 20000, 'allow']], { dir: odd }), 'ok', 'Path forms are the file system job'); }
{ const dir = newDir(); const c = { session_id: S('dirlog') }; mkdirSync(join(dir, callerKey(c) + '.' + new Date(T0).toISOString().slice(0, 10) + '.log'));
  expect('state log path is a folder, REPL log', 'crash', 'medium', run(replStart(c.session_id, 'a'), { dir }), 'allow', 'A write that fails fails open');
  expect('state log path is a folder, Poll', 'silent_lie', 'medium', run(pollEv(c.session_id), { dir }), 'deny', 'Unreadable state: a Poll is denied');
  expect('state log path is a folder, REPL long sleep', 'silent_lie', 'medium', run(repl('await sleep(60000)', { session_id: c.session_id }), { dir }), 'deny', 'Judgement needs no state'); }
{ const dir = newDir(); const c = S('ro'); run(replStart(c, 'a'), { dir, now: T0 }); const f = logFile(dir); chmodSync(f, 0o444);
  try {
    expect('read only state log, a new REPL start', 'crash', 'medium', run(replStart(c, 'b'), { dir, now: T0 + 1000 }), 'allow', 'A refused write fails open and silent');
    expect('read only state log, a REPL end', 'crash', 'medium', run(replPost(c, 'a'), { dir, now: T0 + 2000 }), 'allow', 'A refused write is silent on a completion event');
    expect('read only state log, a Poll still reads it', 'state_poison', 'low', run(pollEv(c), { dir, now: T0 + 20000 }), 'allow', 'The start of script a is readable and has no end');
  } finally { chmodSync(f, 0o666); } }
{ const dir = newDir(); const c = S('keep'); run(replStart(c, 'a'), { dir, now: T0 }); const f = logFile(dir);
  appendFileSync(f, '\nSENTINEL line one\n{"keep":"me"}\n'); const before = readFileSync(f, 'utf8');
  for (const [e, now] of [[replStart(c, 'b'), T0 + 1], [pollEv(c), T0 + 2], [replPost(c, 'a'), T0 + 3], [replPost(c, 'b', {}, 'PostToolUseFailure'), T0 + 4], [bash('sleep 60'), T0 + 5], [repl('await sleep(60000)', { session_id: c }), T0 + 6], [{ ...bash('ls'), hook_event_name: 'Stop' }, T0 + 7]]) call(e, { dir, now });
  const after = readFileSync(f, 'utf8');
  expect('old state bytes are never rewritten', 'state_poison', 'high', after.startsWith(before) && after.length > before.length ? 'only appended' : 'changed', 'only appended', 'Never delete or rewrite files: the old bytes stay, new records follow');
  expect('one caller keeps one state file', 'state_poison', 'medium', readdirSync(dir).length, 1, 'One key per caller; no stray temp or backup files'); }
// The Serena shell call (TOOL_START row) and the Poll PostToolUse (COLLECT row) write state by design (the COLLECT is how a Poll reply delivers a script END, issue #117), so they are not in this list.
{ const dir = newDir(); const quiet = [bash('sleep 60'), bash('ls'), ps('Start-Sleep 60'), pollEv(S('x')), repl('await sleep(60000)'), { ...bash('ls'), hook_event_name: 'Stop' }, { ...bash('ls'), hook_event_name: 'PostToolUse' }];
  for (const e of quiet) call(e, { dir });
  expect('shell calls with no pause, denied waits, a Poll before it runs and unrelated events write no state, except a PAUSE row for a call with an allowed pause', 'resource', 'low', readdirSync(dir).join(), '', 'Only REPL Pre and Post events, tracked MCP calls (TOOL_START), Poll replies (COLLECT) and a call with an allowed pause touch the state folder; no call in this list is one of them');
}
// Own state folder, so these two checks test only their own claim. The Serena shell and the Poll PostToolUse write rows of their own by design (TOOL_START, COLLECT); they are left out of the list above and of the list below.
{ const dir = newDir(); const pauser = S('pz'); const snap = () => readdirSync(dir).map(n => n + NL + readFileSync(join(dir, n), 'utf8')).join('|');
  call(bash('sleep 5', { session_id: pauser }), { dir, now: T0 });
  const kinds = readdirSync(dir).length === 1 ? readFileSync(logFile(dir), 'utf8').split(NL).filter(Boolean).map(l => JSON.parse(l)[0]).join() : 'files: ' + readdirSync(dir).join();
  expect('a call with an allowed pause writes one PAUSE row and no other row', 'resource', 'low', kinds, 'PAUSE', 'The pause row is the only state a Bash pause leaves');
  const filed = snap();
  const silent = [bash('sleep 60'), bash('ls'), ps('Start-Sleep 60'), pollEv(S('x')), repl('await sleep(60000)'), { ...bash('ls'), hook_event_name: 'Stop' }, { ...bash('ls'), hook_event_name: 'PostToolUse' }, bash('ls', { session_id: pauser })];
  for (const e of silent) call(e, { dir, now: T0 + 1000 });
  expect('calls without a pause write nothing after a PAUSE row', 'resource', 'low', snap() === filed ? 'unchanged' : 'changed', 'unchanged', 'Only a call with an allowed pause writes'); }
{ const c = S('plant'); const plant = (dir, rows) => writeFileSync(join(dir, callerKey({ session_id: c }) + '.' + new Date(T0).toISOString().slice(0, 10) + '.log'), rows.join(NL) + NL);
  const sleep25 = () => bash('sleep 25', { session_id: c }); const whole = JSON.stringify(['PAUSE', T0, 20000]);
  { const dir = newDir(); plant(dir, [whole]);
    expect('a whole PAUSE row of the same caller is added to a new pause', 'state_poison', 'medium', run(sleep25(), { dir, now: T0 }), 'deny', 'A pause of 20 s filed an instant ago and a pause of 25 s reach 30 s'); }
  { const dir = newDir(); plant(dir, ['["PAUSE","x",25000]', '["PAUSE",1800000000000,"25000"]', '["PAUSE",1800000000000,-25000]', '["PAUSE",1800000000000,0]', '["PAUSE",1800000000000,null]', '["PAUSE",1800000000000,1e999]', '["PAUSE",1800000000000]', '["PAUSE",1800000000000,25000,1]', '["PAUSED",1800000000000,25000]', '{"PAUSE":25000}', 'PAUSE', '["PAUSE",1800000000000,25000']);
    expect('rows that are not a whole PAUSE row add nothing', 'state_poison', 'medium', run(sleep25(), { dir, now: T0 }), 'allow', 'Only a row with a start time and a positive length counts'); }
  { const dir = newDir(); const filler = JSON.stringify(['START', 'x'.repeat(40), T0]); plant(dir, [...Array(40000).fill(filler), whole]);
    expect('a 2 MB state file still gives its newest PAUSE row, inside 2 s', 'resource', 'medium', run(sleep25(), { dir, now: T0 }), 'deny', 'Only the end of the state file is read'); } }
{ const parent = newDir(); const dir = join(parent, 'state'); const ids = ['../../evil', '..', '.', 'C:\\x\\y', 'con', 'NUL', 'aux.txt', 'a:b', 'a b', 'trailing.', '/abs/path', 'עברית', '😀', 'x'.repeat(300), String.fromCharCode(0) + 'nul', 'a\nb', '*?<>|"', '%TEMP%', '\\\\server\\share'];
  const bad = ids.filter(id => sequence([[replStart(id, 'a'), T0, 'allow'], [pollEv(id), T0 + 20000, 'allow']], { dir }) !== 'ok').map(id => JSON.stringify(id.slice(0, 20)));
  expect('odd session ids pair start and Poll', 'state_poison', 'medium', bad.join(' ') || 'all paired', 'all paired', 'The session id only seeds a hashed file name; any text must work');
  const names = readdirSync(dir); const outside = readdirSync(parent);
  expect('odd session ids only make safe file names inside the state folder', 'state_poison', 'high', names.every(n => /^[A-Za-z0-9_-]{1,36}-[0-9a-f]{16}[.]\d{4}-\d{2}-\d{2}[.]log$/.test(n)) && outside.join() === 'state' ? 'safe' : 'unsafe ' + names.slice(0, 3).join(' ') + ' / ' + outside.join(' '), 'safe', 'A hostile session id must never reach outside the state folder'); }
{ const s = 'big'.repeat(350_000);
  expect('session id of one million characters', 'resource', 'low', sequence([[replStart(s, 'a'), T0, 'allow'], [pollEv(s), T0 + 20000, 'allow']]), 'ok', 'The key uses a hash; a 1 MB id costs little'); }
{ const s = S('ident'); const long1 = 'x'.repeat(40) + 'A', long2 = 'x'.repeat(40) + 'B';
  expect('another transcript path is another caller', 'state_poison', 'medium', sequence([[replStart(s, 'a', { transcript_path: 'C:/a.jsonl' }), T0, 'allow'], [pollEv(s, { transcript_path: 'C:/b.jsonl' }), T0 + 20000, 'deny']]), 'ok', 'The spec names session id, agent id and transcript path as the caller');
  expect('session ids sharing 36 characters are separate callers', 'state_poison', 'medium', sequence([[replStart(long1, 'a'), T0, 'allow'], [pollEv(long2), T0 + 20000, 'deny']]), 'ok', 'The file name prefix is cut at 36 characters but the hash covers the whole id');
  expect('an agent id and no agent id are separate callers', 'state_poison', 'medium', sequence([[replStart(s, 'a', { agent_id: 'ag1' }), T0, 'allow'], [pollEv(s), T0 + 20000, 'deny']]), 'ok', 'agent_id is part of the caller'); }
{ const s = S('edge');
  expect('Poll exactly 3000 ms after the last start', 'state_poison', 'medium', sequence([[replStart(s, 'a'), T0, 'allow'], [replPost(s, 'a'), T0 + 10, 'allow'], [pollEv(s), T0 + 3000, 'allow']]), 'ok', 'Within 3 s of the last start is allowed');
  expect('Poll 3001 ms after the last start with no script and the end already collected', 'state_poison', 'medium', sequence([[replStart(s + 'b', 'a'), T0, 'allow'], [replPost(s + 'b', 'a'), T0 + 10, 'allow'], [pollPost(s + 'b'), T0 + 20, 'allow'], [pollEv(s + 'b'), T0 + 3001, 'deny']]), 'ok', 'Past 3 s with no script running and nothing left to deliver the Poll is a wait');
  expect('issue 117 Poll 3001 ms after the last start, the end not collected yet', 'state_poison', 'medium', sequence([[replStart(s + 'e', 'a'), T0, 'allow'], [replPost(s + 'e', 'a'), T0 + 10, 'allow'], [pollEv(s + 'e'), T0 + 3001, 'allow']]), 'ok', 'An END is no delivery: the Poll is allowed until a Poll reply is recorded at or after the END');
  expect('unended script, Poll exactly 15 minutes later', 'state_poison', 'low', sequence([[replStart(s + 'c', 'a'), T0, 'allow'], [pollEv(s + 'c'), T0 + WAIT_MAX, 'allow']]), 'ok', 'A start with no end counts for 15 minutes (issue #34, was 2 hours)');
  expect('unended script, Poll 15 minutes and 1 ms later', 'state_poison', 'medium', sequence([[replStart(s + 'd', 'a'), T0, 'allow'], [pollEv(s + 'd'), T0 + WAIT_MAX + 1, 'deny']]), 'ok', 'A start with no end is forgotten after 15 minutes (issue #34, was 2 hours)'); }
expect('Poll after the clock is moved back two hours', 'state_poison', 'low', (() => { const s = S('clock');
  return sequence([[replStart(s, 'a'), T0 + CLOCK_BACK, 'allow'], [replPost(s, 'a'), T0 + CLOCK_BACK + 100, 'allow'], [pollEv(s), T0 + 60000, 'deny']]); })(), 'ok',
  'The script ended and nothing runs; a clock correction must not turn a stored start into a start in the future that allows every Poll (lastStart in the future makes now minus lastStart negative, below 3000)');
{ const JUNK = [['a record with two fields', '["START","x"]'], ['a record with four fields', '["START","x",1800000000005,1]'], ['a record as an object', '{"START":"x","at":1800000000005}'], ['a record that is a plain string', '"START"'],
    ['a record kind in lower case', '["start","x",1800000000005]'], ['a record id that is a number', '["START",5,1800000000005]'], ['a record time that is a string', '["START","x","1800000000005"]'],
    ['a record time that is null', '["START","x",null]'], ['a record time that overflows', '["START","x",1e999]'], ['a record cut in half', '["START","x",18000000'], ['a record of binary junk', '\u0000\u0001\u0002 garbage'],
    ['a two megabyte line', 'x'.repeat(2_000_000)], ['an empty array record', '[]'], ['an unknown kind', '["PING","x",1800000000005]'], ['a record with a negative time', '["START","x",-5]']];
  for (const [label, junk] of JUNK) {
    const s = S('junk'); const dir = newDir();
    const A = (() => { run(replStart(s, 'a'), { dir, now: T0 }); appendFileSync(logFile(dir), '\n' + junk); return run(pollEv(s), { dir, now: T0 + 20000 }); })();
    expect('junk after a running start: ' + label, 'state_poison', 'medium', A, 'allow', 'A corrupt record must not hide a valid start');
    const s2 = S('junk'); const dir2 = newDir();
    const B = (() => { run(replStart(s2, 'a'), { dir: dir2, now: T0 }); run(replPost(s2, 'a'), { dir: dir2, now: T0 + 10 }); run(pollPost(s2), { dir: dir2, now: T0 + 20 }); appendFileSync(logFile(dir2), '\n' + junk); return run(pollEv(s2), { dir: dir2, now: T0 + 20000 }); })();
    expect('junk after an ended script: ' + label, 'state_poison', 'medium', B, 'deny', 'A corrupt record must not count as a running script');
  } }
{ const s = S('torn'); const dir = newDir(); run(replStart(s, 'a'), { dir, now: T0 }); run(replPost(s, 'a'), { dir, now: T0 + 10 });
  appendFileSync(logFile(dir), '\n["END","zz",18000');   // a writer that died in the middle of a record, no newline at the end
  run(replStart(s, 'b'), { dir, now: T0 + 100 });
  expect('a torn last line does not swallow the next start', 'state_poison', 'high', run(pollEv(s), { dir, now: T0 + 20000 }), 'allow', 'The next record starts on its own line, so start b is read although script a already ended'); }
{ const s = S('big'); const dir = newDir(); run(replStart(s, 'a'), { dir, now: T0 }); run(replPost(s, 'a'), { dir, now: T0 + 10 }); run(pollPost(s), { dir, now: T0 + 20 }); const f = logFile(dir);
  const chunk = ('\n' + JSON.stringify(['START', 'toolu_01ABCDEFGHIJKLMNOPQR', T0]) + '\n' + JSON.stringify(['END', 'toolu_01ABCDEFGHIJKLMNOPQR', T0 + 5])).repeat(5000);
  let written = 0; while (written < 12 * 1024 * 1024) { appendFileSync(f, chunk); written += chunk.length; }
  const r = call(pollEv(s), { dir, now: T0 + 100000 });
  expect('Poll with a 12 MB state log', 'resource', 'low', verdict(r), 'deny', 'About 80000 ended scripts must not slow the Poll past 2 s');
  question('state log is never trimmed', r.ms + ' ms for a 12 MB log', 'The log only grows. Measured here: about 0.5 s per Poll at 50 MB and 1.5 s at 150 MB, so the 2 s ceiling would be reached near 200 MB (over a million scripts). Trim ended records now and then, or accept?'); }
await (async () => { const s = S('par'); const dir = newDir(); const ids = Array.from({ length: 40 }, (_, i) => 'c' + i);
  await callMany(ids.map(id => replStart(s, id)), { dir, now: T0 });
  await callMany(ids.slice(0, 39).map(id => replPost(s, id)), { dir, now: T0 + 1000 });
  const a = run(pollEv(s), { dir, now: T0 + 20000 }); run(replPost(s, 'c39'), { dir, now: T0 + 21000 }); run(pollPost(s), { dir, now: T0 + 21500 }); const b = run(pollEv(s), { dir, now: T0 + 40000 });
  expect('forty scripts start together and thirty nine end together', 'state_poison', 'medium', a + ',' + b, 'allow,deny', 'No start or end may be lost when many hooks append at the same instant'); })();

// =====================================================================================================================
// F. speed. Worst cases for every regex and scanner in the hook, at up to 1 MB. Ceiling 2 s per call (spawn included).
//    want deny or allow where the input is valid and the spec gives the answer; want any where only the speed and the contract count.
// =====================================================================================================================
const rep = (s, n) => s.repeat(n);
let slowest = { ms: 0, name: '' };
function speed(name, event, want, why) {
  const r = call(event); const v = verdict(r);
  if (r.ms > slowest.ms) slowest = { ms: r.ms, name };
  const got = want === 'any' ? (v === 'allow' || v === 'deny' ? 'any' : v) : v;
  expect(name, 'hang', 'medium', got, want, why || 'Worst case input is answered within 2 s with a clean contract' + (want === 'any' ? '' : ' and the right decision'), name);
}
const SLEEP = NL + 'sleep 60';
const SHELL_SPEED = [
  ['900000 single quotes then a sleep', rep("'", 900000) + SLEEP, 'deny'],
  ['900000 double quotes then a sleep', rep('"', 900000) + SLEEP, 'deny'],
  ['450000 escaped backslashes then a sleep', rep('\\\\', 450000) + SLEEP, 'deny'],
  ['900000 backticks then a sleep', rep(BT, 900000) + SLEEP, 'deny'],
  ['450000 open and 450000 close parentheses', rep('(', 450000) + rep(')', 450000) + SLEEP, 'any'],
  ['450000 empty brace pairs', rep('{}', 450000) + SLEEP, 'any'],
  ['300000 dollar parenthesis starts', rep('$(', 300000) + SLEEP, 'any'],
  ['300000 dollar brace starts', rep(DOL + '{', 300000) + SLEEP, 'any'],
  ['200000 heredoc markers on one line, 100000 terminators', rep('<<A ', 200000) + NL + rep('A' + NL, 100000) + SLEEP, 'any'],
  ['200000 heredoc markers never closed', rep('<<A ', 200000) + NL + rep('x' + NL, 100000) + SLEEP, 'any'],
  ['heredoc marker then 900000 spaces', '<<' + rep(' ', 900000) + SLEEP, 'any'],
  ['heredoc marker with a 900000 letter word and an open quote', '<<"' + rep('a', 900000) + SLEEP, 'any'],
  ['heredoc marker with a 900000 letter word and a wrong quote', "<<'" + rep('a', 900000) + 'x' + SLEEP, 'any'],
  ['200000 quoted heredoc starts', rep('<<"a', 200000) + SLEEP, 'any'],
  ['200000 PowerShell here string openers', rep('@"' + NL, 200000) + SLEEP, 'any'],
  ['sleep with a 900000 digit number', 'sleep ' + rep('9', 900000), 'deny'],
  ['sleep with 300000 dotted number parts', 'sleep ' + rep('1.', 300000), 'any'],
  ['sleep with 300000 dot digit parts', 'sleep ' + rep('.1', 300000), 'any'],
  ['150000 while words then a sleep', rep('while ', 150000) + SLEEP, 'any'],
  ['300000 do words then a sleep', rep('do ', 300000) + SLEEP, 'any'],
  ['200000 for words then a sleep', rep('for ', 200000) + SLEEP, 'any'],
  ['150000 done words then a sleep', rep('done;', 150000) + SLEEP, 'any'],
  ['400000 short lines then a sleep', rep('a' + NL, 400000) + SLEEP, 'deny'],
  ['400000 empty statements then a sleep', rep(';' + NL, 400000) + SLEEP, 'any'],
  ['100000 sleep 1 commands in a row', rep('sleep 1;', 100000), 'deny'],
  ['80000 timeout 60 words then a sleep', rep('timeout 60 ', 80000) + 'sleep 60', 'deny'],
  ['150000 sudo words then a sleep', rep('sudo ', 150000) + 'sleep 60', 'deny'],
  ['80000 rtk proxy words then a sleep', rep('rtk proxy ', 80000) + 'sleep 60', 'deny'],
  ['a bash wrapper around 100000 commands and a sleep', 'bash -c "' + rep('echo a; ', 100000) + 'sleep 60"', 'deny'],
  ['a nested bash wrapper around 100000 sleeps', 'bash -c "bash -c \'' + rep('sleep 1; ', 100000) + 'sleep 60\'"', 'deny'],
  ['an unterminated quote then 800 KB of words', "echo '" + rep('a b ', 200000) + SLEEP, 'allow'],
  ['90000 comment lines that mention sleep', rep('# sleep 60' + NL, 90000), 'allow'],
  ['100000 CRLF lines then a sleep', rep('echo a\r' + NL, 100000) + 'sleep 60', 'deny'],
  ['tail with 400000 arguments and f', 'tail ' + rep('a ', 400000) + '-f', 'deny'],
  ['ping with 400000 arguments and t', 'ping ' + rep('a ', 400000) + '-t', 'deny'],
  ['40000 complete heredocs then a sleep', rep('cat <<A' + NL + 'x' + NL + 'A' + NL, 40000) + 'sleep 60', 'deny'],
  ['150000 and and joins then a sleep', rep('a && ', 150000) + 'sleep 60', 'deny'],
  ['200000 pipes then a sleep', rep('a | ', 200000) + 'sleep 60', 'deny'],
  ['200000 words with hashes inside then a sleep', rep('a#b ', 200000) + SLEEP, 'deny'],
  ['200000 Hebrew words then a sleep', rep('שלום ', 160000) + SLEEP, 'deny'],
  ['100000 braced for loops of one sleep', rep('for i in {1..3}; do ', 40000) + 'sleep 1', 'any'],
];
for (const [name, text, want] of SHELL_SPEED) speed('shell ' + name, bash(text), want);
const JSLEEP = NL + 'await sleep(60000)';
const JS_SPEED = [
  ['900000 single quotes then a sleep', rep("'", 900000) + JSLEEP, 'any'],
  ['900000 double quotes then a sleep', rep('"', 900000) + JSLEEP, 'any'],
  ['900000 backticks then a sleep', rep(BT, 900000) + JSLEEP, 'any'],
  ['450000 backslashes then a sleep', rep('\\\\', 450000) + JSLEEP, 'any'],
  ['400000 open and close parentheses', rep('(', 400000) + rep(')', 400000) + JSLEEP, 'any'],
  ['400000 open and close braces', rep('{', 400000) + rep('}', 400000) + JSLEEP, 'any'],
  ['400000 open and close brackets', rep('[', 400000) + rep(']', 400000) + JSLEEP, 'any'],
  ['150000 while parenthesis starts', rep('while(', 150000) + JSLEEP, 'any'],
  ['200000 for parenthesis starts', rep('for(', 200000) + JSLEEP, 'any'],
  ['250000 do brace starts', rep('do{', 250000) + JSLEEP, 'any'],
  ['200000 empty block comments then a sleep', rep('/**/', 200000) + JSLEEP, 'deny'],
  ['an unterminated block comment of 800 KB', '/*' + rep('a b ', 200000) + JSLEEP, 'allow'],
  ['450000 comment starts on one line then a sleep', rep('//', 450000) + JSLEEP, 'deny'],
  ['450000 block comment starts', rep('/*', 450000) + JSLEEP, 'any'],
  ['40000 awaited shell calls then a sleep', rep('await ' + DOL + BT + 'ls' + BT + ';' + NL, 40000) + JSLEEP, 'deny'],
  ['100000 sleep 1 calls in a row', rep('sleep(1);', 100000), 'allow'],
  ['60000 nested Promise all starts and ends', rep('Promise.all([', 60000) + rep(']);', 60000) + JSLEEP, 'any'],
  ['300000 short lines then a sleep', rep('x;' + NL, 300000) + JSLEEP, 'deny'],
  ['600000 empty lines then a sleep', rep(NL, 600000) + JSLEEP, 'deny'],
  ['a sleep argument of 300000 products of one', 'await sleep(' + rep('1*', 300000) + '1)', 'allow'],
  ['300000 arrow functions in a chain', rep('x=>', 300000) + 'x' + JSLEEP, 'any'],
  ['40000 named arrow functions that call themselves', rep('const a = () => a();' + NL, 40000) + JSLEEP, 'deny'],
  ['40000 function declarations then a sleep', rep('function f(){}' + NL, 40000) + JSLEEP, 'deny'],
  ['40000 nested for loops around a shell sleep', rep('for(;;){', 40000) + 'await ' + DOL + BT + 'sleep 1' + BT + ';' + rep('}', 40000), 'deny'],
  ['100000 nested while loops around a short sleep', rep('while(a){', 100000) + 'await sleep(1);' + rep('}', 100000), 'deny'],
  ['100000 template starts', rep(BT + DOL + '{', 100000) + JSLEEP, 'any'],
  ['25000 awaited shell sleeps capped by timeout', rep('await ' + DOL + BT + 'sleep 1' + BT + '.timeout(1000);', 25000), 'deny'],
  ['80000 then calls then a sleep', rep('p.then(x=>x)', 80000) + JSLEEP, 'any'],
  ['30000 short Atomics wait calls', rep('Atomics.wait(a,0,0,1);', 30000), 'deny'],
  ['20000 awaited promises with a 1 s timer', rep('await new Promise(r => setTimeout(r, 1000));' + NL, 20000), 'deny'],
  ['40000 setInterval calls of 1 s', rep('setInterval(f, 1000);', 40000), 'allow'],
  ['40000 timers inside one awaited promise', 'await new Promise(r => {' + rep('setTimeout(r, 1000);', 40000) + '})', 'allow'],
  ['400000 plain words then a sleep', rep('a ', 400000) + JSLEEP, 'deny'],
  ['300000 dollar parenthesis starts', rep('$(', 300000) + JSLEEP, 'any'],
  ['160000 Hebrew words then a sleep', rep('שלום ', 160000) + JSLEEP, 'deny'],
];
for (const [name, text, want] of JS_SPEED) speed('script ' + name, repl(text), want);
speed('Poll with a 1 MB unrelated field', { ...pollEv(S('big')), tool_input: { x: rep('a', 1_000_000) } }, 'deny');
speed('Poll with a 1 MB transcript path', pollEv(S('big'), { transcript_path: rep('p', 1_000_000) }), 'deny');
speed('REPL start with a 1 MB tool use id', { ...replStart(S('big'), rep('i', 1_000_000)) }, 'allow');
speed('REPL end with a 1 MB tool use id', replPost(S('big'), rep('i', 1_000_000)), 'allow');
info('slowest single call so far: ' + slowest.ms + ' ms (' + slowest.name + ')');

// =====================================================================================================================
// G. Windows specifics: CRLF everywhere, backslash paths, paths with spaces and Hebrew letters.
// =====================================================================================================================
const win = (name, event, want, why, sev = 'medium') => expect(name, 'silent_lie', sev, run(event), want, why);
win('CRLF after a sleep', bash('sleep 60\r\n'), 'deny', 'A trailing CRLF is whitespace');
win('lone CR after a sleep', bash('sleep 60\r'), 'deny', 'A trailing CR is whitespace');
win('CRLF while loop with a short sleep', bash('while true\r\ndo\r\n  sleep 1\r\ndone\r\n'), 'deny', 'Polling loop, whatever the line ends');
win('CRLF heredoc body that mentions sleep', bash('cat <<EOF\r\nsleep 60\r\nEOF\r\necho done\r\n'), 'allow', 'A heredoc body is text, also with CRLF line ends');
win('CRLF heredoc followed by a real sleep', bash('cat <<EOF\r\nsleep 60\r\nEOF\r\nsleep 60\r\n'), 'deny', 'The sleep after the terminator is real');
win('CRLF dash heredoc with a tab indented terminator', bash('cat <<-EOF\r\n\tsleep 60\r\n\tEOF\r\nls\r\n'), 'allow', 'Dash heredocs allow an indented terminator');
win('CRLF PowerShell here string that mentions Start-Sleep', ps('$t = @"\r\nStart-Sleep -Seconds 90\r\n"@\r\nWrite-Host ok\r\n'), 'allow', 'A here string body is text');
win('CRLF PowerShell here string then a real Start-Sleep', ps('$t = @"\r\nStart-Sleep -Seconds 90\r\n"@\r\nStart-Sleep -Seconds 90\r\n'), 'deny', 'The Start-Sleep after the here string is real');
win('CRLF PowerShell single quoted here string', ps("$t = @'\r\nStart-Sleep 90\r\n'@\r\nGet-Date\r\n"), 'allow', 'A single quoted here string body is text');
win('CRLF comment lines before a sleep', bash('# note\r\n# more\r\nsleep 60\r\n'), 'deny', 'Comment lines end at the line end, also CRLF');
win('CRLF comment that mentions sleep', bash('echo ok\r\n# sleep 60\r\necho done\r\n'), 'allow', 'A comment is text');
win('CRLF script loop around a short sleep', repl('while (!ok) {\r\n  await sleep(500)\r\n}\r\n'), 'deny', 'Polling loop');
win('CRLF script line comment with a sleep', repl('// await sleep(60000)\r\nlog(1)\r\n'), 'allow', 'A comment is text');
win('CRLF script comment then a real sleep', repl('// note\r\nawait sleep(60000)\r\n'), 'deny', 'The sleep on the next line is real');
win('CRLF script block comment over two lines', repl('/* await sleep(60000)\r\n   more */\r\nlog(1)'), 'allow', 'A block comment is text');
win('CRLF script for loop around a short sleep', repl("const a = 'x';\r\nfor (const f of files) {\r\n  await sleep(1000)\r\n}\r\n"), 'deny', 'Wait inside a loop');
win('CRLF script loop that ended then a short sleep', repl('for (const f of files) log(f);\r\nawait sleep(3000);\r\n'), 'allow', 'A pause under 30 s outside a loop');
win('backslash path to timeout.exe', bash('C:\\Windows\\System32\\timeout.exe /t 60'), 'deny', 'The program name is the last path part');
win('quoted path with spaces to sleep.exe', bash('"C:\\Program Files\\Git\\usr\\bin\\sleep.exe" 60'), 'deny', 'A quoted program path still names sleep');
win('PowerShell call operator with a spaced path', ps('& "C:\\Program Files\\Git\\usr\\bin\\sleep.exe" 60'), 'deny', 'The call operator runs the program');
win('UNC path to sleep.exe', ps('\\\\server\\share\\tools\\sleep.exe 60'), 'deny', 'The last path part names the program');
win('forward slash path to timeout.exe', bash('C:/Windows/System32/timeout.exe /t 60'), 'deny', 'Either slash splits the path');
win('cmd for loop with a one second timeout', bash('cmd /c "for /L %i in (1,1,30) do timeout /t 1 > nul"'), 'deny', 'Wait inside a loop');
win('dir of a Hebrew folder with sleep in its name', bash('dir "C:\\Users\\משתמש\\תיקייה עם sleep 60 ברווחים"'), 'allow', 'A path argument is not a command', 'high');
win('type of a file called sleep.txt', bash('type C:\\Users\\me\\notes\\sleep.txt'), 'allow', 'A file name is not a command', 'high');
win('cd into a folder named sleep 60 then dir', bash('cd /d "C:\\sleep 60" && dir'), 'allow', 'A quoted folder name is not a command');
win('copy of sleep.exe', bash('copy "C:\\a b\\sleep.exe" D:\\'), 'allow', 'Copying the program is not running it');
win('Hebrew text then a real sleep', bash('echo שלום עולם; sleep 60'), 'deny', 'The sleep after the semicolon is real');
win('Hebrew comment then a real sleep', bash('# הערה בעברית\nsleep 60'), 'deny', 'The sleep on the next line is real');
win('rg for the words sleep 60 in a Hebrew folder', bash('rg "sleep 60" "C:\\Users\\משתמש\\פרויקט עם רווחים"'), 'allow', 'A search pattern is text', 'high');
win('Get-Content tail of a Hebrew log', ps('Get-Content "C:\\Users\\משתמש\\יומן עם רווחים.log" -Tail 20'), 'allow', 'A one time read is not a wait', 'high');
win('Get-Content wait on a Hebrew log', ps('Get-Content "C:\\Users\\משתמש\\יומן עם רווחים.log" -Wait'), 'deny', 'Follow mode waits');
win('script shell template reading a file called sleep.txt', repl('await ' + DOL + BT + 'type C:\\\\Users\\\\me\\\\sleep.txt' + BT), 'allow', 'A file name is not a command', 'high');
win('script shell template running sleep.exe by path', repl('await ' + DOL + BT + 'C:\\\\tools\\\\sleep.exe 60' + BT), 'deny', 'The program is sleep');
win('script shell template running powershell Start-Sleep', repl('await ' + DOL + BT + 'powershell -Command "Start-Sleep 60"' + BT), 'deny', 'A nested shell wait is a wait');

// =====================================================================================================================
// H. Shapes that real agents write and that an exact reading of the spec says to deny. Found while mixing shell and JS
//    fragments for the fuzzer; each one is a known answer, not a guess.
// =====================================================================================================================
const H = [
  ['brace range for loop with a one second sleep', bash('for i in {1..30}; do sleep 1; done'), 'deny', 'silent_lie', 'high', 'Any wait inside a loop is denied; a brace range is the most common bash counting loop, but the brace is read as a PowerShell body and closes the loop early'],
  ['brace range loop that polls a server', bash('for i in {1..60}; do curl -s http://localhost:3000/health && break; sleep 1; done'), 'deny', 'silent_lie', 'high', 'The classic wait for a server idiom: a loop with a sleep'],
  // #13: Counted loops under 30 s pass. At 30 s PauseInLoop denies.
  ['brace range loop over several lines', bash('for i in {1..10}; do\n  if curl -sf http://localhost:8080/health; then break; fi\n  sleep 2\ndone'), 'allow', 'silent_lie', 'high', '20 s total'],
  ['long total: brace range loop over several lines', bash('for i in {1..10}; do\n  if curl -sf http://localhost:8080/health; then break; fi\n  sleep 3\ndone'), 'deny', 'silent_lie', 'high', '30 s total'],
  ['until loop with a braced variable in the condition', bash('until curl -s ' + DOL + '{URL}; do sleep 2; done'), 'deny', 'silent_lie', 'high', 'A polling loop; the braces of the variable are read as the loop body'],
  ['while loop with a braced variable in the condition', bash('while [ ' + DOL + '{n} -lt 5 ]; do sleep 1; done'), 'deny', 'silent_lie', 'high', 'A polling loop; the braces of the variable are read as the loop body'],
  ['while not test with a braced variable', bash('while ! test -f ' + DOL + '{LOCK}; do sleep 1; done'), 'deny', 'silent_lie', 'high', 'A polling loop; the braces of the variable are read as the loop body'],
  ['PowerShell while with a braced variable in the condition', ps('while (-not (Test-Path ' + DOL + '{env:TEMP})) { Start-Sleep 1 }'), 'deny', 'silent_lie', 'medium', 'A polling loop in PowerShell'],
  ['PowerShell pipeline loop with ForEach Object', ps('1..30 | ForEach-Object { Start-Sleep 1 }'), 'deny', 'silent_lie', 'medium', 'ForEach Object is a loop; a wait inside it repeats'],
  ['PowerShell pipeline loop with the percent alias', ps('1..30 | % { Start-Sleep -Seconds 2 }'), 'deny', 'silent_lie', 'medium', 'The percent alias is ForEach Object'],
  ['script regex with a double quote then a long sleep', repl('const re = /"/g;\nawait sleep(60000)'), 'deny', 'silent_lie', 'medium', 'A regex literal is not a string; the quote inside it must not hide the next line'],
  ['script regex with a single quote then a long sleep', repl("const parts = line.split(/'/);\nawait sleep(60000)"), 'deny', 'silent_lie', 'medium', 'Same with a single quote'],
  ['script replace of double quotes then a long sleep', repl("const clean = s.replace(/\"/g, '');\nawait sleep(60000)"), 'deny', 'silent_lie', 'medium', 'Quote cleaning is a very common line in agent scripts'],
  ['shell comment after a semicolon with an apostrophe', bash("echo hi;# it's a note\nsleep 60"), 'deny', 'silent_lie', 'low', 'Bash starts a comment at a word that begins with a hash, also right after a semicolon'],
  ['escaped apostrophe outside quotes', bash("echo it\\'s done; sleep 60"), 'deny', 'silent_lie', 'low', 'A backslash escapes the apostrophe in bash, so no string starts'],
  ['PowerShell block comment with an apostrophe', ps("<# it's a note #>\nStart-Sleep -Seconds 60"), 'deny', 'silent_lie', 'low', 'A block comment ends at the hash and angle bracket; the sleep after it is real'],
  ['arithmetic shift is not a heredoc', bash('echo $((1<<3))\nsleep 60'), 'deny', 'silent_lie', 'low', 'Inside double parentheses two angle brackets are a bit shift, not a heredoc'],
  // the same shapes written so the guard already gets them right (control group: these must hold)
  ['braced variable inside the loop body', bash('while true; do echo ' + DOL + '{x}; sleep 1; done'), 'deny', 'silent_lie', 'high', 'Control: the braces sit after do'],
  ['for loop over a command substitution', bash('for i in ' + DOL + '(seq 1 30); do sleep 1; done'), 'deny', 'silent_lie', 'high', 'Control: a sleep in a for loop'],
  ['script regex without a quote then a long sleep', repl('const re = /a+/g;\nawait sleep(60000)'), 'deny', 'silent_lie', 'high', 'Control: a plain regex'],
];
for (const [name, event, want, kind, sev, why] of H) expect(name, kind, sev, run(event), want, why, event.tool_input.command ?? event.tool_input.code);

// =====================================================================================================================
// I. seeded fuzzer: 450 mixed shell and script inputs, then metamorphic, cross tool, determinism, structure, bytes and text soup.
//    Properties: never crash, never slow, never bad JSON; a harmless prefix or suffix never changes the answer;
//    harmless text wrapped in a string, comment or heredoc is never denied.
// =====================================================================================================================
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(20261218);
const pick = (a) => a[Math.floor(R() * a.length)];
const int = (n) => Math.floor(R() * n);
const SH_OK = ['echo hello', 'ls -la', 'git status', 'npm test', 'cat notes.txt', 'curl -s http://localhost:3000/health', 'node build.js', 'sleep 5', 'sleep 0.5', 'sleep 29', 'timeout 10 make', 'ping -n 2 localhost', 'rg sleep src', 'git log --grep=sleep', 'echo "sleep 60"', "echo 'while true; do sleep 1; done'", 'grep -n watch file.txt', 'tail -n 20 app.log', 'Start-Sleep -Seconds 5', 'Get-Content app.log -Tail 20', 'docker ps', 'python -m pytest -x', 'cargo build --release', 'dir C:\\Users\\me\\sleep', 'type C:\\a\\watch.txt', 'cd "C:\\a b"', 'echo שלום', 'cmd /c echo hi', 'bash -c "echo hi"', 'for f in *.txt; do echo $f; done', 'if [ -f x ]; then echo y; fi', 'echo ' + DOL + '{HOME}'];
const SH_WAIT = ['sleep 60', 'sleep 45', 'sleep 120', 'sleep 30', 'Start-Sleep -Seconds 90', 'Start-Sleep 60', 'tail -f app.log', 'watch ls', 'ping -t localhost', 'ping -n 60 localhost', 'Wait-Process -Id 1234', 'Wait-Job -Id 3', 'timeout /t 60', 'Get-Content app.log -Wait', 'sleep infinity', 'while true; do sleep 1; done', 'until curl -s localhost:3000; do sleep 2; done', 'for i in 1 2 3; do sleep 1; done', 'while ($true) { Start-Sleep 1 }', 'foreach ($i in 1..5) { Start-Sleep 1 }', 'bash -c "sleep 60"', 'timeout 90 sleep 60', 'sudo sleep 60', 'rtk sleep 60', 'while read l; do sleep 1; done', 'cmd /c "timeout /t 60"', 'powershell -Command "Start-Sleep 60"'];
const JS_OK = ['log(1)', 'const x = 1 + 2', 'await sleep(500)', 'await sleep(2000)', 'await ' + DOL + BT + 'ls' + BT, 'await ' + DOL + BT + 'git status' + BT, "write('a.txt', 'hello')", "log('sleep(60000)')", '// await sleep(60000)', '/* while (true) { await sleep(1000) } */', 'setTimeout(check, 60000)', 'await new Promise(r => setTimeout(r, 1000))', "const s = 'await sleep(60000)'", 'tools.Read({file_path: "a"})', 'Atomics.wait(a, 0, 0, 1000)', 'setInterval(tick, 1000)', 'const t = ' + BT + 'while (x) { await sleep(5) }' + BT];
const JS_WAIT = ['await sleep(60000)', 'await sleep(n)', 'setInterval(check, 15000)', 'await new Promise(r => setTimeout(r, 60000))', 'while (!ok) { await sleep(1000) }', 'for (let i = 0; i < 30; i++) { await sleep(1000) }', 'await ' + DOL + BT + 'sleep 90' + BT, 'await ' + DOL + BT + 'tail -f app.log' + BT, 'Atomics.wait(a, 0, 0, 60000)', "await $('sleep 60', 90000)", 'do { await sleep(500) } while (!ok)'];
const SEPS = ['; ', ' && ', '\n', '\r\n', ' | ', ' || ', ';\n'];
const JSEPS = ['\n', ';\n', '; ', '\r\n'];
const gen = (ok, wait, seps) => { const n = 1 + int(4); let s = ''; for (let i = 0; i < n; i++) { if (i) s += pick(seps); s += R() < 0.45 ? pick(wait) : pick(ok); } return s; };
const genShell = () => gen(SH_OK, SH_WAIT, SEPS);
const genJs = () => gen(JS_OK, JS_WAIT, JSEPS);
const isWait = (v) => v === 'deny';
const baseShell = Array.from({ length: 240 }, genShell), baseJs = Array.from({ length: 210 }, genJs);
const sh1 = await many(baseShell.map(c => bash(c))), js1 = await many(baseJs.map(c => repl(c)));
const dec = (r) => verdict(r, 4000);
const bad1 = [...sh1.map((r, i) => [baseShell[i], dec(r)]), ...js1.map((r, i) => [baseJs[i], dec(r)])].filter(([, v]) => v !== 'allow' && v !== 'deny');
expect('fuzz 450 mixed shell and script inputs keep the contract', 'crash', 'high', bad1.length ? bad1.slice(0, 3).map(([c, v]) => v + ' on ' + JSON.stringify(c).slice(0, 120)).join(' | ') : 'clean', 'clean', 'Never crash, never slow, never bad JSON, never anything but allow or deny');
const nDeny = [...sh1, ...js1].filter(r => dec(r) === 'deny').length;
info('fuzz base: ' + nDeny + ' deny and ' + (450 - nDeny) + ' allow out of 450');
expect('fuzz base has both kinds of answer', 'silent_lie', 'low', nDeny > 80 && nDeny < 370 ? 'mixed' : 'lopsided ' + nDeny, 'mixed', 'A generator that only ever allows or only ever denies would prove nothing');

// metamorphic A: a harmless prefix and a harmless suffix never change the answer
const PRE_SH = ['# note\n', 'echo ok;\n', 'echo ok\n', 'echo ok; ', ': noop\n', "# it's fine, don't worry\n", 'echo "it\'s ok"\n', 'cd C:\\work\n', '\r\n', '# note\r\necho ok\r\n', '   \n', 'true && ', 'ls >/dev/null; ', 'cat <<EOF\nsleep 99\nEOF\n', '$t = @"\nStart-Sleep 99\n"@\n', 'echo ' + DOL + '{HOME}\n'];
const SUF_SH = ['\n# note', '\necho ok', ' # trailing note', ';echo ok', '\r\n', ' ', '\n\n'];
const PRE_JS = ['// note\n', 'log(1);\n', '/* x */ ', "log('ok');\n", "// it's fine, don't worry\n", 'const a = 1;\n', ';\n', '\n', "const s = 'it\\'s';\n", '/* multi\nline */\n', '// await sleep(99999)\n', "log('while (true) { await sleep(1) }');\n", 'const t = ' + BT + 'await sleep(60000)' + BT + ';\n', 'let n = 0;\n'];
const SUF_JS = ['\n// note', '\nlog(1)', ' // trailing note', ';log(1)', '\n', ' ', '\n/* end */'];
const mkA = (list, base, make, PRE, SUF, count) => { const idx = Array.from({ length: count }, (_, i) => i); const items = []; for (const i of idx) { const pre = pick(PRE), suf = pick(SUF); items.push({ c: list[i], base: dec(base[i]), pre, suf }); } return items; };
for (const [label, list, base, make, PRE, SUF] of [['shell', baseShell, sh1, bash, PRE_SH, SUF_SH], ['script', baseJs, js1, repl, PRE_JS, SUF_JS]]) {
  const items = mkA(list, base, make, PRE, SUF, label === 'shell' ? 150 : 130);
  const resP = await many(items.map(it => make(it.pre + it.c))), resS = await many(items.map(it => make(it.pre + it.c + it.suf)));
  const diff = []; items.forEach((it, i) => { for (const [kind, r] of [['prefix', resP[i]], ['prefix and suffix', resS[i]]]) { const v = dec(r); if (v !== it.base && (v === 'allow' || v === 'deny' || v.length)) diff.push(kind + ' ' + JSON.stringify(it.pre).slice(0, 30) + (kind === 'prefix' ? '' : ' ' + JSON.stringify(it.suf)) + ' turned ' + it.base + ' into ' + v + ' for ' + JSON.stringify(it.c).slice(0, 110)); } });
  expect('fuzz ' + label + ' harmless prefix and suffix never change the answer', 'silent_lie', 'high', diff.length ? diff.length + ' changes: ' + diff.slice(0, 3).join(' | ') : 'unchanged', 'unchanged', 'Metamorphic: adding a comment, an echo or a mention of sleep before or after a command must not turn a deny into an allow, or an allow into a deny');
}

// metamorphic B: harmless text in a string, comment or heredoc is never denied
const lines = (s) => s.split(/\r?\n/);
const flat = (s) => s.replace(/\r?\n/g, ' ');
const noEofLine = (word) => (g) => !lines(g).some(l => l.trim() === word);
const dq = (g) => !/["\\\x60]|\$\(/.test(g);
const SH_WRAP = [
  ['comment lines', g => lines(g).map(l => '# ' + l).join(NL) + NL + 'echo ok', () => true],
  ['quoted heredoc', g => "cat <<'EOF'" + NL + g + NL + 'EOF' + NL + 'echo ok', noEofLine('EOF')],
  ['plain heredoc', g => 'cat <<EOF' + NL + g + NL + 'EOF' + NL + 'echo ok', noEofLine('EOF')],
  ['dash heredoc', g => 'cat <<-EOF' + NL + g + NL + '\tEOF' + NL + 'echo ok', noEofLine('EOF')],
  ['single quoted echo', g => "echo '" + g + "'", g => !g.includes("'")],
  ['double quoted echo', g => 'echo "' + g + '"', dq],
  ['rg pattern', g => "rg '" + g + "' src", g => !g.includes("'")],
  ['git commit message', g => 'git commit -m "' + g + '"', dq],
  ['PowerShell here string', g => '$t = @"' + NL + g + NL + '"@' + NL + 'Write-Host ok', noEofLine('"@')],
  ['PowerShell single quoted string', g => "Write-Host '" + g + "'", g => !g.includes("'")],
  ['comment after a command', g => 'echo ok # ' + flat(g), () => true],
];
const JS_WRAP = [
  ['line comments', g => lines(g).map(l => '// ' + l).join(NL) + NL + 'log(1)', () => true],
  ['block comment', g => '/* ' + g + ' */' + NL + 'log(1)', g => !g.includes('*/')],
  ['single quoted string', g => "log('" + flat(g) + "')", g => !/['\\]/.test(g)],
  ['double quoted string', g => 'log("' + flat(g) + '")', g => !/["\\]/.test(g)],
  ['template string', g => 'log(' + BT + g + BT + ')', g => !g.includes(BT) && !g.includes(DOL + '{')],
  ['write call', g => "await write('x.sh', '" + flat(g) + "')", g => !/['\\]/.test(g)],
  ['trailing comment', g => 'log(1) // ' + flat(g), () => true],
  ['string constant', g => 'const s = "' + flat(g) + '";' + NL + 'log(s)', g => !/["\\]/.test(g)],
  ['shell echo in a script', g => 'await ' + DOL + BT + "echo '" + flat(g) + "'" + BT, g => !/['\\\x60]/.test(g) && !g.includes(DOL + '{')],
];
for (const [label, gen2, WRAP, make] of [['shell', genShell, SH_WRAP, bash], ['script', genJs, JS_WRAP, repl]]) {
  const items = []; while (items.length < (label === 'shell' ? 150 : 130)) { const g = gen2(); const [wname, wrap, ok] = pick(WRAP); if (ok(g)) items.push({ g, wname, text: wrap(g) }); }
  const res = await many(items.map(it => make(it.text)));
  const wrong = []; items.forEach((it, i) => { const v = dec(res[i]); if (v !== 'allow') wrong.push(v + ' for ' + it.wname + ' around ' + JSON.stringify(it.g).slice(0, 100)); });
  expect('fuzz ' + label + ' text wrapped in a string, comment or heredoc is never denied', 'silent_lie', 'high', wrong.length ? wrong.length + ' wrong: ' + wrong.slice(0, 3).join(' | ') : 'all allowed', 'all allowed', 'Metamorphic: text that only mentions waiting is not a wait, however real the wait words inside it look');
}

// cross tool consistency, background flag, completion events and unknown events on the same commands
{ const cmds = Array.from({ length: 45 }, genShell);
  const a = await many(cmds.map(x => bash(x))), b = await many(cmds.map(x => ps(x))), c = await many(cmds.map(x => serena(x)));
  const bg = await many(cmds.map(x => ({ ...bash(x), tool_input: { command: x, run_in_background: true } }))), bgPs = await many(cmds.map(x => ({ ...ps(x), tool_input: { command: x, run_in_background: true } })));
  const postB = await many(cmds.map(x => ({ ...bash(x), hook_event_name: 'PostToolUse', tool_response: { stdout: x } })));
  const unknownEv = await many(cmds.map(x => ({ ...bash(x), hook_event_name: 'Notification' }))), readTool = await many(cmds.map(x => ({ ...bash(x), tool_name: 'Read' })));
  const same = [], bgBad = [], postBad = [], unkBad = [];
  cmds.forEach((x, i) => { const v = [a[i], b[i], c[i]].map(dec); if (new Set(v).size > 1) same.push(v.join('/') + ' for ' + JSON.stringify(x).slice(0, 80));
    if (dec(bg[i]) !== 'allow' || dec(bgPs[i]) !== 'allow') bgBad.push(JSON.stringify(x).slice(0, 80));
    if (dec(postB[i]) !== 'allow') postBad.push(JSON.stringify(x).slice(0, 80)); if (dec(unknownEv[i]) !== 'allow' || dec(readTool[i]) !== 'allow') unkBad.push(JSON.stringify(x).slice(0, 80)); });
  expect('fuzz Bash PowerShell and Serena shell give the same answer', 'silent_lie', 'medium', same.length ? same.slice(0, 3).join(' | ') : 'same', 'same', 'The three shell tools share one rule');
  expect('fuzz background commands are always allowed', 'silent_lie', 'high', bgBad.length ? bgBad.slice(0, 3).join(' | ') : 'allowed', 'allowed', 'run_in_background true is never a wait');
  expect('fuzz completion events never answer', 'silent_lie', 'high', postBad.length ? postBad.slice(0, 3).join(' | ') : 'silent', 'silent', 'No decision output on PostToolUse');
  expect('fuzz unknown events and tools never answer', 'silent_lie', 'high', unkBad.length ? unkBad.slice(0, 3).join(' | ') : 'silent', 'silent', 'Unknown events and tools stay silent'); }

// determinism: the same input twice gives the same answer
{ const again = await many([...baseShell.slice(0, 70).map(c => bash(c)), ...baseJs.slice(0, 70).map(c => repl(c))]);
  const first = [...sh1.slice(0, 70), ...js1.slice(0, 70)]; const flips = again.map((r, i) => dec(r) !== dec(first[i]) ? i : -1).filter(i => i >= 0);
  expect('fuzz the same input twice gives the same answer', 'silent_lie', 'medium', flips.length ? flips.length + ' flips' : 'stable', 'stable', 'The hook is stateless for shell and script judgement'); }

// structure fuzz: random field changes on real events
{ const SEEDS = [bash('sleep 60'), bash('ls'), ps('Start-Sleep 60'), serena('tail -f a'), repl('await sleep(60000)'), repl('log(1)'), pollEv('fz1'), replPost('fz1', 'a'), replPost('fz1', 'a', {}, 'PostToolUseFailure')];
  const KEYS = ['hook_event_name', 'tool_name', 'tool_input', 'session_id', 'agent_id', 'transcript_path', 'tool_use_id', 'tool_response', 'cwd', 'duration_ms'];
  const ODDV = [null, 0, -1, 1.5, 1e300, true, false, '', 'x', 'PreToolUse', 'Bash', 'Poll', 'REPL', [], [1, 'a'], {}, { command: 'sleep 60' }, { code: 'await sleep(60000)' }, String.fromCharCode(0), 'a'.repeat(1000)];
  const GUARDED = ['Poll', 'REPL', 'Bash', 'PowerShell', 'mcp__serena__execute_shell_command'];
  const evs = Array.from({ length: 150 }, () => { const e = JSON.parse(JSON.stringify(pick(SEEDS))); const n = 1 + int(3);
    for (let k = 0; k < n; k++) { const op = pick(['delete', 'replace', 'junk', 'nested']);
      if (op === 'delete') delete e[pick(KEYS)]; else if (op === 'replace') e[pick(KEYS)] = pick(ODDV); else if (op === 'junk') e['k' + int(99)] = pick(ODDV);
      else if (e.tool_input && typeof e.tool_input === 'object') e.tool_input[pick(['command', 'code', 'run_in_background'])] = pick(ODDV); }
    return e; });
  const res = await many(evs); const probs = [];
  evs.forEach((e, i) => { const v = dec(res[i]); const silentMust = (e.hook_event_name !== undefined && e.hook_event_name !== 'PreToolUse') || !GUARDED.includes(e.tool_name);
    if (v !== 'allow' && v !== 'deny') probs.push(v + ' for ' + JSON.stringify(e).slice(0, 120)); else if (silentMust && v !== 'allow') probs.push('answered a ' + e.hook_event_name + ' ' + e.tool_name + ': ' + JSON.stringify(e).slice(0, 100)); });
  expect('fuzz 150 events with fields deleted or changed to odd types', 'crash', 'high', probs.length ? probs.length + ' problems: ' + probs.slice(0, 2).join(' | ') : 'clean', 'clean', 'Never crash; an event that is not a PreToolUse of a guarded tool never gets an answer'); }

// byte fuzz: damaged copies of real events
{ const SEED_TXT = [bash('sleep 60'), repl('await sleep(60000)'), pollEv('fz2'), replPost('fz2', 'a'), ps('Get-Content a -Wait'), bash('ls')].map(e => JSON.stringify(e));
  const WEIRD = ['"', '\\', '{', '}', '[', ']', ',', ':', '\u0000', '\ufeff', '\u2028', '\ud800', '9'.repeat(400), 'null', 'true', '\n', '\r\n', '"\\u00'];
  const inputs = Array.from({ length: 150 }, () => { let s = pick(SEED_TXT); const n = 1 + int(4);
    for (let k = 0; k < n; k++) { const p = int(s.length + 1); const op = pick(['truncate', 'delete', 'dup', 'insert', 'replace']);
      if (op === 'truncate') s = s.slice(0, p); else if (op === 'delete') s = s.slice(0, p) + s.slice(p + 1 + int(20)); else if (op === 'dup') s = s.slice(0, p) + s.slice(p, p + 1 + int(30)) + s.slice(p);
      else if (op === 'insert') s = s.slice(0, p) + pick(WEIRD) + s.slice(p); else s = s.slice(0, p) + pick(WEIRD) + s.slice(p + 1); }
    return s; });
  const res = await many(inputs); const probs = []; inputs.forEach((s, i) => { const v = dec(res[i]); if (v !== 'allow' && v !== 'deny') probs.push(v + ' for ' + JSON.stringify(s).slice(0, 100)); });
  expect('fuzz 150 byte damaged events', 'crash', 'high', probs.length ? probs.length + ' problems: ' + probs.slice(0, 2).join(' | ') : 'clean', 'clean', 'Damaged input fails open or is judged; it never crashes or prints junk'); }

// text soup: random shell and script punctuation, 160 inputs
{ const TOK = ["'", '"', BT, '\\', '(', ')', '{', '}', '[', ']', '<', '<<', '<<-', '<<EOF', '<<"E"', '$', '$(', DOL + '{', ';', '&', '&&', '|', '#', '//', '/*', '*/', '=>', '\n', '\r\n', ' ', ' ', ' ', 'sleep ', '60 ', 'sleep(', '60000', ')', 'while ', 'do ', 'done ', 'for ', 'until ', 'await ', 'new Promise(', 'setTimeout(', 'setInterval(', 'timeout ', '/t ', 'tail -f ', 'Start-Sleep ', '@"', '"@', "@'", "'@", 'EOF\n', 'Promise.all([', 'async ', 'function ', 'bash -c ', 'rtk proxy ', 'sudo ', 'x', 'שלום'];
  const mk = () => { let s = ''; const n = 10 + int(300); for (let i = 0; i < n; i++) s += pick(TOK); return s; };
  const items = Array.from({ length: 160 }, (_, i) => i % 2 ? repl(mk()) : bash(mk()));
  const res = await many(items); const probs = []; items.forEach((e, i) => { const v = dec(res[i]); if (v !== 'allow' && v !== 'deny') probs.push(v + ' for ' + JSON.stringify(e.tool_input).slice(0, 100)); });
  expect('fuzz 160 inputs of random shell and script punctuation', 'crash', 'high', probs.length ? probs.length + ' problems: ' + probs.slice(0, 2).join(' | ') : 'clean', 'clean', 'No pile of quotes, braces, markers and wait words may crash or slow the hook'); }

// =====================================================================================================================
// J. model based state sequences: random starts, denied starts, ends, failures, Polls for a main caller and an agent caller,
//    checked against the spec rule (a Poll is allowed while a start has no end and is younger than 15 min (scriptMaxMs, issue #34; was 2 h), or within 3 s of the last start,
//    or while an end has no Poll reply (COLLECT) at or after it, for at most 10 min (issue #117: an END alone is no delivery)).
// =====================================================================================================================
// TIMES: the three big steps keep their old place against the cap: two steps of the first already pass it, the second is just under it, the third just over it (issue #34: were 3600017, 7000019, 7300031 against 2 h).
{ const TIMES = [13, 111, 777, 1433, 2501, 4001, 61003, 450017, 875019, 912531]; const IDS = ['a', 'b', 'c', 'd'];
  const wrong = []; let polls = 0, allows = 0, skipped = 0;
  for (let round = 0; round < 4; round++) {
    const dir = newDir(); const N = 24, K = 12; let now = T0;
    const fresh = () => ({ open: new Map(), last: -Infinity, end: -Infinity, col: -Infinity }); // end: newest END of an open start, col: newest Poll reply
    const model = Array.from({ length: N }, () => ({ main: fresh(), ag: fresh() }));
    for (let k = 0; k < K; k++) {
      now += pick(TIMES); const evs = [], after = [];
      for (let s = 0; s < N; s++) {
        const which = R() < 0.7 ? 'main' : 'ag'; const m = model[s][which]; const base = { session_id: 'mb' + round + '-' + s }; if (which === 'ag') base.agent_id = 'agent-' + s;
        const r = R(), id = pick(IDS);
        if (r < 0.30) { evs.push(replStart(base.session_id, id, base)); after.push(() => { m.open.set(id, now); m.last = now; }); }
        else if (r < 0.38) { evs.push(repl('await sleep(60000)', { ...base, tool_use_id: id })); after.push(() => {}); }
        else if (r < 0.62) { const known = [...m.open.keys()]; const eid = known.length && R() < 0.85 ? pick(known) : pick([...IDS, 'zz']); evs.push(replPost(base.session_id, eid, base, R() < 0.3 ? 'PostToolUseFailure' : 'PostToolUse')); after.push(() => { if (m.open.has(eid)) m.end = now; m.open.delete(eid); }); }
        else if (r < 0.72) { evs.push(pollPost(base.session_id, base)); after.push(() => { m.col = now; }); }
        else { evs.push(pollEv(base.session_id, base)); const le = now - m.last <= 3000, lt = now - m.last < 3000, oe = [...m.open.values()].some(at => now - at <= WAIT_MAX), ot = [...m.open.values()].some(at => now - at < WAIT_MAX);
          const un = m.col < m.end, ue1 = un && now - m.end <= UNDELIVERED_MS, ue2 = un && now - m.end < UNDELIVERED_MS; // issue #117: an END is undelivered until a Poll reply at or after it
          const a1 = le || oe || ue1, a2 = lt || ot || ue2; after.push(a1 === a2 ? { want: a1 ? 'allow' : 'deny', s, k, round, which } : { skip: true }); }
      }
      const res = await callMany(evs, { dir, now });
      res.forEach((r, i) => { const a = after[i]; if (typeof a === 'function') { a(); return; } if (a.skip) { skipped++; return; } polls++; const v = verdict(r, 4000); if (v === 'allow') allows++; if (v !== a.want) wrong.push('round ' + a.round + ' step ' + a.k + ' ' + a.which + ' caller ' + a.s + ' got ' + v + ' want ' + a.want); });
    } }
  info('model based sequences: ' + polls + ' Polls compared (' + allows + ' allowed), ' + skipped + ' skipped on a boundary');
  expect('model based sequences of starts, ends, failures and Polls', 'state_poison', 'high', wrong.length ? wrong.length + ' wrong: ' + wrong.slice(0, 3).join(' | ') : 'matches the model', 'matches the model', 'The state rule of the spec, checked on random sequences for a main caller and an agent caller at once');
  expect('model based sequences cover both answers', 'silent_lie', 'low', polls >= 60 && allows > 10 && allows < polls - 10 ? 'covered' : 'thin ' + allows + ' of ' + polls, 'covered', 'A model run that only ever allows or only ever denies would prove nothing'); }

info('attacks: ' + attacks + ', run time ' + Math.round((Date.now() - t00) / 1000) + ' s');
done('contract-and-fuzz');
