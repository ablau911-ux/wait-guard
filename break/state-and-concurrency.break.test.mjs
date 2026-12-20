// state-and-concurrency.break.test.mjs
// Burn test of wait-guard.mjs, area "state and concurrency": the Poll rule and its append-only log per caller.
// Run: node break/state-and-concurrency.break.test.mjs
// Every attack reaches the hook only through harness.mjs (private temp state dirs, fake clock). No real wait, no real Poll.
// Seeded logs are written into a private temp dir that the test itself just created. Nothing else is written, nothing is deleted.
// expect(name, kind, severity, observed, expected, why): a mismatch is a BREAK. A rule ambiguity is question(...), never expect(...).
import { pre, post, call, callMany, newDir, T0, expect as expectRaw, question as questionRaw, done } from './harness.mjs';
import { mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Test names stay plain (letters, digits, spaces): the wrappers strip every other character.
const plain = s => String(s).replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim();
const expect = (name, ...rest) => expectRaw(plain(name), ...rest);
const question = (name, ...rest) => questionRaw(plain(name), ...rest);

const D = newDir();             // shared state dir: every attack in it uses its own unique caller (session id)
const CAP = 900000;             // scriptMaxMs: 15 min (issue #34, 2026-12-20; was the spec's 2 h)
let n = 0;
const uid = p => p + '-' + (++n) + '-' + Math.random().toString(36).slice(2, 7);
const who = (p = 'w') => ({ session_id: uid(p) });
const rec = (kind, id, t) => JSON.stringify([kind, id, t]);
const v = r => r.decision + (r.code !== 0 ? ' exit' + r.code : '') + (r.stderr ? ' stderr' : '') + (r.validJson ? '' : ' badjson') + (r.timedOut ? ' timeout' : '');
const vt = r => v(r) + (r.ms >= 2000 ? ' slow' + r.ms + 'ms' : '');
const S = (ident, id, code = 'log(1)') => pre('REPL', { code }, { ...ident, tool_use_id: id });
const E = (ident, id, ev = 'PostToolUse') => post('REPL', { ...ident, tool_use_id: id }, ev);
const P = ident => pre('Poll', {}, { ...ident });
// The Poll reply that came back after a script ended: its PostToolUse hook writes the COLLECT row that delivers the END (issue 117: an END alone is no delivery).
const C = (ident, id = 'c') => post('Poll', { ...ident, tool_use_id: id });
const at = (ms, dir = D) => ({ now: T0 + ms, dir });
const poll = (ident, ms, dir = D) => v(call(P(ident), at(ms, dir)));
const files = d => readdirSync(d);
const logOf = d => readFileSync(join(d, files(d)[0]), 'utf8');
function seeded(ident, content) { const d = newDir(); call(S(ident, 'probe'), at(0, d)); writeFileSync(join(d, files(d)[0]), content); return d; }
const nameOf = ident => { const d = newDir(); call(S(ident, 'p'), at(0, d)); return files(d)[0]; };
const lines = text => text.split('\n').filter(Boolean);
const whole = (text, kinds) => lines(text).filter(l => { try { const j = JSON.parse(l); return Array.isArray(j) && j.length === 3 && kinds.includes(j[0]); } catch { return false; } }).length;
const snap = d => Object.fromEntries(files(d).map(f => [f, statSync(join(d, f)).isFile() ? readFileSync(join(d, f), 'utf8') : 'DIR']));

// ===================== A. log damage: the log is read back from disk; damage must not crash, hang or flip an answer
{ const w = who(); expect('A01 empty log file, Poll', 'silent_lie', 'high', poll(w, 1000, seeded(w, '')), 'deny', 'an empty log is no sign of a running script'); }
{ const w = who(); expect('A02 garbage-only log, Poll', 'silent_lie', 'high', poll(w, 1000, seeded(w, 'hello\n{{{\n[\n]]\n\u0000\u0000\nnull\n')), 'deny', 'garbage is no sign of a running script'); }
{ const w = who(); expect('A03 only a half START line, Poll', 'silent_lie', 'medium', poll(w, 1000, seeded(w, '["START","a",18000000')), 'deny', 'a cut-off record proves nothing'); }
{ const w = who(); const d = seeded(w, '["START","a",18000000'); call(S(w, 'b'), at(0, d));
  expect('A04 half line, then a real START: the new START must survive', 'state_poison', 'high', poll(w, 1000, d), 'allow', 'a cut-off line must not swallow the next record (the append starts on a new line)'); }
{ const w = who(); const d = seeded(w, rec('START', 'a', T0) + '\r\n');
  expect('A05 CRLF log with an open START', 'silent_lie', 'medium', poll(w, 10000, d), 'allow', 'a log with Windows line ends still shows the running script'); }
{ const w = who(); const d = seeded(w, rec('START', 'a', T0) + '\r\n' + rec('END', 'a', T0 + 1) + '\r\n');
  expect('A06a issue 117 CRLF log with START and END and no COLLECT', 'silent_lie', 'medium', poll(w, 10000, d), 'allow', 'an END alone is no delivery, also with Windows line ends'); }
{ const w = who(); const d = seeded(w, rec('START', 'a', T0) + '\r\n' + rec('END', 'a', T0 + 1) + '\r\n' + rec('COLLECT', 'c', T0 + 2) + '\r\n');
  expect('A06 CRLF log with START, END and the COLLECT that delivered it (issue 117)', 'silent_lie', 'medium', poll(w, 10000, d), 'deny', 'END and COLLECT are honoured with Windows line ends'); }
{ const big = 'x'.repeat(900000); const w = who(); const d = seeded(w, rec('START', big, T0) + '\n'); const r = call(P(w), at(10000, d));
  expect('A07 900 KB id, open START', 'hang', 'medium', vt(r), 'allow', 'a huge id is read in time and still counts as a running script');
  call(E(w, big), at(11000, d)); call(C(w), at(12000, d));
  expect('A08 900 KB id closed by its END', 'state_poison', 'medium', vt(call(P(w), at(20000, d))), 'deny', 'END with the same huge id closes it'); }
{ const garbage = {
    'time as text': rec('START', 'a', String(T0)), 'time null': '["START","a",null]', 'time NaN text': '["START","a",NaN]',
    'time 1e999': '["START","a",1e999]', 'time true': '["START","a",true]', 'time array': '["START","a",[' + T0 + ']]',
    'id number': '["START",7,' + T0 + ']', 'id object': '["START",{"a":1},' + T0 + ']', 'id array': '["START",["a"],' + T0 + ']',
    'four items': '["START","a",' + T0 + ',"x"]', 'two items': '["START","a"]', 'object not array': '{"0":"START","1":"a","2":' + T0 + '}',
    'nested array': '[["START","a",' + T0 + ']]', 'lowercase kind': '["start","a",' + T0 + ']', 'bare string': '"START"', 'null': 'null', 'empty array': '[]' };
  for (const [label, line] of Object.entries(garbage)) { const w = who(); expect('A09 garbage record, ' + label, 'silent_lie', 'medium', poll(w, 10000, seeded(w, line + '\n')), 'deny', 'a malformed record must not open a Poll'); } }
{ const w = who(); const junk = Array(2500).fill('{"x":1}\n[1,2]\ngarbage').join('\n'); const d = seeded(w, junk + '\n' + rec('START', 'a', T0) + '\n' + junk);
  expect('A10 one valid START among 15000 garbage lines', 'silent_lie', 'medium', vt(call(P(w), at(10000, d))), 'allow', 'the valid record is found between damaged lines'); }
{ const w = who(); const d = seeded(w, '  ["START" , "a" , ' + T0 + ' ]  \n');
  expect('A11 START with padding spaces', 'silent_lie', 'low', poll(w, 10000, d), 'allow', 'whitespace around valid JSON is valid JSON'); }
{ const w = who(); const d = seeded(w, rec('START', 'a', T0) + '\njunk\n' + rec('END', 'a', T0 + 1) + '\njunk\n' + rec('COLLECT', 'c', T0 + 2) + '\n');
  expect('A12 garbage between START and END does not undo the END (issue 117: its COLLECT follows)', 'state_poison', 'medium', poll(w, 10000, d), 'deny', 'END is honoured when damaged lines sit around it'); }
{ const w = who(); const parts = []; for (let i = 0; i < 100000; i++) { parts.push(rec('START', 'id' + i, T0 + i)); parts.push(rec('END', 'id' + i, T0 + i + 1)); if (i % 10 === 0) parts.push('junk'); }
  parts.push(rec('START', 'last', T0 + 100000)); const d = seeded(w, parts.join('\n') + '\n');
  expect('A13a 200,000-line log with one open START: answer and speed', 'resource', 'medium', vt(call(P(w), at(200000, d))), 'allow', 'spec: an answer within 2 s; the open script is found');
  call(E(w, 'last'), at(210000, d)); call(C(w), at(215000, d));
  expect('A13b same 200,000-line log after the last END', 'resource', 'medium', vt(call(P(w), at(220000, d))), 'deny', 'nothing runs any more, answered within 2 s'); }
let bytes14 = 0, ms14 = 0;
{ const w = who(); const parts = []; for (let i = 0; i < 500000; i++) { parts.push(rec('START', 'id' + i, T0 + i)); parts.push(rec('END', 'id' + i, T0 + i + 1)); }
  const text = parts.join('\n') + '\n'; bytes14 = text.length; const d = seeded(w, text); const r = call(P(w), at(2000000, d)); ms14 = r.ms;
  expect('A14 1,000,000-line log (500,000 scripts), Poll answer and speed', 'resource', 'low', vt(r), 'deny', 'spec: an answer within 2 s, however old the log is'); }
{ const w = who(); const d = seeded(w, '['.repeat(2000000) + '\n' + rec('START', 'a', T0) + '\n');
  expect('A15 a 2 MB line of nested brackets before a valid START', 'hang', 'medium', vt(call(P(w), at(10000, d))), 'allow', 'one hostile line must not hide the valid record or stall the hook'); }
{ const w = who(); const d = seeded(w, Buffer.concat([Buffer.from([0xff, 0xfe, 0x80, 0x0a]), Buffer.from(rec('START', 'a', T0) + '\n')]));
  expect('A16 invalid UTF-8 bytes before a valid START', 'silent_lie', 'low', poll(w, 10000, d), 'allow', 'binary damage must not hide the valid record'); }
{ const w = who(); const d = seeded(w, '\n'.repeat(5000000) + rec('START', 'a', T0) + '\n');
  expect('A17 5 million empty lines before a START', 'resource', 'low', vt(call(P(w), at(10000, d))), 'allow', 'blank lines are cheap and skipped'); }
{ const w = who(); const parts = []; for (let i = 0; i < 100000; i++) parts.push(rec('START', 'open' + i, T0 + i)); const d = seeded(w, parts.join('\n') + '\n');
  expect('A18 100,000 open STARTs, Poll speed', 'resource', 'low', vt(call(P(w), at(200000, d))), 'allow', 'many open scripts: still one answer within 2 s'); }

// ===================== B. identity: who is "this caller"
const B36 = 'abcdefghijklmnopqrstuvwxyz0123456789';
{ const a = { session_id: B36 + '-A-' + uid('x') }, b = { session_id: B36 + '-B-' + uid('x') }; call(S(a, 'x'), at(0));
  expect('B01 two session ids with the same first 36 characters: the other one Polls', 'silent_lie', 'high', poll(b, 1000) + '|' + poll(a, 1000), 'deny|allow', 'callers differ by full session id, not by its 36-character prefix'); }
{ const a = { session_id: B36 }, b = { session_id: B36 + 'x' }; call(S(a, 'x'), at(0));
  expect('B02 session id of exactly 36 characters vs the same plus one character', 'silent_lie', 'medium', poll(b, 1000) + '|' + poll(a, 1000), 'deny|allow', 'separate callers'); }
{ const w = { session_id: 'L'.repeat(100000) }; const d = newDir(); const r = call(S(w, 'x'), at(0, d));
  expect('B03 100,000-character session id: START, then Poll', 'crash', 'medium', v(r) + '|' + poll(w, 1000, d) + '|name<=100:' + (files(d)[0].length <= 100), 'allow|allow|name<=100:true', 'a long id must not break file naming'); }
{ const a = { session_id: 'שלום-😀-' + uid('u') }; call(S(a, 'x'), at(0)); const p = 'ש'.repeat(5);
  const b = { session_id: p + 'א' + uid('u') }, c = { session_id: p + 'ב' + uid('u') }; call(S(b, 'x'), at(0));
  expect('B04 unicode session ids: own Poll, and a look-alike caller', 'silent_lie', 'medium', poll(a, 1000) + '|' + poll(b, 1000) + '|' + poll(c, 1000), 'allow|allow|deny', 'ids that sanitize to the same file prefix are still different callers'); }
for (const [lab, pre0] of [['dot dot slash', '../../'], ['dot dot backslash', '..\\..\\'], ['drive path', 'C:\\Windows\\'], ['root path', '/etc/']]) { const base = newDir(); const state = join(base, 'state'); const w = { session_id: pre0 + uid('evil') };
  const r = call(S(w, 'x'), { now: T0, dir: state });
  expect('B05 path-like session id ' + lab + ' stays inside the state dir', 'state_poison', 'high', v(r) + '|' + poll(w, 1000, state) + '|base:' + files(base).join(',') + '|state files:' + files(state).length, 'allow|allow|base:state|state files:1', 'a session id must never choose where the log is written'); }
for (const name of ['CON', 'NUL', 'aux', 'COM1', 'LPT1', 'con.txt', 'a:b', 'a?b*c|d']) { const w = { session_id: name }; const d = newDir();
  expect('B06 reserved or illegal file name as session id ' + name, 'crash', 'medium', v(call(S(w, 'x'), at(0, d))) + '|' + poll(w, 1000, d), 'allow|allow', 'the id is only a name part, never the whole file name'); }
{ const out = []; for (const [label, ident] of [['empty', { session_id: '' }], ['missing', { session_id: undefined }], ['number', { session_id: 123 }]]) out.push(label + ': REPL ' + v(call(S(ident, 'x'), at(0))) + ', Poll right after ' + v(call(P(ident), at(500))));
  question('B07 session id empty, missing or not a string', out.join('; '), 'The hook cannot name a caller, so it records nothing and always denies a Poll. Real Claude Code always sends a string id, so only odd input is hit. My view: fine as is (no identity = no proof of a running script); the spec could say it in one line.'); }
{ const base = who(); call(S(base, 'x'), at(0));
  const nullAgent = poll({ ...base, agent_id: null }, 10000), emptyAgent = poll({ ...base, agent_id: '' }, 10000);
  const withNull = { ...who(), agent_id: null }; call(S(withNull, 'y'), at(0)); const absentAfterNull = poll({ session_id: withNull.session_id }, 10000);
  question('B08 agent_id null or empty vs absent', 'START without agent_id, Poll with agent_id null: ' + nullAgent + '; with "": ' + emptyAgent + '. START with agent_id null, Poll without agent_id: ' + absentAfterNull, 'The caller hash includes agent_id, so null, "" and absent are three different callers. The spec says agent_id is absent for the main session, so Claude Code should never send null or "". My view: only a risk if Claude Code ever changes the shape between Pre and Post events; treating null and "" like absent would be a cheap guard.'); }
{ const w = who(); const a = { ...w, transcript_path: 'C:/t/a.jsonl' }, b = { ...w, transcript_path: 'C:/t/b.jsonl' }; call(S(a, 'x'), at(0));
  expect('B09 same session, other transcript_path', 'silent_lie', 'medium', poll(b, 1000) + '|' + poll(a, 1000), 'deny|allow', 'caller = session_id + agent_id + transcript_path: another transcript is another caller'); }
{ const w = who(); const a = { ...w, transcript_path: 'C:/t/a.jsonl' }; call(S(a, 'x'), at(0));
  expect('B10 START with transcript_path, Poll without', 'silent_lie', 'medium', poll(w, 1000), 'deny', 'a missing transcript_path is a different caller'); }
{ const s = uid('Case'); const a = { session_id: s }, b = { session_id: s.toLowerCase() }; call(S(a, 'x'), at(0));
  expect('B11 session ids that differ only in letter case (Windows file names are case-blind)', 'silent_lie', 'medium', poll(b, 1000) + '|' + poll(a, 1000), 'deny|allow', 'different ids are different callers even on a case-insensitive disk'); }
{ const s = uid('shared'); const a = { session_id: s, agent_id: 'agent-1' }, b = { session_id: uid('other'), agent_id: 'agent-1' }; call(S(a, 'x'), at(0));
  expect('B12 same agent_id in another session', 'silent_lie', 'medium', poll(b, 1000) + '|' + poll(a, 1000), 'deny|allow', 'agent_id alone does not name a caller'); }
{ const w = { session_id: 'a\nb\u0000c"d\\e/' + uid('q') }; const d = newDir();
  expect('B13 session id with newline, NUL, quote and slashes', 'crash', 'medium', v(call(S(w, 'x'), at(0, d))) + '|' + poll(w, 1000, d), 'allow|allow', 'control characters in the id must not break the log or the file name'); }
{ const w = { session_id: uid('main') }; const sub = { ...w, agent_id: 'sub-1' }; call(S(sub, 'x'), at(0));
  expect('B14 a subagent START opens nothing for the main session, even inside 3 s', 'silent_lie', 'medium', poll(w, 500), 'deny', 'the main session does not ride on its subagent'); }

{ const w = { session_id: uid('main') }; call(S(w, 'x'), at(0));
  expect('B15 a main session START opens nothing for its subagent, even inside 3 s', 'silent_lie', 'medium', poll({ ...w, agent_id: 'sub-1' }, 500), 'deny', 'the subagent does not ride on the main session'); }

// ===================== C. storage faults: broken storage fails open, except that a Poll without readable state is denied
const aFile = join(newDir(), 'iamafile'); writeFileSync(aFile, 'x');
{ const w = who(); const r = call(S(w, 'x'), { now: T0, dir: aFile });
  expect('C01 state dir is a FILE: harmless REPL', 'crash', 'high', v(r) + '|stdout:' + r.stdout, 'allow|stdout:', 'broken storage fails open, exit 0, nothing on stderr'); }
{ const w = who(); const r = call(S(w, 'x', 'await sleep(60000)'), { now: T0, dir: aFile });
  expect('C02 state dir is a FILE: a REPL that waits is still denied', 'silent_lie', 'high', v(r), 'deny', 'the wait check does not need the state'); }
{ const w = who(); expect('C03 state dir is a FILE: Poll', 'silent_lie', 'high', v(call(P(w), { now: T0, dir: aFile })), 'deny', 'a Poll with no readable state is denied'); }
{ const w = who(); const r = call(E(w, 'x'), { now: T0, dir: aFile });
  expect('C04 state dir is a FILE: PostToolUse END', 'crash', 'high', v(r) + '|stdout:' + r.stdout, 'allow|stdout:', 'PostToolUse never prints, never fails'); }
{ const w = who(); const r = call(E(w, 'x', 'PostToolUseFailure'), { now: T0, dir: aFile });
  expect('C05 state dir is a FILE: PostToolUseFailure END', 'crash', 'high', v(r) + '|stdout:' + r.stdout, 'allow|stdout:', 'PostToolUseFailure never prints, never fails'); }
{ const w = who(); const d = newDir(); mkdirSync(join(d, nameOf(w)));
  const a = call(S(w, 'x'), at(0, d)), b = call(P(w), at(500, d)), c = call(E(w, 'x'), at(900, d));
  expect('C06 log path is a DIRECTORY: START / Poll / END', 'crash', 'high', v(a) + '|' + v(b) + '|' + v(c) + '|stdout:' + c.stdout, 'allow|deny|allow|stdout:', 'START and END fail open, a Poll without readable state is denied'); }
{ const w = who(); const sub = join(aFile, 'sub'); const a = call(S(w, 'x'), { now: T0, dir: sub }), b = call(P(w), { now: T0 + 500, dir: sub });
  expect('C07 state dir under a file (ENOTDIR)', 'crash', 'medium', v(a) + '|' + v(b), 'allow|deny', 'unwritable storage: REPL fails open, Poll is denied'); }
{ const w = who(); const sub = join(newDir(), 'bad<>|?*name'); const a = call(S(w, 'x'), { now: T0, dir: sub }); const c = call(E(w, 'x'), { now: T0, dir: sub });
  expect('C08 state dir name with illegal characters', 'crash', 'low', v(a) + '|' + v(c), 'allow|allow', 'a failed mkdir fails open and stays quiet'); }
{ const sub = join(newDir(), 'a', 'b', 'c'); const w = who(); const p = v(call(P(w), { now: T0, dir: sub }));
  expect('C09 missing state dir: a Poll denies and creates nothing', 'state_poison', 'low', p + '|exists:' + existsSync(sub), 'deny|exists:false', 'a read must not create folders'); }
{ const sub = join(newDir(), 'a', 'b', 'c'); const w = who(); const a = call(S(w, 'x'), { now: T0, dir: sub });
  expect('C10 missing nested state dir: START creates it, Poll allows', 'crash', 'medium', v(a) + '|' + v(call(P(w), { now: T0 + 1000, dir: sub })), 'allow|allow', 'the first START makes the folders'); }
{ const w = who(); const r = call(S(w, 'x', 'await sleep(60000)'), { now: T0, dir: join(aFile, 'sub') });
  expect('C11 state dir under a file: waiting REPL still denied, exit 0', 'silent_lie', 'high', v(r), 'deny', 'storage faults never hide a denial'); }

// ===================== D. time
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(100));
  expect('D01a issue 117 ended script nobody collected, Poll 2,999 ms after its start', 'silent_lie', 'medium', poll(w, 2999), 'allow', 'inside the 3 s same-reply window');
  expect('D02a issue 117 ended script nobody collected, Poll 3,001 ms after its start', 'silent_lie', 'high', poll(w, 3001), 'allow', 'an END is no delivery: the Poll that collects it is allowed until a Poll reply is recorded at or after the END'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(100)); call(C(w), at(150)); // the END is collected, so only the 3 s start window is left
  expect('D01 ended script, Poll 2,999 ms after its start', 'silent_lie', 'medium', poll(w, 2999), 'allow', 'inside the 3 s same-reply window');
  expect('D02 ended script, Poll 3,001 ms after its start', 'silent_lie', 'high', poll(w, 3001), 'deny', 'outside the 3 s window');
  question('D03 ended script, Poll exactly 3,000 ms after its start', poll(w, 3000), '"within 3 s" is read as inclusive by the hook (<=). My view: fine; say inclusive in the spec.'); }
{ const w = who(); call(S(w, 'a'), at(0));
  expect('D04 open START, Poll 15 min minus 1 ms', 'silent_lie', 'medium', poll(w, CAP - 1), 'allow', 'still inside 15 min');
  expect('D05 open START, Poll 15 min plus 1 ms', 'silent_lie', 'high', poll(w, CAP + 1), 'deny', 'a start with no end is forgotten after 15 min (issue #34, was 2 h)');
  question('D06 open START, Poll exactly 15 min after it', poll(w, CAP), '"forgotten after 15 min" read as: still counts at exactly 15 min (<=). My view: fine; one millisecond.'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(100));
  expect('D07 clock jumps back 1 h after the script ended: Poll', 'silent_lie', 'low', poll(w, -3600000), 'deny', 'one hour before the start is not "within 3 s" and nothing runs; root cause: now - lastStart is never bounded below, so a start in the future keeps the window open until the clock catches up'); }
{ const w = who(); call(S(w, 'a'), at(0));
  expect('D08 clock jumps back 1 h while the script runs: Poll', 'silent_lie', 'medium', poll(w, -3600000), 'allow', 'the script is still running'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(100));
  expect('D09 clock steps back 2 s after the script ended: Poll', 'silent_lie', 'low', poll(w, -2000), 'allow', 'within 3 s of the start'); }
{ const w = who(); const far = 3.15e11; call(S(w, 'a'), at(far)); call(E(w, 'a'), at(far + 100));
  expect('D10 a START written while the clock was 10 years ahead, ended, clock fixed: Poll', 'state_poison', 'low', poll(w, 60000), 'deny', 'a wrong clock once must not keep Polls open for years after the script ended (same root cause as D07: no lower bound on now - lastStart)'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(S(w, 'b'), at(CAP + 5000)); call(E(w, 'b'), at(CAP + 5100));
  expect('D11a issue 117 old open START plus a newer ended one nobody collected', 'silent_lie', 'medium', poll(w, CAP + 13000), 'allow', 'the old start is forgotten, the END of the new one is not delivered yet'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(S(w, 'b'), at(CAP + 5000)); call(E(w, 'b'), at(CAP + 5100)); call(C(w), at(CAP + 5200));
  expect('D11 old open START (15 min 5 s ago) plus a newer ended one 8 s ago', 'silent_lie', 'medium', poll(w, CAP + 13000), 'deny', 'the old start is forgotten, the new one ended and is out of the 3 s window'); }
{ const w = who(); const d = newDir(); const a = call(S(w, 'a'), { now: 'abc', dir: d }); const b = call(P(w), { now: 'abc', dir: d });
  const w2 = who(); call(S(w2, 'a'), at(0, d)); const c = call(P(w2), { now: 'abc', dir: d });
  question('D12 WAIT_GUARD_NOW is not a number', 'START ' + v(a) + ', Poll right after ' + v(b) + ', Poll for a valid open START ' + v(c) + ', log text ' + JSON.stringify(logOf(d).slice(0, 60)), 'The START is written with a null time and never read back, and every Poll is denied. The variable is only for tests. My view: low; falling back to the real clock would remove the case.'); }
{ const w = who(); const d = newDir(); const a = call(S(w, 'a'), { now: '', dir: d, env: { WAIT_GUARD_NOW: '' } }); const b = call(P(w), { now: '', dir: d, env: { WAIT_GUARD_NOW: '' } });
  expect('D13 real clock (no WAIT_GUARD_NOW): START then Poll', 'silent_lie', 'high', v(a) + '|' + v(b), 'allow|allow', 'without the test clock the hook uses Date.now() and the same-reply window works'); }

// ===================== E. order and ids
{ const w = who(); call(E(w, 'x'), at(0)); call(S(w, 'x'), at(100));
  question('E01 END arrives before its START (same id)', poll(w, 10000), 'The START opens a script that is treated as running for up to 15 min. Cannot happen with real hooks (START is written before the tool runs). My view: ignore; do not add code for it.'); }
{ const w = who(); call(S(w, 'x'), at(0)); call(S(w, 'x'), at(10)); call(E(w, 'x'), at(20)); call(C(w), at(30));
  expect('E02 two STARTs with one id, one END', 'silent_lie', 'low', poll(w, 10000), 'deny', 'one id is one script, one END closes it (also covers a hook registered twice)'); }
{ const w = who(); call(S(w, 'x'), at(0)); call(E(w, 'x'), at(10)); call(S(w, 'x'), at(20));
  expect('E03 START, END, START again with the same id', 'silent_lie', 'low', poll(w, 10000), 'allow', 'the second START is a running script'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(10)); call(E(w, 'a'), at(20)); call(S(w, 'b'), at(30));
  expect('E04 END twice, then a new START', 'silent_lie', 'low', poll(w, 10000), 'allow', 'a repeated END must not eat a later START'); }
for (const [la, a, lb, b] of [['missing', undefined, 'null', null], ['null', null, 'empty', ''], ['empty', '', 'missing', undefined]]) { const w = who(); call(S(w, a), at(0)); call(E(w, b), at(10)); call(C(w), at(20));
  expect('E05 START id ' + la + ' and END id ' + lb + ' pair up', 'silent_lie', 'low', poll(w, 10000), 'deny', 'missing, null and empty ids all mean "no id" and pair'); }
{ const w = who(); call(S(w, 'x'), at(0)); call(E(w, undefined), at(10));
  expect('E06 START with an id, END without one', 'silent_lie', 'low', poll(w, 10000), 'allow', 'an END for another id does not close the script'); }
{ const w = who(); call(S(w, 7), at(0));
  expect('E07 REPL with a numeric tool_use_id, then Poll 10 s later', 'silent_lie', 'low', poll(w, 10000), 'allow', 'the REPL was allowed and is running; the hook writes the START but never reads it back (id must be a string). Exotic: real ids are toolu_ strings'); }
{ const w = who(); call(S(w, { a: 1 }), at(0));
  expect('E08 REPL with an object tool_use_id, then Poll 10 s later', 'silent_lie', 'low', poll(w, 10000), 'allow', 'same as E07 for an object id'); }
for (const [lab, id] of [['newline', 'line\nbreak'], ['U+2028', 'sep\u2028arator'], ['lone surrogate', 'lone\ud800surrogate'], ['quote and backslash', 'quote"and\\slash'], ['empty', '']]) { const w = who(); call(S(w, id), at(0)); const open = poll(w, 10000); call(E(w, id), at(10)); call(C(w), at(15)); const closed = poll(w, 20000);
  expect('E09 unusual id with ' + lab, 'state_poison', 'medium', open + '|' + closed, 'allow|deny', 'any string id opens and closes cleanly'); }
{ const w = who(); for (let i = 0; i < 4; i++) call(S(w, 'o' + i), at(i)); call(E(w, 'o2'), at(10)); call(E(w, 'o0'), at(11)); call(E(w, 'o3'), at(12));
  const a = poll(w, 10000); call(E(w, 'o1'), at(13)); call(C(w), at(14)); expect('E10 four scripts, closed in a shuffled order', 'silent_lie', 'medium', a + '|' + poll(w, 20000), 'allow|deny', 'the last open script keeps the Poll open, then none'); }

// ===================== F. concurrency: real parallel hook processes
{ const d = newDir(); const w = who(); const ids = Array.from({ length: 50 }, (_, i) => 'id' + i);
  const rs = await callMany(ids.map(id => S(w, id)), at(0, d));
  expect('F01 50 STARTs of one caller at one instant: every call clean', 'crash', 'high', rs.filter(r => v(r) !== 'allow').length, 0, 'parallel appends must not crash or print');
  expect('F02 same: 50 whole START lines in the log', 'state_poison', 'high', whole(logOf(d), ['START']) + '/' + lines(logOf(d)).length, '50/50', 'no record lost, none torn, no junk line');
  const rs2 = await callMany(ids.slice(0, 49).map(id => E(w, id)), at(100, d));
  expect('F03 49 ENDs at one instant: all clean, 99 whole lines', 'state_poison', 'high', rs2.filter(r => v(r) !== 'allow').length + '|' + whole(logOf(d), ['START', 'END']) + '/' + lines(logOf(d)).length, '0|99/99', 'no END lost');
  const a = poll(w, 10000, d); call(E(w, 'id49'), at(200, d)); call(C(w), at(300, d)); const b = poll(w, 10000, d);
  expect('F04 after 49 of 50 ENDs one script is open, after the 50th none', 'silent_lie', 'high', a + '|' + b, 'allow|deny', 'every END counted exactly once'); }
{ const d = newDir(); const w = who(); const a = Array.from({ length: 25 }, (_, i) => 'a' + i), b = Array.from({ length: 25 }, (_, i) => 'b' + i);
  await callMany(a.map(id => S(w, id)), at(0, d));
  const rs = await callMany([...a.map(id => E(w, id)), ...b.map(id => S(w, id))], at(100, d));
  expect('F05 25 ENDs and 25 new STARTs of one caller at one instant', 'state_poison', 'high', rs.filter(r => v(r) !== 'allow').length + '|' + whole(logOf(d), ['START', 'END']) + '/' + lines(logOf(d)).length + '|' + poll(w, 10000, d), '0|75/75|allow', 'mixed writers lose nothing; the b scripts are open');
  await callMany(b.map(id => E(w, id)), at(200, d));
  const grown = whole(logOf(d), ['START', 'END']) + '/' + lines(logOf(d)).length; // before the collection below adds its row
  call(C(w), at(300, d));
  expect('F06 then 25 ENDs of the b scripts and the Poll reply that collected them (issue 117): Poll', 'silent_lie', 'high', poll(w, 10000, d) + '|' + grown, 'deny|100/100', 'all closed'); }
{ const d = newDir(); const ws = Array.from({ length: 50 }, () => who('m'));
  const rs = await callMany(ws.map(w => S(w, 'x')), at(0, d));
  expect('F07 50 callers START at one instant: clean, 50 log files', 'state_poison', 'high', rs.filter(r => v(r) !== 'allow').length + '|files:' + files(d).length, '0|files:50', 'each caller owns one file');
  const ps = await callMany(ws.map(w => P(w)), at(10000, d));
  expect('F08 their 50 Polls at one instant', 'silent_lie', 'high', ps.map(v).filter(x => x !== 'allow').length, 0, 'every caller has its own open script');
  await callMany(ws.map(w => E(w, 'x')), at(11000, d));
  await callMany(ws.map(w => C(w)), at(12000, d)); // issue 117: an END is delivered by a Poll reply, not by itself
  const ps2 = await callMany(ws.map(w => P(w)), at(20000, d));
  expect('F09 after the 50 ENDs, the 50 Polls at one instant', 'silent_lie', 'high', ps2.map(v).filter(x => x !== 'deny').length, 0, 'nothing runs any more'); }
{ const w = who(); const parts = []; for (let i = 0; i < 20000; i++) { parts.push(rec('START', 'o' + i, T0 + i)); parts.push(rec('END', 'o' + i, T0 + i + 1)); } parts.push(rec('START', 'keep', T0)); const d = seeded(w, parts.join('\n') + '\n');
  let bad = 0, total = 0, dirty = 0;
  for (let wave = 0; wave < 7; wave++) { const inputs = []; for (let i = 0; i < 30; i++) inputs.push(P(w)); for (let i = 0; i < 10; i++) inputs.push(i % 2 ? E(w, 'w' + wave + '-' + i) : S(w, 'w' + wave + '-' + i));
    const rs = await callMany(inputs, at(50000, d)); for (let i = 0; i < 30; i++) { total++; if (rs[i].decision !== 'allow') bad++; } for (const r of rs) if (v(r) !== r.decision) dirty++; }
  expect('F10 210 Polls while 70 appends hit the same 40,000-line log: every Poll allowed', 'silent_lie', 'high', bad + '/' + total, '0/210', 'the open script "keep" never closes; a torn read must not hide it');
  expect('F11 same run: every call exit 0, no stderr, valid JSON', 'crash', 'high', dirty, 0, 'no reading or writing race may leak an error'); }
{ const base = newDir(); const sub = join(base, 'not', 'yet'); const ws = Array.from({ length: 40 }, () => who('r'));
  const rs = await callMany(ws.map(w => S(w, 'x')), { now: T0, dir: sub });
  expect('F12 40 callers START at once while the state dir does not exist', 'crash', 'high', rs.filter(r => v(r) !== 'allow').length + '|files:' + files(sub).length, '0|files:40', 'the folder race (mkdir recursive) must not fail any call'); }
{ const d = newDir(); const w = who(); const big = n => 'z'.repeat(100000) + n; const rs = await callMany(Array.from({ length: 30 }, (_, i) => S(w, big(i))), at(0, d));
  const ls = lines(logOf(d)); const ok = ls.filter(l => { try { const j = JSON.parse(l); return j[0] === 'START' && j[1].length > 99999; } catch { return false; } }).length;
  expect('F13 30 parallel STARTs with 100 KB ids: no line torn or mixed', 'state_poison', 'medium', rs.filter(r => v(r) !== 'allow').length + '|' + ok + '/' + ls.length, '0|30/30', 'large single appends stay whole'); }
{ let startFirst = 0, danglingAfter = 0; for (let k = 0; k < 20; k++) { const d = newDir(); const w = who('same'); await callMany([S(w, 'x'), E(w, 'x')], at(0, d)); call(C(w), at(100, d)); if (poll(w, 10000, d) === 'allow') danglingAfter++; else startFirst++; }
  question('F14 START and END of one id at one instant (20 rounds)', 'START won the file order ' + startFirst + ' times, END first ' + danglingAfter + ' times (then the script counts as running for 15 min)', 'Impossible with real hooks (the START is written before the tool runs, the END after). My view: ignore.'); }
{ let denied = 0; for (let k = 0; k < 20; k++) { const d = newDir(); const w = who('race'); const rs = await callMany([S(w, 'x'), P(w)], at(0, d)); if (rs[1].decision === 'deny') denied++; }
  question('F15 REPL START and the Poll of the same reply at one instant (20 rounds)', denied + ' of 20 Polls denied', 'If Claude Code runs the PreToolUse hooks of one reply in parallel, the Poll can read the log before the START is written and is denied although the spec says allow. The outcome depends on the process race. Live evidence (probe log, 2026-12-18 13:31): in 7 real replies the Poll PreToolUse came 74 to 106 ms after the REPL PreToolUse, one after the other, so the race did not occur live. My view: low risk; the 3 s rule cannot help if Claude Code ever runs the hooks of one reply in parallel.'); }

// ===================== G. sequences from real life
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(100));
  expect('G01 script ended, result not yet delivered, the model Polls 5 s later (issue 117)', 'silent_lie', 'high', poll(w, 5000), 'allow', 'The END hook fires when the script settles; the result reaches the model in a later Poll reply, and this Poll is the one that fetches it.');
  call(C(w), at(5100));
  expect('G01b the same caller after the Poll reply that collected the END (issue 117)', 'silent_lie', 'high', poll(w, 6000), 'deny', 'a COLLECT at or after the END delivers it'); }
{ const w = who(); call(S(w, 'a'), at(0)); const a = poll(w, 14 * 60000), b = poll(w, 16 * 60000);
  expect('G02 START that never gets an END (session restarted, user pressed Esc, permission refused, another hook denied the REPL after this one recorded START): Poll 14 min later, Poll 16 min later', 'silent_lie', 'high', a + '|' + b, 'allow|deny', 'Issue #34 decision (2026-12-20): an open START counts as running for at most 15 min (the REPL stops a script at 10 min, plus margin), not 2 h, so a START that never gets an END is not a free pass for idle Polls of that caller for 2 h. Evidence, live state dir read-only 2026-12-18 13:33: of 688 recorded STARTs, at least 1 never got an END although 82 later events followed in the same log; about 0.15 percent, so a session with 500 scripts has roughly even odds of one.'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(S(w, 'b'), at(1000)); call(E(w, 'b'), at(1100));
  expect('G03 a dangling START plus a later normal script that ended: Poll 10 s later', 'silent_lie', 'medium', poll(w, 10000), 'allow', 'the first script is still unmatched, so the answer stays allow until 15 min (issue #34, was 2 h)'); }
{ const w = who(); expect('G04 PostToolUse END with no START at all: Poll', 'silent_lie', 'medium', (call(E(w, 'x'), at(0)), poll(w, 10000)), 'deny', 'an END alone is no running script'); }
{ const w = who(); call(S(w, 'x'), at(0)); const f = call(post('Poll', { session_id: w.session_id, tool_use_id: 'p1' }, 'PostToolUseFailure'), at(100)); const g = call(post('Poll', { session_id: w.session_id, tool_use_id: 'p2' }), at(200));
  expect('G05 PostToolUseFailure and PostToolUse for Poll change nothing and print nothing', 'silent_lie', 'medium', v(f) + '|' + f.stdout + '|' + v(g) + '|' + g.stdout + '|' + poll(w, 10000), 'allow||allow||allow', 'only REPL events touch the state; the open script stays open'); }
for (const [tool, input] of [['REPL', { code: 'await sleep(60000)' }], ['Bash', { command: 'sleep 120' }], ['PowerShell', { command: 'Start-Sleep 99' }], ['mcp__serena__execute_shell_command', { command: 'sleep 99' }], ['Poll', {}]]) {
  for (const ev of ['PostToolUse', 'PostToolUseFailure']) { const r = call(post(tool, { session_id: uid('post'), tool_input: input }, ev), at(0));
    expect('G06 ' + ev + ' for ' + tool + ' prints nothing', 'silent_lie', 'high', v(r) + '|' + r.stdout, 'allow|', 'no decision output on PostToolUse events, whatever the tool input says'); } }
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a', 'PostToolUseFailure'), at(100)); call(S(w, 'b'), at(200)); call(E(w, 'b', 'PostToolUseFailure'), at(300)); call(C(w), at(400));
  expect('G07 two failed scripts (PostToolUseFailure) close both', 'silent_lie', 'medium', poll(w, 10000), 'deny', 'failure is an end'); }
{ const w = who(); const a = call(S(w, 'a', 'await sleep(60000)'), at(0)); const b = call(P(w), at(100));
  expect('G08 a REPL denied for waiting opens no Poll window', 'silent_lie', 'high', v(a) + '|' + v(b), 'deny|deny', 'a denied script is not running'); }

{ const w = who(); const d = newDir(); call(S(w, 'a'), at(0, d)); const r = call(post('REPL', { ...w, tool_use_id: 'a', tool_response: { stdout: 'o'.repeat(900000) } }), at(5000, d)); call(C(w), at(6000, d));
  expect('G09 an END with a 900 KB tool_response closes the script, in time', 'hang', 'medium', vt(r) + '|' + r.stdout + '|' + poll(w, 20000, d), 'allow||deny', 'a big script result does not slow or lose the END'); }
for (const [lab, resp] of [['null', null], ['string', 'done'], ['array', [1, 2]], ['missing', undefined]]) { const w = who(); const d = newDir(); call(S(w, 'a'), at(0, d)); const r = call(post('REPL', { ...w, tool_use_id: 'a', tool_response: resp }), at(5000, d)); call(C(w), at(6000, d));
  expect('G10 an END with tool_response ' + lab + ' closes the script', 'silent_lie', 'low', v(r) + '|' + poll(w, 20000, d), 'allow|deny', 'the shape of the result never decides about the END'); }

// ===================== H. append-only, never delete, growth
{ const d = newDir(); const w = who(); call(S(w, 'a'), at(0, d)); const f = join(d, files(d)[0]); const before = readFileSync(f, 'utf8');
  call(S(w, 'b'), at(5, d)); call(E(w, 'a'), at(9, d)); const after = readFileSync(f, 'utf8');
  expect('H01 the log only grows by exactly the new records', 'state_poison', 'high', after.startsWith(before) && after.slice(before.length) === '\n' + rec('START', 'b', T0 + 5) + '\n' + rec('END', 'a', T0 + 9), true, 'append-only, one line per event'); }
{ const d = newDir(); const w = who(); const x = who(); mkdirSync(join(d, 'sub')); writeFileSync(join(d, 'notes.txt'), 'keep me'); writeFileSync(join(d, 'sub', 'inner.txt'), 'inner'); call(S(x, 'k'), at(0, d)); const before = snap(d);
  call(S(w, 'a'), at(0, d)); call(P(w), at(10, d)); call(P(who()), at(10, d)); call(E(w, 'a'), at(20, d)); call(S(w, 'z', 'await sleep(60000)'), at(30, d));
  const after = snap(d); const unchanged = Object.keys(before).filter(k => k !== 'sub' && after[k] === before[k]).length === Object.keys(before).filter(k => k !== 'sub').length;
  expect('H02 foreign files and other callers\' logs stay untouched, only one new file', 'state_poison', 'high', unchanged + '|new:' + (files(d).length - Object.keys(before).length), 'true|new:1', 'the hook never deletes or rewrites what it did not write'); }
{ const d = newDir(); const w = who(); call(S(w, 'a'), at(0, d)); const before = snap(d);
  for (let i = 0; i < 10; i++) { call(P(w), at(100 * i, d)); call(P(who()), at(100 * i, d)); } call(P(w), { now: T0, dir: join(d, 'nope') });
  expect('H03 Polls (allowed and denied) write nothing', 'state_poison', 'medium', JSON.stringify(snap(d)) === JSON.stringify(before) && !existsSync(join(d, 'nope')), true, 'a Poll only reads'); }
{ const d = newDir(); const before = JSON.stringify(snap(d)); call(S(who(), 'a', 'await sleep(60000)'), at(0, d)); call(S(who(), 'a', 'while (1) { await sleep(1000) }'), at(0, d));
  expect('H04 denied REPLs write nothing', 'state_poison', 'medium', JSON.stringify(snap(d)) === before, true, 'a denied script is not recorded'); }
// #53 tracks REPL and MCP calls. #49–#52 and #117 record delivery on Poll.
{ const d = newDir(); const w = who();
  call(post('Bash', { ...w, tool_input: { command: 'ls' } }), at(0, d));
  const empty = files(d).length === 0;
  call(C(w, 'delivery'), at(0, d));
  const collected = files(d).length === 1 && JSON.stringify(lines(logOf(d))) === JSON.stringify([rec('COLLECT', 'delivery', T0)]);
  const before = JSON.stringify(snap(d));
  call(post('Read', w), at(0, d));
  expect('H05 only Poll records delivery', 'state_poison', 'medium', empty && collected && JSON.stringify(snap(d)) === before, true, 'Bash and Read write nothing and Poll writes one COLLECT'); }
{ const d = newDir(); const w = who(); let sizes = []; for (let i = 0; i < 5; i++) { call(S(w, 'id' + i), at(i, d)); call(E(w, 'id' + i), at(i + 1, d)); sizes.push(statSync(join(d, files(d)[0])).size); }
  const steps = sizes.slice(1).map((s, i) => s - sizes[i]); expect('H06 every START plus END adds the same small amount, one file only', 'runaway', 'low', files(d).length + '|' + new Set(steps).size + '|max step <= 130:' + (Math.max(...steps) <= 130), '1|1|max step <= 130:true', 'growth per script is constant and small'); }
{ question('H07 growth without end', 'a 1,000,000-line log (' + (bytes14 / 1e6).toFixed(1) + ' MB) made a Poll take ' + ms14 + ' ms; every REPL adds 2 lines (about 80 bytes) forever, and every caller (every subagent) leaves its own file', 'The spec forbids deleting or rewriting, so the log and the file count only grow, and a Poll reads the whole log. Fine for one session (thousands of scripts = under 1 MB). My view: accept; if the owner wants a bound, the OS temp cleaner is the only safe one, or a daily new log file per caller written by the START only (no delete).'); }

// ===================== I. malformed hook input never breaks the state
for (const [label, input] of [['empty stdin', ''], ['cut-off JSON', '{"hook_event_name":"PreToolUse","tool_name":"Poll","session_id":"x"'], ['JSON null', 'null'], ['JSON array', '[]'], ['JSON number', '5'], ['JSON string', '"Poll"']]) { const d = newDir(); const r = call(input, at(0, d));
  expect('I01 malformed input ' + label, 'crash', 'high', v(r) + '|stdout:' + r.stdout + '|files:' + files(d).length, 'allow|stdout:|files:0', 'fail open, exit 0, quiet, no state written'); }
{ const w = who(); const d = newDir(); call(S(w, 'a'), at(0, d)); const r = call(pre('Poll', { pad: 'x'.repeat(900000) }, { ...w }), at(10000, d));
  expect('I02 a 900 KB Poll with an open script', 'hang', 'medium', vt(r), 'allow', 'a large input still gets its answer within 2 s'); }
{ const w = who(); const d = newDir(); const r = call(pre('REPL', { code: 'log(1);\n'.repeat(110000) }, { ...w, tool_use_id: 'big' }), at(0, d));
  expect('I03 a 880 KB allowed script is recorded and opens the Poll', 'hang', 'medium', vt(r) + '|' + poll(w, 10000, d), 'allow|allow', 'big code is read once, START still written'); }

// ===================== J. issue 117: an END is never a delivery (synthetic times; START at 0)
{ const w = who(); call(S(w, 'a'), at(0)); call(C(w, 'c1'), at(3500)); call(E(w, 'a'), at(5500));
  expect('J01 a status-only Poll reply, then the END: the next Poll is allowed (known answer a)', 'silent_lie', 'high', poll(w, 7300), 'allow', 'the Poll reply came before the END, so it delivered nothing of it');
  call(C(w, 'c2'), at(7400));
  expect('J02 after the Poll reply that came after the END, a Poll is a wait (known answer a)', 'silent_lie', 'high', poll(w, 9000), 'deny', 'a COLLECT at or after the END delivers it'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(3800)); call(C(w), at(3900));
  expect('J03 the Poll reply that carries the settle comes right after the END: the next Poll is a wait (known answer b)', 'silent_lie', 'high', poll(w, 10000), 'deny', 'the Poll reply was recorded after the END'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(300));
  expect('J04 a script that ended after 0.3 s and no Poll since: one Poll is allowed (known answer c)', 'silent_lie', 'high', poll(w, 5000), 'allow', 'an END is no delivery');
  call(C(w), at(5100));
  expect('J05 after that Poll reply collected it, the next Poll is a wait (known answer c)', 'silent_lie', 'high', poll(w, 6000), 'deny', 'a COLLECT at or after the END delivers it'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(E(w, 'a'), at(5000)); call(C(w), at(5000));
  expect('J06 a Poll reply at the very time of the END delivers it', 'silent_lie', 'medium', poll(w, 6000), 'deny', 'at or after, not only after'); }
{ const w = who(); call(S(w, 'a'), at(0)); call(C(w), at(4999)); call(E(w, 'a'), at(5000));
  expect('J07 a Poll reply 1 ms before the END delivers nothing of it', 'silent_lie', 'medium', poll(w, 6000), 'allow', 'the END is newer than the last Poll reply'); }
{ const d = newDir(); const w = who(); call(S(w, 'a'), at(0, d)); call(E(w, 'a'), at(100, d));
  expect('J08 the hook writes only the END row for a script end, no COLLECT', 'state_poison', 'high', lines(logOf(d)).map(l => JSON.parse(l)[0]).join(','), 'START,END', 'a REPL END is never a delivery'); }

console.log('bytes14=' + bytes14 + ' ms14=' + ms14);
done('state-and-concurrency');
