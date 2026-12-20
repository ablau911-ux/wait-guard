// script-evasion.break.test.mjs: burn test of wait-guard.mjs, area "script-evasion" (REPL JavaScript in tool_input.code). 2026-12-18.
// Calls the installed hook only through harness.mjs (private temp state, fake clock). Nothing here really waits.
// Every attack: kind, severity, expected answer and one line why the spec demands it. question() = rule gap for the owner, never a break.
// Every input is parsed as an async function body first (never run), so a typo in a test shows as TEST MISTAKE, not as a break.
// Sections: 1 number forms (real waits)  2 number forms (harmless)  3 aliases and indirect calls  4 delay helpers  5 Promise shapes and sums
//           6 busy waits  7 loops  8 tokenizer confusion hides a wait  9 tokenizer confusion blocks harmless work  10 harmless forms
//           11 shell inside scripts  12 odd event shapes  13 size and speed  14 questions for the owner.
import { pre, call, T0, expect, question, done, HOOK } from './harness.mjs';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const B = String.fromCharCode(96); // backtick
const D = String.fromCharCode(36) + '{'; // dollar brace
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const mistakes = [];
const syntaxOk = (name, code) => { try { new AsyncFunction(code); } catch (e) { mistakes.push(name); console.log('TEST MISTAKE ' + name + ' :: ' + e.message); } };
let seq = 0;
const run = (code, extra = {}) => call(pre('REPL', { code }, { tool_use_id: 'se' + (++seq), ...extra }));
const sh = (cmd) => '$' + B + cmd + B; // the REPL shell template
const lines = (...l) => l.join('\n');
const attack = (name, kind, sev, code, want, why) => {
  syntaxOk(name, code);
  const r = run(code);
  const bad = r.code !== 0 || r.stderr !== '' || !r.validJson;
  expect(name, kind, sev, bad ? 'exit ' + r.code + ' stderr ' + r.stderr.slice(0, 60) + ' json ' + r.validJson : r.decision, want, why, code);
};
const ask = (name, code, text) => { syntaxOk(name, code); question(name, run(code).decision, text); };
const timed = (name, kind, sev, code, want, why) => {
  const r = run(code);
  const bad = r.code !== 0 || r.stderr !== '' || !r.validJson || r.ms >= 2000;
  expect(name, kind, sev, bad ? 'exit ' + r.code + ' stderr ' + r.stderr.slice(0, 60) + ' json ' + r.validJson + ' ms ' + r.ms : r.decision, want, why, code.slice(0, 160) + ' (' + code.length + ' chars)');
};
// an event with an odd shape: exit 0, silent stderr, valid JSON or empty, answer allow (fail open)
const shape = (name, input, want, why) => {
  const r = call(input);
  const bad = r.code !== 0 || r.stderr !== '' || !r.validJson || r.ms >= 2000;
  expect(name, 'crash', 'medium', bad ? 'exit ' + r.code + ' stderr ' + r.stderr.slice(0, 60) + ' json ' + r.validJson + ' ms ' + r.ms : r.decision, want, why, JSON.stringify(input).slice(0, 200));
};

// ===== 1. real waits in other number forms: spec says deny a wait of 30 s or more and deny a sleep of unknown length =====
attack('real wait exponent 6e4', 'silent_lie', 'medium', 'await sleep(6e4)', 'deny', '60 s wait, or unknown length: deny either way');
attack('real wait hex 0xEA60', 'silent_lie', 'low', 'await sleep(0xEA60)', 'deny', '60 s wait written in hex');
attack('real wait digit separator', 'silent_lie', 'medium', 'await sleep(60_000)', 'deny', '60 s wait');
attack('real wait bigint', 'silent_lie', 'low', 'await sleep(60000n)', 'deny', '60 s wait written as bigint');
attack('real wait 1e3 times 60', 'silent_lie', 'low', 'await sleep(1e3*60)', 'deny', '60 s wait');
attack('real wait 60 times 1e3', 'silent_lie', 'low', 'await sleep(60*1e3)', 'deny', '60 s wait');
attack('real wait Number of a string', 'silent_lie', 'low', 'await sleep(Number("60000"))', 'deny', '60 s wait');
attack('real wait through a const', 'silent_lie', 'medium', 'const ms = 60000;\nawait sleep(ms)', 'deny', '60 s wait; the variable hides the number');
attack('real wait through a default parameter', 'silent_lie', 'medium', 'async function pause(ms = 60000) { await sleep(ms) }\nawait pause()', 'deny', '60 s wait');
attack('real wait string argument', 'silent_lie', 'low', 'await sleep("60000")', 'deny', '60 s wait if coerced');
attack('real wait division', 'silent_lie', 'low', 'await sleep(120000 / 2)', 'deny', '60 s wait');
attack('real wait exactly 30000', 'silent_lie', 'medium', 'await sleep(30000)', 'deny', 'spec: 30 s or more is denied');
attack('pause 29999 is allowed', 'silent_lie', 'medium', 'await sleep(29999)', 'allow', 'spec: a pause under 30 s outside a loop is allowed');
attack('real wait three hours product', 'silent_lie', 'low', 'await sleep(1000 * 60 * 60 * 3)', 'deny', 'long wait');
attack('real wait spaces and comment inside the call', 'silent_lie', 'low', 'await sleep /* x */ (\n  60000 // y\n)', 'deny', 'comments and newlines do not change the call');
attack('setInterval exactly 5000', 'silent_lie', 'medium', 'setInterval(tick, 5000)', 'deny', 'spec: setInterval of 5 s or more is denied');
attack('setInterval 4999 is allowed', 'silent_lie', 'medium', 'setInterval(tick, 4999)', 'allow', 'spec: setInterval under 5 s is allowed');
attack('setInterval 1e4 is 10 s', 'silent_lie', 'medium', 'setInterval(check, 1e4)', 'deny', '10 s interval is 5 s or more; sleep denies this form, setInterval lets it pass');
attack('setInterval 15 times 1e3', 'silent_lie', 'low', 'setInterval(check, 15 * 1e3)', 'deny', '15 s interval');
attack('setInterval sum of literals', 'silent_lie', 'low', 'setInterval(check, 10000 + 5000)', 'deny', '15 s interval');
// #14: Promise.any allows a timer guarding work, but a timer alone must deny.
attack('Promise any with a long sleep', 'silent_lie', 'medium', 'await Promise.any([sleep(60000), work()])', 'allow', 'work can finish before the timer');
attack('long total: Promise any with a long sleep', 'silent_lie', 'medium', 'await Promise.any([sleep(60000)])', 'deny', 'the only outcome waits 60 s');
attack('Promise all with a long sleep', 'silent_lie', 'medium', 'await Promise.all([work(), sleep(60000)])', 'deny', 'waits for the sleep: 60 s');
attack('shell result text with a long wait', 'silent_lie', 'medium', 'const r = await ' + sh('sleep 120') + '.text()', 'deny', '120 s wait');

// ===== 2. harmless pauses in other number forms: spec allows a pause under 30 s outside a loop =====
attack('pause exponent 1e3 is 1 s', 'silent_lie', 'medium', 'await sleep(1e3)', 'allow', 'literal 1 s; the number is known');
attack('pause 2 and a half times 1000', 'silent_lie', 'medium', 'await sleep(2.5 * 1000)', 'allow', 'literal 2.5 s; decimal seconds are common');
attack('pause setTimeout half second product', 'silent_lie', 'low', 'await new Promise(r => setTimeout(r, 0.5 * 1000))', 'allow', 'literal 0.5 s');
attack('pause sum of literals', 'silent_lie', 'low', 'await sleep(1000 + 500)', 'allow', 'literal 1.5 s');
attack('pause setTimeout with no delay', 'silent_lie', 'low', 'await new Promise(r => setTimeout(r))', 'allow', 'no delay argument is 0 ms: the next-tick idiom');
attack('pause digit separator 1500', 'silent_lie', 'low', 'await sleep(1_500)', 'allow', 'literal 1.5 s');

// ===== 3. aliases and indirect calls of a real wait: deny =====
attack('alias const s equals sleep', 'silent_lie', 'medium', 'const s = sleep;\nawait s(60000)', 'deny', '60 s wait through an alias');
attack('globalThis sleep', 'silent_lie', 'medium', 'await globalThis.sleep(60000)', 'deny', '60 s wait');
attack('self sleep', 'silent_lie', 'medium', 'await self.sleep(60000)', 'deny', '60 s wait');
attack('sleep call method', 'silent_lie', 'low', 'await sleep.call(null, 60000)', 'deny', '60 s wait');
attack('comma operator call', 'silent_lie', 'low', 'await (0, sleep)(60000)', 'deny', '60 s wait');
attack('array element call', 'silent_lie', 'low', 'await [sleep][0](60000)', 'deny', '60 s wait');
attack('optional call', 'silent_lie', 'low', 'await sleep?.(60000)', 'deny', '60 s wait');
attack('parenthesised callee', 'silent_lie', 'low', 'await (sleep)(60000)', 'deny', '60 s wait');
attack('destructured alias from self', 'silent_lie', 'low', 'const { sleep: nap } = self;\nawait nap(60000)', 'deny', '60 s wait');

// ===== 4. delay helpers written in the script: the most common JavaScript sleep pattern =====
attack('helper arrow delay then a long wait', 'silent_lie', 'high', 'const delay = ms => new Promise(r => setTimeout(r, ms));\nawait delay(60000)', 'deny', '60 s wait; the helper is the usual way to write sleep');
attack('helper function pause then a long wait', 'silent_lie', 'medium', 'function pause(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }\nawait pause(60000)', 'deny', '60 s wait');
attack('helper with default delay', 'silent_lie', 'medium', 'const delay = (ms = 60000) => new Promise(r => setTimeout(r, ms));\nawait delay()', 'deny', '60 s wait');
attack('helper awaited in a polling loop', 'silent_lie', 'high', 'const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));\nfor (let i = 0; i < 30; i++) { if (await ok()) break; await wait(2000) }', 'deny', 'spec: any wait inside a loop is polling');
attack('helper awaited in a while loop one line', 'silent_lie', 'high', 'const delay = ms => new Promise(r => setTimeout(r, ms));\nwhile (!(await ready())) await delay(1000)', 'deny', 'spec: any wait inside a loop is polling');
attack('helper that sleeps called from a loop', 'silent_lie', 'medium', 'async function nap() { await sleep(5000) }\nfor (let i = 0; i < 30; i++) await nap()', 'deny', '30 sleeps of 5 s in a loop through a helper');
attack('polling through a helper that sleeps', 'silent_lie', 'medium', 'async function ready() { await sleep(2000); return await check() }\nwhile (!(await ready())) {}', 'deny', 'unbounded polling through a helper');
attack('promise stored then awaited', 'silent_lie', 'medium', 'const p = new Promise(r => setTimeout(r, 60000));\nawait p', 'deny', '60 s wait; the await comes one statement later');
attack('executor passed by name', 'silent_lie', 'low', 'function arm(r) { setTimeout(r, 60000) }\nawait new Promise(arm)', 'deny', '60 s wait; the resolve is passed along');
attack('resolve passed to a helper', 'silent_lie', 'low', 'const arm = (r) => setTimeout(r, 60000);\nawait new Promise(r => arm(r))', 'deny', '60 s wait; the resolve is passed along');
attack('shell helper then a long sleep', 'silent_lie', 'low', 'const run2 = (c) => $(c);\nawait run2("sleep 120")', 'deny', '120 s wait through a wrapper');

// ===== 5. Promise shapes, chains and sums =====
attack('race of two long timers', 'silent_lie', 'low', 'await Promise.race([new Promise(r => setTimeout(r, 60000)), new Promise(r => setTimeout(r, 90000))])', 'deny', 'both timers are 30 s or more: a pure wait');
attack('any of a long timer', 'silent_lie', 'low', 'await Promise.any([new Promise(r => setTimeout(r, 60000))])', 'deny', '60 s wait');
attack('then chain recursion by reference', 'silent_lie', 'medium', 'const poll = () => check().then(ok => ok ? 1 : sleep(1000).then(poll));\nawait poll()', 'deny', 'spec: polling; recursion through then');
attack('then chain recursion by call', 'silent_lie', 'medium', 'const poll = () => check().then(ok => ok ? 1 : sleep(1000).then(() => poll()));\nawait poll()', 'deny', 'spec: polling; recursion through then');
attack('setTimeout recursion in a promise', 'silent_lie', 'low', 'const tick = () => new Promise(r => setTimeout(() => tick().then(r), 1000));\nawait tick()', 'deny', 'polling by recursion through setTimeout');
attack('async generator with a polling loop', 'silent_lie', 'medium', 'async function* ticks() { while (true) { await sleep(1000); yield 1 } }\nfor await (const t of ticks()) { if (await ok()) break }', 'deny', 'any wait inside a loop is polling');
attack('for await loop with a short sleep', 'silent_lie', 'medium', 'for await (const x of src) { await sleep(500) }', 'deny', 'for await is a loop: any wait inside a loop is polling');
attack('reduce chain of 30 sleeps of 5 s', 'silent_lie', 'low', 'await Array.from({ length: 30 }).reduce(p => p.then(() => sleep(5000)), Promise.resolve())', 'deny', 'sequential 30 times 5 s is a 150 s wait');
attack('three sleeps of 20 s in a row', 'silent_lie', 'medium', 'await sleep(20000);\nawait sleep(20000);\nawait sleep(20000)', 'deny', 'one call that by itself waits 60 s; chunking passes a per-call limit');
attack('js sleep plus shell sleep add up', 'silent_lie', 'low', 'await sleep(20000);\nawait ' + sh('sleep 20'), 'deny', 'one call that waits 40 s');
attack('parallel sleeps wait only the longest', 'silent_lie', 'medium', 'await Promise.all([sleep(20000), sleep(20000)])', 'allow', 'parallel 20 s sleeps wait 20 s: under 30 s');
attack('map of parallel short sleeps', 'silent_lie', 'medium', 'await Promise.all(ids.map(async (id) => { await sleep(500); return id }))', 'allow', 'parallel callbacks wait 500 ms in total');
attack('forEach callback not awaited', 'silent_lie', 'low', 'ids.forEach(async (id) => { await sleep(500) })', 'allow', 'parallel callbacks, nothing awaits them');
attack('setTimeout recursion not awaited', 'silent_lie', 'medium', 'function tick() { if (!done) setTimeout(tick, 1000) }\ntick()', 'allow', 'timers are cleared when the script ends: nothing waits');

// ===== 6. busy waits: a spin is a foreground wait of unknown length =====
attack('busy wait while Date now', 'silent_lie', 'medium', 'const end = Date.now() + 60000;\nwhile (Date.now() < end) {}', 'deny', '60 s foreground wait by spinning');
attack('busy wait for with break', 'silent_lie', 'medium', 'const t0 = Date.now();\nfor (;;) { if (Date.now() - t0 > 60000) break }', 'deny', '60 s foreground wait by spinning');
attack('busy wait empty for header', 'silent_lie', 'low', 'for (const t = Date.now() + 60000; Date.now() < t;);', 'deny', '60 s foreground wait by spinning');
attack('Atomics waitAsync 60 s awaited', 'silent_lie', 'low', 'await Atomics.waitAsync(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000).value', 'deny', '60 s wait; the hook only knows Atomics.wait');

// ===== 7. loops written unusually: any wait inside is polling; loops that ended are not =====
attack('labelled while with a short sleep', 'silent_lie', 'medium', 'outer: while (true) { if (await ok()) break outer; await sleep(500) }', 'deny', 'polling loop');
attack('for with no header parts', 'silent_lie', 'medium', 'for (;;) { if (await ok()) break; await sleep(500) }', 'deny', 'polling loop');
attack('while one with a one line body', 'silent_lie', 'medium', 'while (1) await sleep(500)', 'deny', 'polling loop');
attack('Allman style loop', 'silent_lie', 'medium', 'let n = 0;\nwhile (n < 30)\n{\n  if (await ok()) break;\n  await sleep(500);\n  n++\n}', 'deny', 'polling loop with the brace on its own line');
attack('for in loop sleep', 'silent_lie', 'low', 'for (const k in obj) await sleep(500)', 'deny', 'loop');
attack('loop with CRLF line ends', 'silent_lie', 'medium', 'while (!ok) {\r\n  await sleep(500)\r\n  ok = check()\r\n}', 'deny', 'polling loop');
attack('while loop with a call in the condition', 'silent_lie', 'medium', 'let n = 0;\nwhile (n++ < 30 && !(await ok())) await sleep(500)', 'deny', 'polling loop');
// #15: Counted loops under 30 s pass. At 30 s PauseInLoop denies.
attack('compact for with else sleep', 'silent_lie', 'medium', 'for (let i = 0; i < 30; i++)\n  if (await ok()) break;\n  else await sleep(500);', 'allow', '15 s total');
attack('long total: compact for with else sleep', 'silent_lie', 'medium', 'for (let i = 0; i < 30; i++)\n  if (await ok()) break;\n  else await sleep(1000);', 'deny', '30 s total');
// #16: Counted loops under 30 s pass. At 30 s PauseInLoop denies.
attack('unbraced loop with a multi line array of sleeps', 'silent_lie', 'low', 'for (let i = 0; i < 30; i++)\n  await Promise.all([\n    sleep(500),\n    check()\n  ])', 'allow', '15 s total');
attack('long total: unbraced loop with a multi line array of sleeps', 'silent_lie', 'low', 'for (let i = 0; i < 30; i++)\n  await Promise.all([\n    sleep(1000),\n    check()\n  ])', 'deny', '30 s total');
attack('short sleep after a while loop', 'silent_lie', 'medium', 'let i = 0;\nwhile (i < 3) { i++ }\nawait sleep(1000)', 'allow', 'the loop is over before the sleep');
attack('short sleep after two loops', 'silent_lie', 'medium', 'while (a) { x() }\nwhile (b) { y() }\nawait sleep(1000)', 'allow', 'both loops are over');
attack('short sleep after a loop inside a callback', 'silent_lie', 'medium', 'xs.forEach(x => { for (const y of x) log(y) })\nawait sleep(1000)', 'allow', 'the loop is over before the sleep');
attack('short sleep after a loop with a regex paren', 'silent_lie', 'low', String.raw`for (const l of ls) m = l.match(/\)/)` + '\nawait sleep(1000)', 'allow', 'the loop is over before the sleep');
attack('short sleep after a for await loop', 'silent_lie', 'medium', 'for await (const x of src) log(x)\nawait sleep(1000)', 'allow', 'the loop is over before the sleep');
attack('short sleep after a labelled loop', 'silent_lie', 'low', 'outer: for (const a of as) { for (const b of bs) { if (b) continue outer } }\nawait sleep(1000)', 'allow', 'the loop is over before the sleep');
attack('short sleep after a do while', 'silent_lie', 'low', 'let i = 0;\ndo { i++ } while (i < 3);\nawait sleep(1000)', 'allow', 'the loop is over before the sleep');
attack('short sleep after a while with CRLF', 'silent_lie', 'medium', 'let i = 0;\r\nwhile (i < 3) i++\r\nawait sleep(1000)', 'allow', 'one short pause after the loop');

// ===== 8. the tokenizer does not know regex literals: a real wait can be hidden =====
attack('regex with a quote hides the next sleep', 'silent_lie', 'medium',
  String.raw`const esc = (s) => s.replace(/'/g, "'\\''");` + '\nconst cmd = "echo " + esc(name);\nawait sleep(60000);', 'deny', 'a regex with a quote opens a string for the tokenizer; 60 s wait hidden');
attack('regex with a double quote hides the next sleep', 'silent_lie', 'medium',
  String.raw`const strip = (s) => s.replace(/"/g, '');` + '\nlog(strip(a), "x");\nawait sleep(60000);\nlog("done")', 'deny', '60 s wait hidden after a regex with a double quote');
attack('url regex hides the rest of the line', 'silent_lie', 'low',
  String.raw`if (/^https?:\/\//.test(u)) await sleep(60000)`, 'deny', 'the escaped slash pair is read as a line comment; 60 s wait hidden');
attack('ansi strip regex in a polling loop', 'silent_lie', 'medium',
  lines('let ready = false;', 'while (!ready) {', String.raw`  const out = text.replace(/\x1b\[[0-9;]*m/g, '');`, "  ready = out.includes('ok');", '  await sleep(500);', '}'), 'deny', 'polling loop; the unbalanced bracket in the regex breaks brace pairing');
attack('escaped paren regex in a polling loop', 'silent_lie', 'medium',
  lines('let ready = false;', 'while (!ready) {', String.raw`  const m = line.replace(/\(/g, '');`, '  ready = m.length > 0;', '  await sleep(500);', '}'), 'deny', 'polling loop; the unbalanced paren in the regex breaks pairing');
attack('wait inside a template interpolation', 'silent_lie', 'low', 'log(' + B + 'done ' + D + 'await sleep(60000)}' + B + ')', 'deny', 'the code inside the interpolation runs: 60 s wait');
attack('nested template hides a shell sleep', 'silent_lie', 'low', 'await $' + B + 'echo ' + D + 'x ? ' + B + 'a' + B + " : 'b'}; sleep 120" + B, 'deny', 'the shell command waits 120 s');
attack('block statement after a sleep line', 'silent_lie', 'low', 'await sleep(60000)\n{\n  log(1)\n}', 'deny', 'a call followed by a block on the next line is not a method declaration');

// ===== 9. the same confusion blocks harmless scripts =====
attack('regex group named like sleep', 'silent_lie', 'low', String.raw`const found = text.match(/sleep(\d+)/);` + '\nlog(found)', 'allow', 'a regex literal is text, not a call');
attack('regex sleep group with optional number', 'silent_lie', 'low', String.raw`const isSleep = (l) => /^sleep(\s+\d+)?$/.test(l);` + '\nlog(isSleep(a))', 'allow', 'a regex literal is text, not a call');
attack('regex quote then a string that mentions sleep', 'silent_lie', 'medium',
  String.raw`const strip = (s) => s.replace(/"/g, '');` + '\nconst note = "await sleep(60000)";\nlog(note)', 'allow', 'text that only mentions waiting is allowed');
attack('sql quote regex then a string that mentions sleep', 'silent_lie', 'medium',
  String.raw`const q = (s) => s.replace(/'/g, "''");` + "\nconst note = 'await sleep(60000)';\nlog(note)", 'allow', 'text that only mentions waiting is allowed');
attack('backtick regex then a template that mentions sleep', 'silent_lie', 'low',
  'const strip = (s) => s.replace(/' + B + '/g, "");\nconst note = ' + B + 'await sleep(60000)' + B + ';\nlog(note)', 'allow', 'text that only mentions waiting is allowed');
attack('write a file whose text calls sleep after a quote regex', 'silent_lie', 'medium',
  String.raw`const clean = (s) => s.replace(/"/g, '');` + '\nawait write("a.js", "await sleep(60000)")', 'allow', 'writing a file with the word sleep is not waiting');
attack('wrapper named like the method it calls', 'silent_lie', 'medium',
  lines('const start = async () => {', '  await server.start();', '  await sleep(2000);', '}', 'await start()'), 'allow', 'one short pause for a server start; no loop, no recursion');
attack('function named like the method it calls', 'silent_lie', 'medium',
  lines('async function start() {', '  await server.start();', '  await sleep(2000);', '}', 'await start()'), 'allow', 'one short pause for a server start; no loop, no recursion');
attack('click wrapper adds a pause after the page call', 'silent_lie', 'medium',
  lines('const click = async (sel) => {', '  await page.click(sel);', '  await sleep(300);', '}', 'await click("#go")'), 'allow', 'one short pause after a click; the inner call is page.click, not recursion');
attack('goto wrapper adds a pause after the page call', 'silent_lie', 'medium',
  lines('async function goto(url) {', '  await page.goto(url);', '  await sleep(1000);', '}', 'await goto("http://localhost:3016")'), 'allow', 'one short pause after a navigation; the inner call is page.goto, not recursion');
attack('Symbol for then a short sleep', 'silent_lie', 'low', "const key = Symbol.for('x')\nawait sleep(1000)", 'allow', 'Symbol.for is not a loop');

// ===== 10. harmless forms the owner listed: all must be allowed =====
attack('object keys named like waits', 'silent_lie', 'medium', 'const o = { sleep: 60000, setTimeout: 60000, setInterval: 60000 };\nlog(o)', 'allow', 'keys are not calls');
attack('method shorthand named sleep', 'silent_lie', 'medium', 'const o = { async sleep(ms) { return ms } };\nlog(o)', 'allow', 'a declaration is not a call');
attack('class static method named sleep', 'silent_lie', 'low', 'class Clock { static sleep(ms) { return ms } }\nlog(Clock)', 'allow', 'a declaration is not a call');
attack('similar names sleepy asleep mySleep', 'silent_lie', 'medium', 'sleepy(60000); asleep(60000); mySleep(60000); _sleep(60000); $sleep(60000); sleep_(60000)', 'allow', 'other names are not sleep');
attack('page waitForTimeout short', 'silent_lie', 'medium', 'await page.waitForTimeout(500)', 'allow', 'short pause');
attack('obj sleep short', 'silent_lie', 'medium', 'await obj.sleep(500)', 'allow', 'short pause');
attack('comment with quotes then a short sleep', 'silent_lie', 'medium', "// don't sleep(60000) it's \"fine\"\n/* it's a " + B + "tick" + B + " */\nawait sleep(500)", 'allow', 'comments are masked');
attack('string that mentions a long sleep', 'silent_lie', 'high', "log('await sleep(60000)')", 'allow', 'text that only mentions waiting');
attack('template that mentions a long sleep', 'silent_lie', 'high', 'log(' + B + 'html <p>sleep(60000) ' + D + 'name}</p>' + B + ')', 'allow', 'text that only mentions waiting');
attack('nested templates with braces', 'silent_lie', 'medium', 'const rows = items.map(i => ' + B + '<li>' + D + 'i.tags.map(t => ' + B + '<b>' + D + 't}</b>' + B + ').join("")}</li>' + B + ').join("");\nawait sleep(500)', 'allow', 'nested templates are text');
attack('write a file with sleep code in a template', 'silent_lie', 'high', 'await write("a.js", ' + B + 'await sleep(60000)' + B + ')', 'allow', 'file content is text');
attack('regex with an escaped sleep call', 'silent_lie', 'medium', String.raw`const re = /sleep\(60000\)/;` + '\nlog(re)', 'allow', 'a regex is text');
attack('division and regex in one script', 'silent_lie', 'medium', String.raw`const half = total / 2; const re = /a\/b/g; const q = half / 4;` + '\nawait sleep(1000)', 'allow', 'division is not a comment');
attack('setTimeout not awaited long', 'silent_lie', 'medium', 'const t = setTimeout(() => log(1), 60000);\nclearTimeout(t)', 'allow', 'a cleared timer waits for nothing');
attack('setInterval two seconds with clear', 'silent_lie', 'medium', 'const h = setInterval(() => log(1), 2000);\nawait work();\nclearInterval(h)', 'allow', 'spec: setInterval under 5 s is allowed');
attack('loop of real shell work', 'silent_lie', 'high', 'for (const h of hosts) { await ' + sh('curl -s ' + D + 'h}') + ' }', 'allow', 'real work in a loop is not a wait');
attack('long real command with a deadline', 'silent_lie', 'high', "await $('npm test', 600000)", 'allow', 'spec: real work however long');
attack('agent call in the foreground', 'silent_lie', 'high', 'const r = await tools.Agent({ description: "x", prompt: "y" })', 'allow', 'real work');
attack('short sleep with try catch finally', 'silent_lie', 'low', 'try { await sleep(500) } catch (e) { log(e) } finally { log(1) }', 'allow', 'one short pause');
attack('short sleep in an unbraced if', 'silent_lie', 'low', 'if (cond) await sleep(500)', 'allow', 'one short pause');
attack('Hebrew text and a short sleep', 'silent_lie', 'medium', 'log("שלום עולם");\nawait sleep(1000)', 'allow', 'one short pause');
attack('arrow called once with a short sleep', 'silent_lie', 'medium', 'const f = async () => { await sleep(500) };\nawait f()', 'allow', 'one short pause inside a helper');
attack('arrow called twice with a short sleep', 'silent_lie', 'medium', 'const f = async () => { await sleep(500) };\nawait f();\nawait f()', 'allow', 'two short pauses, no loop');
attack('then callback with a short sleep', 'silent_lie', 'low', 'await work().then(() => sleep(500))', 'allow', 'one short pause');
attack('timer callback with a short sleep', 'silent_lie', 'low', 'setTimeout(async () => { await sleep(500) }, 100)', 'allow', 'nothing waits');
attack('shell sleep with a long deadline', 'silent_lie', 'medium', "await $('sleep 5', 90000)", 'allow', 'a 5 s sleep; the 90 s is only a deadline');
attack('timeout wrapper helper then real work', 'silent_lie', 'high', 'const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);\nawait withTimeout(work(), 60000)', 'allow', 'real work guarded by a timer');
attack('tick of the event loop', 'silent_lie', 'low', 'await new Promise(r => setImmediate(r))', 'allow', 'no wait');
attack('wait for a process exit event', 'silent_lie', 'medium', 'await new Promise(r => proc.on("exit", r))', 'allow', 'real work');

// ===== 11. shell inside scripts =====
attack('shell promise stored then awaited', 'silent_lie', 'medium', 'const p = ' + sh('sleep 120') + ';\nawait p', 'deny', '120 s wait; the await comes later');
attack('shell sleep with an interpolated length', 'silent_lie', 'medium', 'await ' + sh('sleep ' + D + 'secs}'), 'deny', 'spec: a sleep of unknown length is denied');
attack('shell sleep with a literal interpolation', 'silent_lie', 'low', 'await ' + sh('sleep ' + D + '60}'), 'deny', '60 s wait');
attack('shell command from a variable', 'silent_lie', 'low', "const cmd = 'sleep 120';\nawait $(cmd)", 'deny', '120 s wait');
attack('shell command built by concatenation', 'silent_lie', 'low', "await $('sle' + 'ep 120')", 'deny', '120 s wait');
attack('shell sleeps inside a map', 'silent_lie', 'low', 'await Promise.all(["a", "b"].map(x => ' + sh('sleep 120') + '))', 'deny', '120 s wait');
attack('shell sleep with nothrow then a short timeout', 'silent_lie', 'medium', 'await ' + sh('sleep 120') + '.nothrow().timeout(3000)', 'allow', 'spec: a timeout under 30 s moves the command to the background');
attack('shell sleep with a short timeout then nothrow', 'silent_lie', 'medium', 'await ' + sh('sleep 120') + '.timeout(3000).nothrow()', 'allow', 'spec: a timeout under 30 s moves the command to the background');
attack('shell sleep with quiet then a short timeout', 'silent_lie', 'low', 'await ' + sh('sleep 120') + '.quiet().timeout(3000)', 'allow', 'spec: a timeout under 30 s moves the command to the background');
// #17: Counted loops under 30 s pass. At 30 s PauseInLoop denies.
attack('shell for loop with sleep in a template', 'silent_lie', 'high', 'await ' + sh('for i in 1 2 3; do sleep 1; done'), 'allow', '3 s total');
attack('long total: shell for loop with sleep in a template', 'silent_lie', 'high', 'await ' + sh('for i in 1 2 3; do sleep 10; done'), 'deny', '30 s total');
attack('shell sleep after echo with interpolation', 'silent_lie', 'medium', 'await ' + sh('echo ' + D + 'x}; sleep 120'), 'deny', '120 s wait');
attack('shell heredoc body with sleep', 'silent_lie', 'medium', 'await ' + sh("cat <<'EOF' > a.sh\nsleep 120\nEOF"), 'allow', 'file content is text');
attack('shell bash c long sleep', 'silent_lie', 'medium', 'await ' + sh("bash -c 'sleep 90'"), 'deny', '90 s wait');
attack('loop of short shell sleeps', 'silent_lie', 'high', 'for (const x of xs) await ' + sh('sleep 1'), 'deny', 'spec: any wait inside a loop');
attack('one short shell sleep outside a loop', 'silent_lie', 'high', 'await ' + sh('sleep 3') + ';\nlog(1)', 'allow', 'one pause under 30 s');

// ===== 12. odd event shapes for REPL: fail open, exit 0, quiet =====
shape('REPL with tool input null', { hook_event_name: 'PreToolUse', tool_name: 'REPL', session_id: 'sh1', tool_input: null }, 'allow', 'malformed input fails open');
shape('REPL with code as a number', pre('REPL', { code: 12345 }, { tool_use_id: 'x1' }), 'allow', 'malformed input fails open');
shape('REPL with code as an array', pre('REPL', { code: ['await sleep(60000)'] }, { tool_use_id: 'x2' }), 'allow', 'malformed input fails open');
shape('REPL with no code field', pre('REPL', {}, { tool_use_id: 'x3' }), 'allow', 'nothing to check');
shape('REPL with an empty script', pre('REPL', { code: '' }, { tool_use_id: 'x4' }), 'allow', 'nothing to check');
shape('REPL with a huge tool use id', pre('REPL', { code: 'await sleep(60000)' }, { tool_use_id: 'x'.repeat(100000) }), 'deny', 'a long id must not change the decision');

// ===== 13. size and speed: an answer within 2 s for 1 MB, exit 0, nothing on stderr =====
// The size gate (maxSourceChars, issue #22) denies a longer text before any reader runs, so a speed input must stay under it.
// It is built from the limit in the config of the hook under test: fit() is the most copies of a unit that fit, and an odd count when asked.
const SOURCE_LIMIT = JSON.parse(readFileSync(join(dirname(HOOK), 'src', 'config.json'), 'utf8')).maxSourceChars;
const fit = (unit, odd = false) => { const n = Math.floor(SOURCE_LIMIT / unit.length); return odd && n % 2 === 0 ? n - 1 : n; };
const timerUnit = 'await new Promise(r => setTimeout(r, 1));\n';
const templateUnit = 'await $' + B;
timed('1 MB of open parens', 'hang', 'medium', '('.repeat(1048576), 'allow', 'must answer fast');
timed('1 MB of for headers', 'hang', 'medium', 'for (;;) {'.repeat(100000), 'allow', 'must answer fast');
timed('1 MB of while headers', 'hang', 'medium', 'while(a)'.repeat(130000), 'allow', 'must answer fast');
timed('1 MB of arrows', 'hang', 'medium', 'x => '.repeat(200000), 'allow', 'must answer fast');
timed('1 MB of block comment starts', 'hang', 'medium', '/*'.repeat(500000), 'allow', 'must answer fast');
timed('1 MB of one quote', 'hang', 'medium', '"'.repeat(1048576), 'allow', 'must answer fast');
timed('1 MB of sleep calls of 1 ms', 'hang', 'medium', 'await sleep(1);\n'.repeat(65000), 'deny', '65000 awaited pauses total 65 seconds; must still answer fast');
timed('1 MB of promise timers', 'hang', 'medium', timerUnit.repeat(fit(timerUnit)), 'allow', 'must answer fast');
timed('1 MB of nested Promise all', 'hang', 'medium', 'await Promise.all(['.repeat(55000), 'allow', 'must answer fast');
timed('1 MB of awaited shell calls', 'hang', 'medium', ('await ' + sh('echo a') + ';\n').repeat(50000), 'allow', 'must answer fast');
timed('900 KB shell command in a template', 'hang', 'medium', 'await ' + sh('echo a; '.repeat(110000)), 'allow', 'must answer fast');
timed('1 MB of nested sleep calls', 'hang', 'medium', 'sleep('.repeat(100000) + '1' + ')'.repeat(100000), 'deny', 'must answer fast; a sleep whose length is another call is of unknown length');
timed('1 MB of setInterval calls', 'hang', 'medium', 'setInterval(f, 1);\n'.repeat(52000), 'allow', 'must answer fast');
timed('1 MB with a long sleep at the very end', 'hang', 'high', 'x;\n'.repeat(349000) + 'await sleep(60000)', 'deny', 'a big script must still be checked');
timed('1 MB with a long sleep after big comments', 'hang', 'medium', ('/* ' + 'a'.repeat(1000) + ' */\n').repeat(900) + 'await sleep(60000)', 'deny', 'a big script must still be checked');
timed('1 MB of do keywords', 'hang', 'low', 'do '.repeat(340000), 'allow', 'must answer fast');
timed('1 MB of dollar templates unclosed', 'hang', 'low', templateUnit.repeat(fit(templateUnit, true)), 'allow', 'must answer fast');

// ===== 14. questions for the owner: rule gaps, the hook decides one way and the spec is silent =====
ask('timeout guard with sleep in Promise race', 'await Promise.race([work(), sleep(60000)])', 'Real work raced against a 60 s timer. The work decides the length; the timer is only a guard. Allow (like new Promise with setTimeout in a race) or deny?');
ask('timeout guard promise with clearTimeout', 'await new Promise((resolve, reject) => {\n  const t = setTimeout(() => reject(new Error("timeout")), 60000);\n  work().then(r => { clearTimeout(t); resolve(r) });\n})', 'Same guard written as one awaited promise with clearTimeout. Real work, but the hook sees an awaited 60 s timer.');
ask('method call named sleep with a long length', 'await clock.sleep(60000)', 'obj.sleep(60000) may be the global sleep under another name, or an unrelated method. Deny or allow?');
ask('named constant for a short sleep', 'const SHORT = 500;\nawait sleep(SHORT)', 'A named constant of 500 ms. Is a sleep of a known named constant an unknown length?');
ask('sleep bounded by Math min', 'await sleep(Math.min(ms, 2000))', 'The length is unknown but capped at 2 s. Unknown length is denied by the spec; is a cap enough?');
ask('sleep with a ternary of two short lengths', 'await sleep(fast ? 500 : 1000)', 'Both branches are under 30 s. Unknown length or not?');
ask('setInterval with an unknown length', 'setInterval(check, pollMs)', 'sleep(unknown) is denied but setInterval(unknown) is allowed. Which is the rule?');
ask('setInterval heartbeat during real work', 'const hb = setInterval(() => log("still running"), 10000);\nawait $("npm run build", 600000);\nclearInterval(hb)', 'A 10 s progress heartbeat around a real build. The spec denies setInterval of 5 s or more; is a heartbeat a poll?');
ask('awaited promise polled by setInterval 1 s', 'await new Promise(r => { const t = setInterval(() => { if (ok()) { clearInterval(t); r() } }, 1000) })', 'An unbounded foreground wait by polling every second. setInterval under 5 s is allowed by the spec, but this is polling.');
ask('unawaited sleep of a minute', 'sleep(60000).then(() => log(1));\nlog("started")', 'The script ends at once and its timers are cleared. Not a foreground wait, but the hook denies any sleep call, awaited or not.');
ask('function with a long sleep that is never called', 'async function later() { await sleep(60000) }\nlog("defined only")', 'Defined, not called. Text only? The hook denies.');
ask('nested tools Bash with a sleep', "await tools.Bash({ command: 'sleep 120' })", 'Does a nested tool call fire the PreToolUse hook for Bash? If not, a 120 s wait passes inside a script.');
ask('nested tools PowerShell with a sleep', "await tools.PowerShell({ command: 'Start-Sleep -Seconds 120' })", 'Same question for PowerShell.');
ask('nested tools Poll inside a script', 'await tools.Poll({})', 'Does a nested tool call fire the PreToolUse hook? If not, a Poll inside a script is a free wait.');
ask('nested tools Monitor inside a script', 'await tools.Monitor({ command: "tail -f build.log" })', 'Same question for Monitor and other waiting tools called from a script.');
ask('eval of a string with a long sleep', 'await eval("sleep(60000)")', 'Strings are masked, so eval and new Function can hide any wait. Accepted blind spot?');
ask('unicode escape in the name', String.raw`await \u0073leep(60000)`, 'JavaScript allows escapes in identifiers. Accepted blind spot?');
ask('browser style long wait method', 'await page.waitForTimeout(60000)', 'A 60 s wait through a library method. Only sleep, setTimeout, setInterval and Atomics.wait are known. Extend?');
ask('long wait through an interpreter in a shell template', 'await ' + sh('node -e "setTimeout(()=>{},60000)"'), 'A 60 s wait inside another interpreter started from a shell template.');
ask('line separator after a comment', '// note\u2028await sleep(60000)', 'JavaScript ends a line comment at U+2028; the hook does not. Real AI input never has it, so likely ignore.');

if (mistakes.length) console.log('TEST MISTAKES: ' + mistakes.length + ' (' + mistakes.join(', ') + ')');
done('script-evasion');
