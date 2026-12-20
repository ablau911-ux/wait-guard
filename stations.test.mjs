// stations.test.mjs: known answers per station for round 6 (run: node stations.test.mjs). Written before the build, 2026-12-18 16:00 IST.
// Each case names the station that must answer and the bin it must give, read through "node wait-guard.mjs --explain".
// --explain prints one JSON object and nothing else: {kind, signs: [...], bin: 'pass'|'block'|'note', items: [{station, bin, text}]}.
// A call that the net does not catch gives signs [] and items []. --explain never changes state.
import { spawnSync } from 'node:child_process';
import { ScriptReader } from './src/readers/ScriptReader.mjs';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const HOOK = process.env.WAIT_GUARD_HOOK || join(dirname(fileURLToPath(import.meta.url)), 'wait-guard.mjs');
const B = String.fromCharCode(96), D = '$' + '{';
const T0 = 1800000000000;
const newDir = () => mkdtempSync(join(tmpdir(), 'wg-stations-'));
const shared = newDir();
let seq = 0;
const explain = (event, at = T0, dir = shared) => {
  const r = spawnSync(process.execPath, [HOOK, '--explain'], { input: JSON.stringify(event), encoding: 'utf8', timeout: 15000, env: { ...process.env, WAIT_GUARD_STATE_DIR: dir, WAIT_GUARD_NOW: String(at) } });
  try { const j = JSON.parse(r.stdout); return { ...j, code: r.status, err: r.stderr }; } catch { return { bin: 'no-json', items: [], signs: null, code: r.status, err: r.stderr, raw: String(r.stdout).slice(0, 120) }; }
};
const plain = (event, at = T0, dir = shared) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(event), encoding: 'utf8', timeout: 15000, env: { ...process.env, WAIT_GUARD_STATE_DIR: dir, WAIT_GUARD_NOW: String(at) } });
const sh = (command, tool = 'Bash', extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: tool, session_id: 's' + (++seq), tool_input: { command, ...extra } });
const ps = command => sh(command, 'PowerShell');
const js = (code, sid, id) => ({ hook_event_name: 'PreToolUse', tool_name: 'REPL', session_id: sid || 's' + (++seq), tool_input: { code }, ...(id ? { tool_use_id: id } : {}) });
const end = (sid, id) => ({ hook_event_name: 'PostToolUse', tool_name: 'REPL', session_id: sid, tool_use_id: id, tool_input: { code: 'log(1)' }, tool_response: { result: 'ok' } });
const poll = sid => ({ hook_event_name: 'PreToolUse', tool_name: 'Poll', session_id: sid, tool_input: {} });
const collect = sid => ({ hook_event_name: 'PostToolUse', tool_name: 'Poll', session_id: sid, tool_use_id: 'c-' + sid, tool_input: {}, tool_response: { content: 'ok' } });
// Async REPL (measured live 2026-12-19): the call returns "(dispatched #N)" at dispatch; the settle arrives later inside a Poll result.
const dispatchEnd = (sid, id, number) => ({ hook_event_name: 'PostToolUse', tool_name: 'REPL', session_id: sid, tool_use_id: id, tool_input: { code: 'log(1)' }, tool_response: '(dispatched #' + number + ')' });
const pollResult = (sid, content) => ({ ...collect(sid), tool_response: { content } });
const settledEvent = number => '<event nonce="n" kind="repl-eval" at="2026-12-19T22:00:02.000Z" eval="' + number + '" ms="1400" status="settled"></event>';
const tpl = cmd => '$' + B + cmd + B;

let failed = 0, passed = 0;
const fail = (name, text) => { failed++; console.log('FAIL  ' + name + ' :: ' + text); };
// The bin of the call must be the given bin, and (when a station is named) some item must carry that station; for block and note that item must carry the bin too.
function check(name, event, bin, station, at, dir) {
  const r = explain(event, at, dir);
  const item = station ? (r.items || []).find(i => i.station === station) : null;
  if (r.bin !== bin) return fail(name, 'bin ' + r.bin + ', want ' + bin + (r.raw !== undefined ? ' (no explain output: ' + r.raw + ')' : ' by ' + (r.items || []).map(i => i.station + ':' + i.bin).join(',')));
  if (station && !item) return fail(name, 'no item of station ' + station + '; got ' + (r.items || []).map(i => i.station).join(','));
  if (station && bin !== 'pass' && item.bin !== bin) return fail(name, station + ' gave ' + item.bin + ', want ' + bin);
  if (r.code !== 0 || r.err) return fail(name, 'exit ' + r.code + ' stderr ' + JSON.stringify(r.err));
  passed++;
}
function uncaught(name, event) {
  const r = explain(event);
  if (r.bin !== 'pass' || !Array.isArray(r.signs) || r.signs.length || (r.items || []).length) return fail(name, 'want no sign and no item; got bin ' + r.bin + ' signs ' + JSON.stringify(r.signs));
  passed++;
}

check('inclusive fractional upper bound counts two iterations', js('for (let i = 0; i <= 1.5; i++) await sleep(10000);'), 'pass', 'ShortPause');
check('inclusive fractional lower bound counts two iterations', js('for (let i = 2; i >= 0.5; i--) await sleep(10000);'), 'pass', 'ShortPause');
check('inclusive fractional step counts three iterations', js('for (let i = 0; i <= 1; i += 0.5) await sleep(10000);'), 'block');
// Counted loops with a fractional first, bound or step: the count is what JavaScript's own float arithmetic gives (issue #61), not a closed formula.
// Known answers from running the plain loops: i<=0.6 +0.1 = 7, i<1 +0.1 = 11, 0.1<i<0.4 +0.1 = 3, 1>i>0.3 -0.1 = 8, 1>=i>=0.3 -0.1 = 8, i<=0.5 +0.1 = 6, 10>=i>=0 -2.5 = 5.
check('float drift: i <= 0.6 step 0.1 runs 7 times (31.5 s)', js('for (let i = 0; i <= 0.6; i += 0.1) await sleep(4500);'), 'block', 'PauseInLoop');
check('float drift: i < 1 step 0.1 runs 11 times (30.8 s)', js('for (let i = 0; i < 1; i += 0.1) await sleep(2800);'), 'block', 'PauseInLoop');
check('float drift: i > 0.3 step -0.1 runs 8 times (32 s)', js('for (let i = 1; i > 0.3; i -= 0.1) await sleep(4000);'), 'block', 'PauseInLoop');
check('float drift: i >= 0.3 step -0.1 runs 8 times (32 s)', js('for (let i = 1; i >= 0.3; i -= 0.1) await sleep(4000);'), 'block', 'PauseInLoop');
check('float drift: 0.1 to 0.4 step 0.1 runs 3 times (27 s)', js('for (let i = 0.1; i < 0.4; i += 0.1) await sleep(9000);'), 'pass', 'ShortPause');
check('float drift: i <= 0.5 step 0.1 runs 6 times (27 s)', js('for (let i = 0; i <= 0.5; i += 0.1) await sleep(4500);'), 'pass', 'ShortPause');
check('float drift: fractional step down from an integer runs 5 times (30 s)', js('for (let i = 10; i >= 0; i -= 2.5) await sleep(6000);'), 'block', 'PauseInLoop');
check('float drift: huge fractional loop is a block and stays fast', js('for (let i = 0; i < 1e12; i += 0.5) await sleep(1000);'), 'block', 'PauseInLoop');
check('integer loop keeps its exact count: 9 times (29.7 s)', js('for (let i = 0; i < 9; i++) await sleep(3300);'), 'pass', 'ShortPause');
check('integer loop with an empty range runs 0 times', js('for (let i = 5; i < 2; i++) await sleep(60000);'), 'pass');

// A negative start or bound (issue #62): the tokenizer splits -1 into '-' and '1', and the loop count must stay exact.
// Known answers from running the plain loops: 10>i>-1 -- = 11, -5<i<5 ++ = 10, 0<=i<=-1 = 0, 10>i>0 -- = 10, 3>=i>=-3 -1 = 7, 0>i>-40 -- = 40.
check('negative bound: 10 down past -1 runs 11 times (1.1 s)', js('for (let i = 10; i > -1; i--) await sleep(100);'), 'pass', 'ShortPause');
check('negative start: -5 up to 5 runs 10 times (1 s)', js('for (let i = -5; i < 5; i++) await sleep(100);'), 'pass', 'ShortPause');
check('negative bound: an empty range runs 0 times', js('for (let i = 0; i <= -1; i++) await sleep(60000);'), 'pass');
check('positive bound next to the negative cases: 10 down to 1 runs 10 times (1 s)', js('for (let i = 10; i > 0; i--) await sleep(100);'), 'pass', 'ShortPause');
check('negative bound: 3 down to -3 runs 7 times (28 s)', js('for (let i = 3; i >= -3; i -= 1) await sleep(4000);'), 'pass', 'ShortPause');
check('negative bound keeps its sign: 0 down past -40 runs 40 times (40 s)', js('for (let i = 0; i > -40; i--) await sleep(1000);'), 'block', 'PauseInLoop');
check('negative start of a known name: -n to n runs 7 times (35 s)', js('const n = 3; for (let i = -n; i <= n; i++) await sleep(5000);'), 'block', 'PauseInLoop');
check('negative start of a known name: -n up to n runs 6 times (24 s)', js('const n = 3; for (let i = -n; i < n; i++) await sleep(4000);'), 'pass', 'ShortPause');
check('negative start of an unknown name stays unknown', js('for (let i = -x; i < 5; i++) await sleep(100000);'), 'block', 'PauseInLoop');
check('negative start of an unknown name stays unknown for a short pause too', js('for (let i = -x; i < 5; i++) await sleep(100);'), 'block', 'PauseInLoop');
check('a subtraction in the bound stays unknown', js('for (let i = 0; i < x - 1; i++) await sleep(100);'), 'block', 'PauseInLoop');
// Pin the exact float count of a negative start: one run less than the plain loop blocks a pause that fits, one run more passes one that does not.
let negativeFloatRuns = 0;
for (let i = -0.5; i < 0.5; i += 0.1) negativeFloatRuns++;
const fitsMs = Math.floor((30000 - 1) / negativeFloatRuns), overMs = Math.ceil(30000 / negativeFloatRuns);
check('negative float start: -0.5 to 0.5 step 0.1 runs ' + negativeFloatRuns + ' times, just under the limit', js('for (let i = -0.5; i < 0.5; i += 0.1) await sleep(' + fitsMs + ');'), 'pass', 'ShortPause');
check('negative float start: -0.5 to 0.5 step 0.1 runs ' + negativeFloatRuns + ' times, just at the limit', js('for (let i = -0.5; i < 0.5; i += 0.1) await sleep(' + overMs + ');'), 'block', 'PauseInLoop');
check('negative float start: -0.5 to 0.5 step 0.1 stays under the limit with a 2 s pause', js('for (let i = -0.5; i < 0.5; i += 0.1) await sleep(2000);'), 'pass', 'ShortPause');

// Running out of the step budget must never decide a block (issue #61 follow-up): a loop that does not fit the
// budget keeps a finite upper bound, the closed-formula count plus one, and spends no budget.
let plainRuns = 0;
for (let i = 0; i < 1; i += 0.1) plainRuns++;
const cappedReader = new ScriptReader();
check('float drift: large literal counter advances by one, not 1.25 (30 s)', js('for (let i = 4503599627370496; i < 4503599627370596; i += 1.25) await sleep(300);'), 'block', 'PauseInLoop');
const noBudgetReader = new ScriptReader();
noBudgetReader.loopSteps = 0;
if (noBudgetReader.countFloatLoop(0, 3, 0.5, '<', 6) !== 6) fail('exact binary steps need no budget', 'expected 6');
else passed++;
const largeReader = new ScriptReader();
largeReader.loopSteps = 0;
if (largeReader.countFloatLoop(4503599627370496, 4503599627370596, 1.25, '<', 80) < 100) fail('large counter fallback bounds drift', 'expected at least 100');
else passed++;
cappedReader.loopSteps = 2;
const capped = cappedReader.countFloatLoop(0, 1, 0.1, '<', 10);
if (!Number.isFinite(capped) || capped < plainRuns) fail('float cap returns a finite upper bound', 'got ' + capped + ', the plain loop runs ' + plainRuns + ' times');
else passed++;
if (cappedReader.loopSteps !== 2) fail('float cap leaves the budget unspent', 'budget ' + cappedReader.loopSteps + ', want 2');
else passed++;
// A loop that fits is counted with the real float steps and spends exactly those steps.
const fitReader = new ScriptReader();
fitReader.loopSteps = 100;
const fitted = fitReader.countFloatLoop(0, 1, 0.1, '<', 10);
if (fitted !== plainRuns || fitReader.loopSteps !== 100 - plainRuns) fail('float budget spent by a loop that fits', 'count ' + fitted + ' (want ' + plainRuns + '), budget ' + fitReader.loopSteps + ' (want ' + (100 - plainRuns) + ')');
else passed++;
// A counter the step cannot move is known at the start and needs no budget.
const emptyReader = new ScriptReader();
emptyReader.loopSteps = 0;
if (emptyReader.countFloatLoop(1e16, 1e16, 0.1, '<=', 1e17) !== Infinity || emptyReader.loopSteps !== 0) fail('float stall at the start needs no budget', 'expected Infinity and budget 0');
else passed++;
check('stalled fractional counter never terminates', js('for (let i = 1e16; i <= 1e16; i += 0.1) await sleep(1000);'), 'block', 'PauseInLoop');
// Pause-free fractional loops use up the step budget. A later loop must still be counted, never blocked for the spent budget.
const pauseFree = 'for (let i = 0; i < 15000; i += 0.5) { n++; }\n'.repeat(5);
check('float budget: five pause-free loops do not block a later short loop (6 x 4 s = 24 s)', js(pauseFree + 'for (let i = 0; i < 3; i += 0.5) await sleep(4000);'), 'pass', 'ShortPause');
check('float budget: five pause-free loops, then a later long loop still blocks (7 x 4.3 s = 30.1 s)', js(pauseFree + 'for (let i = 0; i < 3.5; i += 0.5) await sleep(4300);'), 'block', 'PauseInLoop');
check('float budget: a loop larger than the budget with a zero-length pause passes', js('for (let i = 0; i < 100000; i += 0.5) await sleep(0);'), 'pass', 'ShortPause');

check('interval controlling awaited work loop is not a heartbeat', js('let pending = true; setInterval(() => { pending = false; }, 60000); while (pending) await fetchStatus();'), 'block', 'LongInterval');

check('executor arguments can resolve', js('await new Promise(function(r) { arguments[0](); });'), 'pass');

// ---- the net: no sign, no work
uncaught('net: git status', sh('git status'));
uncaught('net: npm test', sh('npm test'));
uncaught('net: plain script', js('const x = 1 + 1; log(x)'));
uncaught('net: a file read', sh('cat notes.txt', 'mcp__serena__execute_shell_command'));

// ---- shell belt
check('BackgroundJob: flag', sh('sleep 300', 'Bash', { run_in_background: true }), 'pass', 'BackgroundJob');
check('BackgroundJob: flag given as the string true', sh('sleep 300', 'Bash', { run_in_background: 'true' }), 'pass', 'BackgroundJob');
check('BackgroundJob: PowerShell flag given as the string true', sh('Start-Sleep 300', 'PowerShell', { run_in_background: 'true' }), 'pass', 'BackgroundJob');
check('LongPause: flag given as the string false is foreground', sh('sleep 300', 'Bash', { run_in_background: 'false' }), 'block', 'LongPause');
check('LongPause: flag given as the number 1 is foreground', sh('sleep 300', 'Bash', { run_in_background: 1 }), 'block', 'LongPause');
check('LongPause: flag given as the string TRUE is foreground', sh('sleep 300', 'Bash', { run_in_background: 'TRUE' }), 'block', 'LongPause');
check('BackgroundJob: trailing ampersand', sh('sleep 60 &'), 'pass', 'BackgroundJob');
check('BackgroundJob: subshell', sh('(sleep 120; touch /tmp/ready) &'), 'pass', 'BackgroundJob');
check('BackgroundJob: bash c with redirect', sh("bash -c 'sleep 300; touch /tmp/ready' > /dev/null 2>&1 &"), 'pass', 'BackgroundJob');
check('BackgroundJob: Start-Job', ps('Start-Job { Start-Sleep 120; "done" }'), 'pass', 'BackgroundJob');
check('EndlessFollow: scoped reassignment invalidates job', ps('$a = Start-Job { npm test }; $local:a = Get-Job; Wait-Job $a'), 'block', 'EndlessFollow');
check('EndlessFollow: nested job does not escape', ps('$outer = Start-Job { $a = Start-Job { npm test } }; Wait-Job $a'), 'block', 'EndlessFollow');
check('#124 1: $j = Start-Job { npm test }; Wait-Job -Job $j', ps('$j = Start-Job { npm test }; Wait-Job -Job $j'), 'pass');
check('#124 2: $j = Start-Job { npm test }; Wait-Job $j -Timeout 10', ps('$j = Start-Job { npm test }; Wait-Job $j -Timeout 10'), 'pass');
check('#124 3: $j = Start-ThreadJob { npm test }; Wait-Job $j', ps('$j = Start-ThreadJob { npm test }; Wait-Job $j'), 'pass');
check('#124 4: $j = Start-Job { npm test }; $j.State; Wait-Job $j', ps('$j = Start-Job { npm test }; $j.State; Wait-Job $j'), 'pass');
check('#124 5: $j = Start-Job { Start-Sleep 600 }; Wait-Job $j -Timeout 10', ps('$j = Start-Job { Start-Sleep 600 }; Wait-Job $j -Timeout 10'), 'pass');
check('#124 6: $j = Start-Job { Start-Sleep 600 }; Wait-Job -Job $j', ps('$j = Start-Job { Start-Sleep 600 }; Wait-Job -Job $j'), 'block', 'LongPause');
check('#124 7: $j = Start-ThreadJob { Start-Sleep 600 }; Wait-Job $j', ps('$j = Start-ThreadJob { Start-Sleep 600 }; Wait-Job $j'), 'block', 'LongPause');
check('#124 8: $j = Start-Job { Start-Sleep 600 }; $j.State; Wait-Job $j', ps('$j = Start-Job { Start-Sleep 600 }; $j.State; Wait-Job $j'), 'block', 'LongPause');
check('#124 9: $j = Start-Job { npm test }; $j = Start-Job { Start-Sleep 600 }; Wait-Job -Job $j', ps('$j = Start-Job { npm test }; $j = Start-Job { Start-Sleep 600 }; Wait-Job -Job $j'), 'block', 'LongPause');
check('#124 10: $j = Start-Job { Start-Sleep 600 }; Wait-Job $j -Timeout 600', ps('$j = Start-Job { Start-Sleep 600 }; Wait-Job $j -Timeout 600'), 'block', 'LongPause');
check('#124 11: Get-Job | Wait-Job', ps('Get-Job | Wait-Job'), 'block', 'EndlessFollow');
check('#124 12: Wait-Process -Name notepad -Timeout 600', ps('Wait-Process -Name notepad -Timeout 600'), 'block', 'LongPause');
check('#124 13: $j = Start-Job { npm test }; Wait-Job $j', ps('$j = Start-Job { npm test }; Wait-Job $j'), 'pass');
check('#124 14: $j = Start-Job -ScriptBlock { npm test }; Wait-Job $j', ps('$j = Start-Job -ScriptBlock { npm test }; Wait-Job $j'), 'pass');

check('#144 1: Start-Job { Start-Sleep 40 } | Receive-Job -Wait', ps('Start-Job { Start-Sleep 40 } | Receive-Job -Wait'), 'block', 'LongPause');
check('#144 2: Start-Job { Start-Sleep 2 } | Receive-Job -Wait', ps('Start-Job { Start-Sleep 2 } | Receive-Job -Wait'), 'pass');
check('#144 3: Start-Job { Start-Sleep 40 } | Wait-Job | Receive-Job', ps('Start-Job { Start-Sleep 40 } | Wait-Job | Receive-Job'), 'block', 'LongPause');
check('#144 4: Start-Job { Get-ChildItem C:/ -Recurse -ErrorAction SilentlyContinue | Measure-Object } | Receive-Job -Wait', ps('Start-Job { Get-ChildItem C:/ -Recurse -ErrorAction SilentlyContinue | Measure-Object } | Receive-Job -Wait'), 'pass');
check('#144 5: Start-Job { Start-Sleep 2 } | Wait-Job | Receive-Job', ps('Start-Job { Start-Sleep 2 } | Wait-Job | Receive-Job'), 'pass');
check('#144 6: Start-Job { Get-ChildItem C:/ -Recurse -ErrorAction SilentlyContinue | Measure-Object } | Wait-Job | Receive-Job', ps('Start-Job { Get-ChildItem C:/ -Recurse -ErrorAction SilentlyContinue | Measure-Object } | Wait-Job | Receive-Job'), 'pass');
check('#144 7: $j = Start-Job { Get-Date }; Receive-Job -Job $j -Wait', ps('$j = Start-Job { Get-Date }; Receive-Job -Job $j -Wait'), 'pass');
check('#144 8: $j = Start-Job { Get-Date }; Receive-Job -Job $j', ps('$j = Start-Job { Get-Date }; Receive-Job -Job $j'), 'pass');
check('#144 9: $j = Start-Job { Start-Sleep 40 }; Receive-Job $j -Wait', ps('$j = Start-Job { Start-Sleep 40 }; Receive-Job $j -Wait'), 'block', 'LongPause');
check('#144 10: $j = Start-Job { Start-Sleep 2 }; Receive-Job $j -Wait', ps('$j = Start-Job { Start-Sleep 2 }; Receive-Job $j -Wait'), 'pass');
check('#144 11: $j = Start-Job { npm test }; Receive-Job $j -Wait', ps('$j = Start-Job { npm test }; Receive-Job $j -Wait'), 'pass');
check('#144 12: Start-Job { npm test } | Wait-Job | Receive-Job', ps('Start-Job { npm test } | Wait-Job | Receive-Job'), 'pass');
check('#144 13: Start-Job { npm test } | Receive-Job -Wait', ps('Start-Job { npm test } | Receive-Job -Wait'), 'pass');
check('#144 14: Start-Job { Start-Sleep 600 } | Wait-Job | Receive-Job', ps('Start-Job { Start-Sleep 600 } | Wait-Job | Receive-Job'), 'block', 'LongPause');
check('#144 15: Start-ThreadJob { npm test } | Wait-Job | Receive-Job', ps('Start-ThreadJob { npm test } | Wait-Job | Receive-Job'), 'pass');
check('#144 16: Get-Job | Wait-Job', ps('Get-Job | Wait-Job'), 'block', 'EndlessFollow');
check('#144 17: Start-Job { npm test } | Wait-Job -Timeout 10 | Receive-Job -Wait', ps('Start-Job { npm test } | Wait-Job -Timeout 10 | Receive-Job -Wait'), 'pass');
check('#144 18: Start-Job { Start-Sleep 40 } | Wait-Job -Timeout 10 | Receive-Job -Wait', ps('Start-Job { Start-Sleep 40 } | Wait-Job -Timeout 10 | Receive-Job -Wait'), 'block', 'LongPause');
check('#144 19: Start-Job { Start-Sleep 2 } | Wait-Job -Timeout 10 | Receive-Job -Wait', ps('Start-Job { Start-Sleep 2 } | Wait-Job -Timeout 10 | Receive-Job -Wait'), 'pass');
check('#124 15: $j = Start-Job { npm test }; Receive-Job $j -Wait', ps('$j = Start-Job { npm test }; Receive-Job $j -Wait'), 'pass');
check('#124 16: Wait-Process -Name notepad -Timeout 10', ps('Wait-Process -Name notepad -Timeout 10'), 'pass');
check('#124 17: Start-Sleep 10', ps('Start-Sleep 10'), 'pass');
check('Wait-Job joins local work', ps('$a = Start-Job { npm test }; Wait-Job $a | Receive-Job'), 'pass');
check('Wait-Job joins two local jobs', ps('$a = Start-Job { npm run lint }; $b = Start-Job { npm test }; Wait-Job $a,$b | Receive-Job'), 'pass');
check('LongPause: joined job sleeps', ps('$a = Start-Job { Start-Sleep 60 }; Wait-Job $a'), 'block', 'LongPause');
check('EndlessFollow: previous job', ps('Wait-Job -Id 1'), 'block', 'EndlessFollow');
check('EndlessFollow: unrelated job in list', ps('$a = Start-Job { npm test }; Wait-Job $a,$b'), 'block', 'EndlessFollow');

check('MentionOnly: echo', sh("echo 'sleep 60'"), 'pass', 'MentionOnly');
check('MentionOnly: commit message', sh('git commit -m "Block sleep 60 and tail -f calls"'), 'pass', 'MentionOnly');
check('MentionOnly: commit message from a here-document', sh("git commit -m \"$(cat <<'EOF'\nBlock \"while true; do sleep 60; done\" polls\n\nMore text.\nEOF\n)\""), 'pass', 'MentionOnly');
check('MentionOnly: grep for the words', sh('grep -rn "tail -f" docs/'), 'pass', 'MentionOnly');
check('MentionOnly: a file called sleep.txt', sh('cat notes/sleep.txt'), 'pass', 'MentionOnly');

check('EndlessFollow: tail -f', sh('tail -f app.log'), 'block', 'EndlessFollow');
check('EndlessFollow: Get-Content -Wait', ps('Get-Content app.log -Wait'), 'block', 'EndlessFollow');
check('EndlessFollow: docker logs -f', sh('docker logs -f web'), 'block', 'EndlessFollow');
check('EndlessFollow: gh run watch', sh('gh run watch 12345'), 'block', 'EndlessFollow');
check('EndlessFollow: behind stdbuf', sh('stdbuf -oL tail -f app.log'), 'block', 'EndlessFollow');
check('EndlessFollow: ping -t', sh('ping -t 10.0.0.1'), 'block', 'EndlessFollow');

// ---- absolute and wrapped paths remain tools (#12)
for (const command of [
  '%TOOLS%/watch', '$HOME/bin/watch', '$env:TOOLS/watch',
  String.raw`\\srv\tools\watch`, '/x/watch',
  'sudo /x/watch', 'command /x/watch', 'exec /x/watch',
  'env /x/watch', 'npx /x/watch',
]) check('absolute tool: ' + command, ps(command), 'block', 'EndlessFollow');
for (const command of ['sudo ./watch', 'command ./watch', 'exec ./watch', 'npx ./watch', '& ./watch']) {
  check('wrapped local script: ' + command, ps(command), 'pass');
}

// ---- a project script named like an endless tool (watch, waitfor, inotifywait) is a file, not that tool (#12); a bare name and an absolute path stay the tool
check('EndlessFollow: watch with a count and a command', sh('watch -n 5 ls'), 'block', 'EndlessFollow');
check('EndlessFollow: watch with a command', sh('watch ls'), 'block', 'EndlessFollow');
check('EndlessFollow: watch by full path', sh('/usr/bin/watch -n 1 date'), 'block', 'EndlessFollow');
check('EndlessFollow: watch by home path', sh('~/bin/watch -n 1 date'), 'block', 'EndlessFollow');
check('EndlessFollow: watch.exe by Windows path', ps('C:\\tools\\watch.exe -n 1 date'), 'block', 'EndlessFollow');
check('EndlessFollow: watch behind env', sh('env FOO=1 watch ls'), 'block', 'EndlessFollow');
check('EndlessFollow: inotifywait by full path', sh('/usr/bin/inotifywait -m src'), 'block', 'EndlessFollow');
check('LongPause: a relative path does not hide sleep', sh('./sleep 60'), 'block', 'LongPause');
check('EndlessFollow: a relative path does not hide ping -t', sh('./ping -t 10.0.0.1'), 'block', 'EndlessFollow');
check('local script: ./watch', sh('./watch'), 'pass');
check('local script: ../tools/watch --once', sh('../tools/watch --once'), 'pass');
check('local script: scripts/watch', sh('scripts/watch'), 'pass');
check('local script: ./watch with arguments', sh('./watch -n 5 ls'), 'pass');
check('local script: behind env', sh('env FOO=1 ./watch'), 'pass');
check('local script: ./inotifywait', sh('./inotifywait -m src'), 'pass');
check('local script: ./waitfor', sh('./waitfor Ready'), 'pass');
check('local script: PowerShell .\\watch', ps('.\\watch'), 'pass');
check('local script: PowerShell scripts\\watch.exe', ps('scripts\\watch.exe -n 1 date'), 'pass');

check('BusyLoop: until with a colon body', sh('until [ -f done.txt ]; do :; done'), 'block', 'BusyLoop');

check('PauseInLoop: while curl', sh('while ! curl -sf http://localhost:3000/health; do sleep 2; done'), 'block', 'PauseInLoop');
check('PauseInLoop: brace range, 30 times 2 s', sh('for i in {1..30}; do curl -s localhost:3000 && break; sleep 2; done'), 'block', 'PauseInLoop');
check('PauseInLoop: brace variable in the header', sh('while ! curl -sf http://localhost:' + D + 'PORT}/health; do sleep 2; done'), 'block', 'PauseInLoop');
check('PauseInLoop: PowerShell do until', ps('do { Start-Sleep 2 } until (Test-Path done.txt)'), 'block', 'PauseInLoop');
check('PauseInLoop: PowerShell ForEach-Object, 30 times 1 s', ps('1..30 | ForEach-Object { Start-Sleep 1 }'), 'block', 'PauseInLoop');

check('#142 1: Start-Sleep -Milliseconds:500', ps('Start-Sleep -Milliseconds:500'), 'pass');
check('#142 2: Start-Sleep -Seconds:2', ps('Start-Sleep -Seconds:2'), 'pass');
check('#142 3: Start-Sleep -s:2', ps('Start-Sleep -s:2'), 'pass');
check('#142 4: Start-Sleep -m:500', ps('Start-Sleep -m:500'), 'pass');
check('#142 5: Start-Sleep -Seconds:60', ps('Start-Sleep -Seconds:60'), 'block', 'LongPause');
check('#142 6: Start-Sleep -Seconds:$x', ps('Start-Sleep -Seconds:$x'), 'block', 'PauseOfUnknownLength');
check('#135 7: foreach ($i in 1..16) { Start-Sleep -Milliseconds 500 }', ps('foreach ($i in 1..16) { Start-Sleep -Milliseconds 500 }'), 'pass');
check('#135 8: foreach ($i in 1..3) { npm test; Start-Sleep 2 }', ps('foreach ($i in 1..3) { npm test; Start-Sleep 2 }'), 'pass');
check('#135 9: foreach ($x in @(1,2,3)) { Start-Sleep 5 }', ps('foreach ($x in @(1,2,3)) { Start-Sleep 5 }'), 'pass');
check('#135 10: foreach ($i in 1..100) { Start-Sleep 2 }', ps('foreach ($i in 1..100) { Start-Sleep 2 }'), 'block', 'PauseInLoop');
check('#135 11: foreach ($i in $list) { Start-Sleep 2 }', ps('foreach ($i in $list) { Start-Sleep 2 }'), 'block', 'PauseInLoop');
check('#135 12: foreach ($i in 1..$n) { Start-Sleep 2 }', ps('foreach ($i in 1..$n) { Start-Sleep 2 }'), 'block', 'PauseInLoop');
check('#142 13: Start-Sleep -Seconds 2', ps('Start-Sleep -Seconds 2'), 'pass');
check('#135 14: for ($i = 0; $i -lt 16; $i++) { Start-Sleep -Milliseconds 500 }', ps('for ($i = 0; $i -lt 16; $i++) { Start-Sleep -Milliseconds 500 }'), 'pass');
check('#135 15: 1..16 | ForEach-Object { Start-Sleep -Milliseconds 500 }', ps('1..16 | ForEach-Object { Start-Sleep -Milliseconds 500 }'), 'pass');
check(`#135 16: foreach ($x in @("a","b")) { Start-Sleep 5 }`, ps(`foreach ($x in @("a","b")) { Start-Sleep 5 }`), 'pass');
check(`#135 17: foreach ($svc in @('api','web','db')) { Restart-Service $svc; Start-Sleep 3 }`, ps(`foreach ($svc in @('api','web','db')) { Restart-Service $svc; Start-Sleep 3 }`), 'pass');
check(`#135 18: foreach ($f in "a.txt","b.txt") { Start-Sleep 2 }`, ps(`foreach ($f in "a.txt","b.txt") { Start-Sleep 2 }`), 'pass');
check(`#135 19: foreach ($x in @("a","b")) { Start-Sleep 60 }`, ps(`foreach ($x in @("a","b")) { Start-Sleep 60 }`), 'block', 'PauseInLoop');
check(`#135 20: foreach ($x in @(Get-ChildItem)) { Start-Sleep 5 }`, ps(`foreach ($x in @(Get-ChildItem)) { Start-Sleep 5 }`), 'block', 'PauseInLoop');

check('PauseOfUnknownLength: variable with no value', sh('sleep $N'), 'block', 'PauseOfUnknownLength');
check('PauseOfUnknownLength: PowerShell variable', ps('Start-Sleep -Seconds $wait'), 'block', 'PauseOfUnknownLength');

check('LongPause: sleep 45', sh('sleep 45'), 'block', 'LongPause');
check('LongPause: two sleeps of 20 s', sh('sleep 20; sleep 20'), 'block', 'LongPause');
check('LongPause: PowerShell two sleeps of 25 s', ps('Start-Sleep 25; Start-Sleep 25'), 'block', 'LongPause');
check('LongPause: behind env', sh('env FOO=1 sleep 60'), 'block', 'LongPause');
check('LongPause: behind rtk bypass', sh('rtk bypass sleep 60'), 'block', 'LongPause');
check('LongPause: python inline', sh('python -c "import time; time.sleep(60)"'), 'block', 'LongPause');
check('LongPause: powershell -c with a flag before it', sh('powershell -NoProfile -c "Start-Sleep 60"'), 'block', 'LongPause');
check('LongPause: a variable with a value', sh('N=60; sleep $N'), 'block', 'LongPause');
check('LongPause: arithmetic', sh('sleep $((30+30))'), 'block', 'LongPause');
check('LongPause: timeout /t 60', ps('timeout /t 60 > nul'), 'block', 'LongPause');
check('LongPause: ping -n 60', sh('ping -n 60 10.0.0.1 > nul'), 'block', 'LongPause');
check('LongPause: inside a command substitution', sh('OUT="$(sleep 60; echo done)"'), 'block', 'LongPause');

check('unused PowerShell function', ps('function Wait-Db { Start-Sleep 60 }'), 'pass');
check('unused PowerShell function before work', ps('function Wait-Db { Start-Sleep 60 }; npm test'), 'pass');
check('three PowerShell calls total 45 s', ps('function F { Start-Sleep 15 }; F; F; F'), 'block');
check('foreach calls a PowerShell function three times', ps('function F { Start-Sleep 15 }; foreach ($i in 1..3) { F }'), 'block');
check('one PowerShell call lasts 60 s', ps('function Wait-Db { Start-Sleep 60 }; Wait-Db'), 'block');
check('two PowerShell calls total 4 s', ps('function F { Start-Sleep 2 }; F; F'), 'pass');
check('PowerShell function takes a URL', ps('function Get-Data { param($u) Invoke-RestMethod $u }; Get-Data https://x'), 'pass');
check('unused PowerShell filter', ps('filter Wait-Db { Start-Sleep 60 }'), 'pass');
check('filter calls ignore case and accept arguments', ps('Filter Wait-Db { Start-Sleep 15 }; wait-db a; WAIT-DB b'), 'block');
check('unused PowerShell function with global scope', ps('function global:Wait-Db { Start-Sleep 60 }'), 'pass');
check('unused PowerShell function with script scope', ps('function script:Wait-Db { Start-Sleep 60 }'), 'pass');
check('global scope PowerShell function called once', ps('function global:Wait-Db { Start-Sleep 60 }; Wait-Db'), 'block', 'LongPause');
check('unused PowerShell function with parameters', ps('function Wait-Db($s) { Start-Sleep 60 }; npm test'), 'pass');
check('unused scoped PowerShell function with parameters', ps('function global:F($x) { Start-Sleep 60 }; npm test'), 'pass');
check('unused PowerShell function with spaced parameters', ps('function Wait-Db ($s) { Start-Sleep $s }; npm test'), 'pass');
check('PowerShell function with parameters called once', ps('function F($x) { Start-Sleep 60 }; F 1'), 'block', 'LongPause');
check('PowerShell function with parameters called three times', ps('function F($x) { Start-Sleep 15 }; F 1; F 2; F 3'), 'block');
check('unused standalone POSIX function', sh('f() { sleep 60; }'), 'pass');
check('unused POSIX function', sh('f() { sleep 60; }; echo hi'), 'pass');
check('unused Bash function', sh('function f { sleep 60; }; ls'), 'pass');
check('three POSIX function calls total 45 s', sh('f() { sleep 15; }; f; f; f'), 'block');
check('three loop rounds call a 15 s function', sh('f() { sleep 15; }; for i in 1 2 3; do f; done'), 'block');
check('three Bash function calls total 45 s', sh('function f { sleep 15; }; f; f; f'), 'block');
check('one function call lasts 60 s', sh('f() { sleep 60; }; f'), 'block');
check('two direct pauses reach 30 s', sh('sleep 15; sleep 15'), 'block');
check('two function calls total 10 s', sh('f() { sleep 5; }; f; f'), 'pass');
check('function runs ordinary work', sh('f() { npm test; }; f'), 'pass');
check('function in command substitution', sh('f() { sleep 60; }; result=$(f)'), 'block');
check('function in backticks', sh('f() { sleep 60; }; x=`f`'), 'block');
check('direct recursion', sh('f() { sleep 1; f; }; f'), 'block');
check('mutual recursion', sh('f() { sleep 1; g; }; g() { f; }; f'), 'block');
check('short function in substitution', sh('f() { sleep 5; }; x=$(f)'), 'pass');
check('ordinary work in substitution', sh('f() { npm test; }; out=$(f)'), 'pass');
check('direct pause in substitution', sh('result=$(sleep 60)'), 'block');

check('ShortPause: sleep 2', sh('sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a counted loop, 3 times 1 s', sh('for i in 1 2 3; do sleep 1; done'), 'pass', 'ShortPause');
check('ShortPause: pauses around real work, 10 s in all', sh('sleep 5; make test; sleep 5'), 'pass', 'ShortPause');
check('ShortPause: a deadline of 10 s on a long sleep', sh('timeout 10 sleep 60'), 'pass', 'ShortPause');

// ---- script belt
check('MentionOnly: a file whose text sleeps', js("await write('a.js', 'await sleep(60000)')"), 'pass', 'MentionOnly');
check('MentionOnly: a string that mentions setInterval', js('const s = "setInterval(check, 10000)"; log(s)'), 'pass', 'MentionOnly');
check('MentionOnly: after a regex with a quote', js("const t = x.replace(/\"/g, ''); log('sleep(60000)')"), 'pass', 'MentionOnly');
check('MentionOnly: a comment', js('// sleep(60000) would be wrong here\nlog(1)'), 'pass', 'MentionOnly');

check('TimerAsLimit: race with real work', js('const r = await Promise.race([build(), sleep(60000)]); log(r)'), 'pass', 'TimerAsLimit');
// A timeout guard written as one awaited promise limits real work like the race above: the timer only rejects and something else settles the promise.
check('TimerAsLimit: promise whose timer rejects and work resolves', js('await new Promise((resolve, reject) => {\n  const t = setTimeout(() => reject(new Error("timeout")), 60000);\n  work().then(r => { clearTimeout(t); resolve(r) });\n})'), 'pass', 'TimerAsLimit');
check('TimerAsLimit: promise with reject as the timer callback', js('await new Promise((resolve, reject) => { const t = setTimeout(reject, 60000); work().then(resolve, reject).finally(() => clearTimeout(t)); })'), 'pass', 'TimerAsLimit');
check('TimerAsLimit: fetch with a 45 s timeout', js("const data = await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('fetch timed out')), 45000); fetch(url).then(r => r.json()).then(j => { clearTimeout(timer); resolve(j); }).catch(reject); });"), 'pass', 'TimerAsLimit');
check('LongPause: a promise whose timer resolves', js('await new Promise(r => setTimeout(r, 60000))'), 'block', 'LongPause');
check('LongPause: a promise only a rejecting timer settles', js("await new Promise((_, reject) => setTimeout(() => reject(new Error('t')), 60000))"), 'block', 'LongPause');
check('LongPause: the other way to settle is a 45 s timer', js("await new Promise((resolve, reject) => { setTimeout(() => reject(new Error('t')), 60000); setTimeout(resolve, 45000); })"), 'block', 'LongPause');
check('LongPause: a resolving timer beside a rejecting one', js('await new Promise((resolve, reject) => { setTimeout(resolve, 60000); work().catch(reject); })'), 'block', 'LongPause');

check("issue #8: poll plus timeout", js("await new Promise((resolve, reject) => { setTimeout(() => reject(new Error('timeout')), 60000); const h = setInterval(() => { if (ready()) { clearInterval(h); resolve(); } }, 1000); })"), 'block');
check("issue #8: reject only braced", js("await new Promise((resolve, reject) => { setTimeout(reject, 60000); })"), 'block', 'LongPause');
check("issue #8: event listener", js("await new Promise((resolve, reject) => { emitter.once('done', resolve); setTimeout(reject, 60000); })"), 'pass', 'TimerAsLimit');
check("issue #8: async arrow executor", js("await new Promise(async (resolve, reject) => { work().then(resolve, reject); setTimeout(reject, 60000); })"), 'pass', 'TimerAsLimit');
check("issue #8: async function executor", js("await new Promise(async function(resolve, reject) { work().then(resolve, reject); setTimeout(reject, 60000); })"), 'pass', 'TimerAsLimit');
check("issue #8: property resolve", js("await new Promise((resolve, reject) => { Promise.resolve(1); setTimeout(reject, 60000); })"), 'block', 'LongPause');
check("issue #8: unused resolver", js("await new Promise((resolve, reject) => { const unused = resolve; setTimeout(reject, 60000); })"), 'block', 'LongPause');
check("issue #8: uncalled resolver", js("await new Promise((resolve, reject) => { const unused = () => resolve(); setTimeout(reject, 60000); })"), 'block', 'LongPause');
check("issue #8: nested resolver shadow", js("await new Promise((resolve, reject) => { new Promise((resolve) => { work().then(resolve); }); setTimeout(reject, 60000); })"), 'block', 'LongPause');
check("issue #8: reject property only", js("await new Promise((resolve, reject) => { work().then(resolve); setTimeout(() => Promise.reject('t'), 60000); })"), 'block', 'LongPause');
check("issue #8: unused reject", js("await new Promise((resolve, reject) => { work().then(resolve); setTimeout(() => { const unused = reject; }, 60000); })"), 'block', 'LongPause');
check("issue #8: expression executor unchanged", js("await new Promise(resolve => setTimeout(resolve, 60000))"), 'block', 'LongPause');
check("issue #8: REPL detached timer unchanged", js("setTimeout(run, 60000)"), 'pass');
check("issue #8: REPL sleep unchanged", js("await sleep(60000)"), 'block', 'LongPause');
check('issue #8: Bash process timer unchanged', sh('node -e "setTimeout(run, 60000)"'), 'block', 'LongPause');

check('LongInterval: 10 s', js('setInterval(check, 10000)'), 'block', 'LongInterval');
check('LongInterval: 1e4', js('setInterval(check, 1e4)'), 'block', 'LongInterval');

// Fixed clock deadlines (#130, #132).
check('deadline plus final sleep totals 49 s', js('const d = Date.now() + 29000; while (Date.now() < d) { await sleep(20000); }'), 'block', 'PauseInLoop');
check('deadline plus final sleep totals 31 s', js('const d = Date.now() + 25000; while (Date.now() < d) { await sleep(6000); }'), 'block', 'PauseInLoop');
check('deadline plus final sleep totals 29 s', js('const d = Date.now() + 25000; while (Date.now() < d) { await sleep(4000); }'), 'pass', 'ShortPause');
check('deadline with a file probe', js("const deadline = Date.now() + 20000; while (Date.now() < deadline) { if (await file('x').exists()) break; await sleep(500); }"), 'pass', 'ShortPause');
check('elapsed time limits repeated sleeps', js('const t0 = Date.now(); while (Date.now() - t0 < 20000) { await sleep(500); }'), 'pass', 'ShortPause');
check('short empty clock spin', js('const t = Date.now() + 2000; while (Date.now() < t) {}'), 'pass', 'ShortPause');
check('long deadline with sleeps', js('const deadline = Date.now() + 60000; while (Date.now() < deadline) { await sleep(500); }'), 'block', 'PauseInLoop');
check('long empty clock spin', js('const t = Date.now() + 40000; while (Date.now() < t) {}'), 'block', 'BusyLoop');
check('external deadline', js('while (Date.now() < deadline) { await sleep(500); }'), 'block', 'PauseInLoop');
check('extended deadline', js('let d = Date.now() + 20000; d += 60000; while (Date.now() < d) { await sleep(500); }'), 'block', 'PauseInLoop');
check('performance deadline in do while', js('let t = performance.now() + 2000; do { await sleep(500); } while (performance.now() < t);'), 'pass', 'ShortPause');
check('BusyLoop: while on the clock', js('const end = Date.now() + 60000; while (Date.now() < end) {}'), 'block', 'BusyLoop');

check('PauseInLoop: while not up', js('let up = false; while (!up) { up = await check(); await sleep(8000); }'), 'block', 'PauseInLoop');
check('PauseInLoop: 20 times 8 s', js('for (let i = 0; i < 20; i++) { if (await check()) break; await sleep(8000); }'), 'block', 'PauseInLoop');
check('PauseInLoop: through a delay helper', js('const delay = ms => new Promise(r => setTimeout(r, ms)); while (!done()) { await delay(2000); }'), 'block', 'PauseInLoop');
check('PauseInLoop: a shell sleep in a script loop', js('while (true) { const r = await ' + tpl('curl -s localhost:3000') + '; await ' + tpl('sleep 5') + '; }'), 'block', 'PauseInLoop');

check('PauseOfUnknownLength: a name with no value', js('await sleep(ms)'), 'block', 'PauseOfUnknownLength');
check('PauseOfUnknownLength: shell sleep with an interpolated length', js('await ' + tpl('sleep ' + D + 'secs}')), 'block', 'PauseOfUnknownLength');

check('LongPause: sleep 45 s', js('await sleep(45000)'), 'block', 'LongPause');
check('LongPause: 6e4', js('await sleep(6e4)'), 'block', 'LongPause');
check('LongPause: two pauses of 20 s around work', js('await sleep(20000); await work(); await sleep(20000)'), 'block', 'LongPause');
check('LongPause: a delay helper called with 60 s', js('const delay = ms => new Promise(r => setTimeout(r, ms)); await delay(60000)'), 'block', 'LongPause');
check('LongPause: an alias of sleep', js('const s = sleep; await s(60000)'), 'block', 'LongPause');
check('LongPause: a shell sleep in a script', js('await ' + tpl('sleep 60')), 'block', 'LongPause');
check('LongPause: tools.Bash in a script', js("await tools.Bash({command: 'sleep 120'})"), 'block', 'LongPause');
check('LongPause: after a regex with a quote', js("const t = x.replace(/\"/g, '');\nawait sleep(60000)"), 'block', 'LongPause');

check('ShortPause: 1.5 s', js('await sleep(1500)'), 'pass', 'ShortPause');
check('ShortPause: 1e3', js('await sleep(1e3)'), 'pass', 'ShortPause');
check('ShortPause: a named constant', js('const SHORT = 500; await sleep(SHORT)'), 'pass', 'ShortPause');
check('ShortPause: 4 key presses, 0.5 s apart', js("for (let i = 0; i < 4; i++) { await key('Tab'); await sleep(500); }"), 'pass', 'ShortPause');
check('ShortPause: a wrapper named like the method it calls', js("async function goto(url) { await page.goto(url); await sleep(1000); }\nawait goto('http://localhost:3000')"), 'pass', 'ShortPause');
check('ShortPause: a shell sleep with a short timeout before nothrow', js('await ' + tpl('sleep 60') + '.timeout(3000).nothrow()'), 'pass', 'ShortPause');
check('ShortPause: a retry of 3 tries, 1.5 s apart', js('for (let k = 0; k < 3; k++) { try { await call(); break; } catch (e) { await sleep(1500); } }'), 'pass', 'ShortPause');

// ---- BusyLoop is only a loop that can spin: a loop over a list or a counted loop always ends (found by the replay of real calls, 2026-12-18)
check('BusyLoop: not a for-of with an empty body', js('for (const k of Object.keys(JSON.parse(t))) {}\nawait sleep(100)'), 'pass', 'ShortPause');
check('BusyLoop: not a for-of with a comment body', js('for (const l of LG) { /* nothing to add here */ }\nawait sleep(100)'), 'pass', 'ShortPause');
check('BusyLoop: not a counted for with an empty body', js('for (let i = 0; i < 5; i++) {}\nawait sleep(100)'), 'pass', 'ShortPause');
check('BusyLoop: not a shell loop over a list', sh('for f in a.txt b.txt; do :; done; sleep 1'), 'pass', 'ShortPause');
check('BusyLoop: while on a condition with an empty body', js("while (!fs.existsSync('done.txt')) {}"), 'block', 'BusyLoop');
check('BusyLoop: endless for with an empty body', js('for (;;) {}\nawait sleep(100)'), 'block', 'BusyLoop');
check('BusyLoop: shell while true with a colon body', sh('while :; do :; done'), 'block', 'BusyLoop');

// ---- a busy wait to a clock deadline is waiting, whatever its body does: it counts as a pause of the time left (issue 77, 2026-12-19)
check('LongPause: a counting loop on the clock for 40 s', js('const t9 = Date.now() + 40000; let n9 = 0; while (Date.now() < t9) { n9++; }'), 'block', 'LongPause');
check('LongPause: a loop with two statements on the clock for 60 s', js('let i = 0, total = 0; const end = Date.now() + 60000; while (Date.now() < end) { i++; total += i; }'), 'block', 'LongPause');
check('LongPause: a for with only a test on the clock for 45 s', js('let x = 1; const t = Date.now() + 45000; for (;Date.now() < t;) { x = x * 2 }'), 'block', 'LongPause');
check('LongPause: performance.now for 40 s', js('let n = 0; const t = performance.now() + 40000; while (performance.now() < t) { n++ }'), 'block', 'LongPause');
check('LongPause: a do while on the clock for 40 s', js('let n = 0; const t = Date.now() + 40000; do { n++ } while (Date.now() < t)'), 'block', 'LongPause');
check('LongPause: time since a start for 40 s', js('let n = 0; const t0 = Date.now(); while (Date.now() - t0 < 40000) { n++ }'), 'block', 'LongPause');
check('LongPause: a deadline made of a start and a named length', js('let n = 0; const span = 40000; const start = Date.now(); const end = start + span; while (Date.now() < end) { n++ }'), 'block', 'LongPause');
check('LongPause: a guard joined with AND does not hide the deadline', js('let n = 0, done = false; const t = Date.now() + 40000; while (!done && Date.now() < t) { n++ }'), 'block', 'LongPause');
check('LongPause: a helper that spins until its argument has passed', js('function spin(ms) { const end = Date.now() + ms; let n = 0; while (Date.now() < end) { n++ } }\nspin(40000)'), 'block', 'LongPause');
check('LongPause: a 20 s busy loop and a 20 s sleep add up', js('const t = Date.now() + 20000; let n = 0; while (Date.now() < t) { n++ }\nawait sleep(20000)'), 'block', 'LongPause');
check('PauseOfUnknownLength: a deadline from a name with no value', js('let n = 0; while (Date.now() < deadline) { n++ }'), 'block', 'PauseOfUnknownLength');
check('PauseOfUnknownLength: a clock test joined with OR can outlast the clock', js('let n = 0; const t = Date.now() + 2000; while (Date.now() < t || pending) { n++ }'), 'block', 'PauseOfUnknownLength');
check('ShortPause: a counting loop on the clock for 2 s', js('let n = 0; const t = Date.now() + 2000; while (Date.now() < t) { n++ }'), 'pass', 'ShortPause');
// a loop that awaits real work keeps the deadline-loop rules it had before (these must pass on the old code too)
check('a loop that awaits real work each round is not a busy wait', js('const t = Date.now() + 60000; while (Date.now() < t) { await work(); }'), 'pass');
// #130 (2026-12-20 08:12 IST): a constant 20 s deadline bounds this loop at 21 s (deadline + one 1 s pause), under the 30 s wall, so it passes; the 60 s twin below still blocks.
check('ShortPause: a 20 s deadline loop that awaits work and sleeps 1 s each round waits at most 21 s (#130)', js('const t = Date.now() + 20000; while (Date.now() < t) { await work(); await sleep(1000); }'), 'pass', 'ShortPause');
check('PauseInLoop: a 60 s deadline loop that awaits work and sleeps 1 s each round (#130)', js('const t = Date.now() + 60000; while (Date.now() < t) { await work(); await sleep(1000); }'), 'block', 'PauseInLoop');
check('ShortPause: 20 rounds of work and a 1 s pause is 20 s', js('for (let i = 0; i < 20; i++) { await work(); await sleep(1000); }'), 'pass', 'ShortPause');
check('a counted loop to a million is not a busy wait', js('let n = 0; for (let i = 0; i < 1e6; i++) { n++ }'), 'pass');

// ---- BusyLoop also judges a poll (issue #81, 2026-12-20): a loop with no counter and no pause that only probes (a shell call, fetch, a file test, Test-Path, Get-Process) and leaves on what the probe returned
check('BusyLoop: pagination advances the probe cursor', js('while (true) { const page = await fetch(url + cursor); if (!page.next) break; cursor = page.next }'), 'pass');
const healthz = tpl('curl -s http://localhost:3016/api/healthz');
check('BusyLoop: REPL while true, a curl and an exit on its output', js("while(true){const r=await " + healthz + ".nothrow(); if(r.stdout==='never')break}"), 'block', 'BusyLoop');
check('BusyLoop: REPL labelled endless for with a shell call and no exit', js('outer: for(;;){ await ' + tpl('git status') + '; }'), 'block', 'BusyLoop');
check('BusyLoop: PowerShell do until on a name set by Test-Path', ps('do { $r = Test-Path C:/nope } until ($r)'), 'block', 'BusyLoop');
check('BusyLoop: PowerShell while true with only Get-Process', ps('while ($true) { $p = Get-Process node }'), 'block', 'BusyLoop');
check('BusyLoop: REPL do while on the result the body read', js('do { r = await ' + tpl('curl -s localhost:3000') + ' } while (r.exitCode !== 0)'), 'block', 'BusyLoop');
check('BusyLoop: REPL while true that only tests a file', js("while (true) { if (await file('done.txt').exists()) break }"), 'block', 'BusyLoop');
check('BusyLoop: REPL while true with fetch and an exit on its status', js("while (true) { const r = await fetch('http://localhost:3000/health'); if (r.ok) break }"), 'block', 'BusyLoop');
check('BusyLoop: REPL while on a name set from the probe result', js('let ok = false; while (!ok) { const r = await ' + healthz + '.nothrow(); ok = r.exitCode === 0 }'), 'block', 'BusyLoop');
// A bounded loop of work is work, not a poll: it ends by itself (decision on r31, 2026-12-20).
check('BusyLoop: not a bounded count of 1000 real calls, that is work', js('for (let i = 0; i < 1000; i++) await ' + healthz), 'pass');
check('BusyLoop: not a for-of over files that builds each', js('for (const f of files) await build(f)'), 'pass');
check('BusyLoop: not a while on a queue that works through it', js('while (queue.length) await work(queue.shift())'), 'pass');
check('BusyLoop: not a retry that counts its tries', js("for (;;) { const r = await " + healthz + ".nothrow(); if (r.exitCode === 0 || ++tries > 5) break }"), 'pass');
check('BusyLoop: not a loop that handles each answer it gets', js("while (true) { const r = await fetch(url); const job = await r.json(); await handle(job) }"), 'pass');
check('BusyLoop: not a try block that handles what it fetched', js("while (true) { try { const r = await fetch(url); await handle(await r.json()) } catch (e) {} }"), 'pass');
check('BusyLoop: not a PowerShell for that counts', ps('for ($i = 0; $i -lt 10; $i++) { Test-Path C:/nope }'), 'pass');
check('BusyLoop: not a PowerShell do until that counts', ps('do { $r = Test-Path C:/nope; $n++ } until ($r -or $n -gt 5)'), 'pass');
// A poll with a pause keeps the answer of the pause stations: BusyLoop must not judge it too.
function notJudgedBy(name, event, station) {
  const r = explain(event);
  if ((r.items || []).some(i => i.station === station)) return fail(name, station + ' judged it too');
  passed++;
}
const pollWithPause = js("while(true){ const r = await " + tpl('npm test') + "; if (r.exitCode===0) break; await sleep(5000) }");
check('PauseInLoop: a REPL poll with a pause stays with the pause station', pollWithPause, 'block', 'PauseInLoop');
notJudgedBy('BusyLoop: not asked about a REPL poll that pauses', pollWithPause, 'BusyLoop');
const psPollWithPause = ps('do { $r = Test-Path C:/nope; Start-Sleep 2 } until ($r)');
check('PauseInLoop: a PowerShell poll with a pause stays with the pause station', psPollWithPause, 'block', 'PauseInLoop');
notJudgedBy('BusyLoop: not asked about a PowerShell poll that pauses', psPollWithPause, 'BusyLoop');
check('BusyLoop: control, the shell form of the same poll', sh('until curl -sf http://localhost:3016/x; do :; done'), 'block', 'BusyLoop');

// ---- found by the review of the build (2026-12-18 17:10 IST): each input below gave the wrong answer or took too long (plan section 5b)
const rv = newDir(), LIMIT = 2000;
// The real answer of the hook, not --explain: deny or allow, a clean contract, and the time it took.
function answer(name, event, want, maxMs, dir = rv) {
  const t = Date.now(); const r = plain(event, T0, dir); const ms = Date.now() - t;
  const out = String(r.stdout || ''); let clean = true;
  if (out.trim()) { try { JSON.parse(out); } catch { clean = false; } }
  if (r.status !== 0 || r.stderr || !clean) return fail(name, 'exit ' + r.status + ', stderr ' + JSON.stringify(String(r.stderr || '').slice(0, 80)) + ', output ' + JSON.stringify(out.slice(0, 60)));
  const got = /"deny"/.test(out) ? 'deny' : 'allow';
  if (want && got !== want) return fail(name, got + ', want ' + want);
  if (maxMs && ms > maxMs) return fail(name, ms + ' ms, limit ' + maxMs + ' ms');
  passed++;
}
// shell grammar
check('PauseInLoop: a case inside a while loop', sh('while true; do\n  s=$(gh run view 1 --json status -q .status)\n  case "$s" in completed) break;; *) sleep 10;; esac\ndone'), 'block', 'PauseInLoop');
check('LongPause: output and errors sent to a file is not a background job', sh('sleep 45 &>/dev/null'), 'block', 'LongPause');
check('LongPause: a pipe of output and errors is not a background job', sh('sleep 45 |& cat'), 'block', 'LongPause');
check('a counted loop of 60 s with its output sent to a file', sh('for i in 1 2 3; do sleep 20; done &> /tmp/log'), 'block');
check('LongPause: inside an open here-document', sh('cat <<EOF\n$(sleep 60)\nEOF'), 'block', 'LongPause');
check('LongPause: after an array length', sh('n=' + D + '#a[@]}; sleep 60'), 'block', 'LongPause');
check('LongPause: a command word split by empty quotes', sh('sl""eep 60'), 'block', 'LongPause');
// wrappers and their flags
for (const [n, c] of [['sudo -E', 'sudo -E sleep 60'], ['env -i', 'env -i sleep 60'], ['time -p', 'time -p sleep 60'], ['ssh -t', "ssh -t host 'sleep 60'"], ['wsl -e', 'wsl -e sleep 60'], ['wsl -d', 'wsl -d Ubuntu sleep 60'], ['exec', 'exec sleep 60'], ['setsid', 'setsid sleep 60']]) check('LongPause: behind ' + n, sh(c), 'block', 'LongPause');
check('timeout with a kill flag around real work is a limit', sh('timeout -k 5 600 cargo test'), 'pass');
check('ShortPause: timeout with a signal flag caps a long sleep at 10 s', sh('timeout -s KILL 10 sleep 60'), 'pass', 'ShortPause');
// PowerShell quoting
check('LongPause: PowerShell text with a backtick escape before it', ps('Write-Host "a' + B + 'nb"; Start-Sleep -Seconds 60'), 'block', 'LongPause');
check('LongPause: PowerShell path that ends in a backslash before it', ps('Set-Location "C:\\dir\\"; Start-Sleep -Seconds 60'), 'block', 'LongPause');
// inline code and commands that run their words
check('LongPause: python sleep written as 1e3', sh('python -c "import time; time.sleep(1e3)"'), 'block', 'LongPause');
check('PauseOfUnknownLength: python sleep of a name', sh('python3.12 -c "import time; time.sleep(n)"'), 'block', 'PauseOfUnknownLength');
check('LongPause: text piped into a shell is read as shell code', sh("echo 'sleep 60' | sh"), 'block', 'LongPause');
check('unknown: a bare sleep word after a command nobody listed', sh('mytool sleep 60'), 'note', 'UnknownBin');
// script reader
check('a shell sleep joined to a name with a value', js('const n = 60; await $("sleep " + n)'), 'block');
check('PauseOfUnknownLength: a tools.Bash sleep joined to a name', js("await tools.Bash({command: 'sleep ' + n})"), 'block', 'PauseOfUnknownLength');
check('BackgroundJob: tools.Bash with run_in_background', js("await tools.Bash({command: 'sleep 60', run_in_background: true})"), 'pass', 'BackgroundJob');
check('two helpers that call each other, with a pause', js('async function a(){ await sleep(2000); return b() } async function b(){ return a() } await a()'), 'block');
check('BusyLoop: while with only a comment in its body', js('while (!ready) { /* spin */ }'), 'block', 'BusyLoop');
// a reader never loses what it already found
check('LongPause: kept when a later part has 70 nested brackets', sh('sleep 45; sleep $((' + '('.repeat(70) + '1' + ')'.repeat(70) + '))'), 'block', 'LongPause');
let chain = 'async function f0(){ await work() }\n';
for (let i = 1; i <= 22; i++) chain += 'async function f' + i + '(){ await f' + (i - 1) + '(); await f' + (i - 1) + '(); }\n';
check('LongPause: after 22 helpers that each call the one before twice', js(chain + 'await f22();\nawait sleep(60000)'), 'block', 'LongPause');
answer('a state folder that cannot be written still blocks a long pause', sh('tail -n 1 x; sleep 45'), 'deny', 0, join(HOOK, 'x'));
// speed: every input up to 1 MB within 2 s
answer('speed: a sleep of 100,000 digits', js('await sleep(' + '9'.repeat(100000) + ')'), 'deny', LIMIT);
answer('speed: a loop list of 100,000 digits', sh('for i in ' + '9'.repeat(100000) + '; do sleep 1; done'), 'allow', LIMIT);
answer('speed: 90,000 open setTimeout calls in a node -e text', sh('node -e "' + 'setTimeout('.repeat(90000) + '"'), null, LIMIT);
answer('speed: 200,000 nested for headers', js('for('.repeat(200000) + ')'.repeat(200000) + 'sleep(1)'), null, LIMIT);
{ const d = newDir(); answer('speed: 58,000 unlisted commands with a bare sleep word', sh('mytool sleep 1;'.repeat(58000)), 'allow', LIMIT, d);
  const f = join(d, 'unknown.jsonl'); const n = existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).length : 0;
  if (n < 1 || n > 20) fail('unknown list: one call adds between 1 and 20 lines', n + ' lines'); else passed++; }

// ---- a note is only for something that can wait and cannot be measured (a sample of 3,742 real calls on 2026-12-18 17:45 IST: 225 got a note; plan section 5b rule 12)
function noNote(name, event) {
  const r = explain(event);
  if (r.bin !== 'pass' || (r.items || []).some(i => i.bin !== 'pass')) return fail(name, 'want pass with no note; got ' + r.bin + ' by ' + (r.items || []).map(i => i.station + ':' + i.bin).join(','));
  if (r.code !== 0 || r.err) return fail(name, 'exit ' + r.code + ' stderr ' + JSON.stringify(r.err));
  passed++;
}
noNote('no note: tail -3 at the end of a pipe', sh('git log --oneline | tail -3'));
noNote('no note: tail -n of a file', sh('tail -n 15 work/run.log'));
noNote('no note: tail -c of a file behind rtk', sh('rtk tail -c 700 out.txt'));
noNote('no note: Get-Content -Tail with no -Wait', ps('Get-Content -Tail 30 a.txt'));
noNote('no note: a time limit on a build', js('const r = await ' + tpl('npm run build') + '.timeout(600000); log(r)'));
noNote('no note: the word timeout as a name', js('async function runNode(name, code, timeout = 120000) { return run(name, code, { timeout }); }'));
noNote('no note: the word tail as a name', js('const tail = lines.slice(-5); log(tail)'));
noNote('no note: a test name that holds the letters of sleep and ping', sh('python -m unittest test_sleeping_transcriber'));
noNote('no note: ForEach with a comment in PowerShell', ps('$list | ForEach-Object { # each one\n  Write-Host $_ }'));
noNote('no note and no pause: two reads of last lines, each with a time limit', js('const a = await ' + tpl('tail -n 30 a.txt') + '.timeout(20000); const b = await ' + tpl('tail -n 10 b.txt') + '.timeout(20000); log(a, b)'));

// ---- found by the second review (2026-12-18 18:25 IST): every input below gave the wrong answer on commit 22bdba7 (plan section 5c)
const SER = 'mcp__serena__execute_shell_command';
// waits that passed
check('LongPause: python code from a here-document', sh("python3 - <<'EOF'\nimport time\ntime.sleep(60)\nEOF"), 'block', 'LongPause');
check('a node timer of 60 s from a here-document', sh("node - <<'EOF'\nsetTimeout(() => {}, 60000)\nEOF"), 'block');
check('LongPause: a shell script from a here-document', sh("bash <<'EOF'\nsleep 60\nEOF"), 'block', 'LongPause');
check('unknown: python code piped into the interpreter', sh('echo "import time; time.sleep(60)" | python3'), 'note', 'UnknownBin');
check('PauseInLoop: seq up to a name with no value', sh('for i in $(seq 1 $N); do curl -s x; sleep 5; done'), 'block', 'PauseInLoop');
check('seq up to a name with the value 60, 5 s each', sh('N=60; for i in $(seq 1 $N); do curl -s x; sleep 5; done'), 'block');
check('PauseInLoop: seq up to a name in braces', sh('for i in $(seq 1 ' + D + 'MAX}); do curl -s x; sleep 5; done'), 'block', 'PauseInLoop');
check('LongPause: the Serena shell tool called from a script', js("await tools.mcp__serena__execute_shell_command({command: 'sleep 45'})"), 'block', 'LongPause');
check('commands taken from a list in a script', js("for (const c of ['sleep 40', 'sleep 40']) { await tools.Bash({command: c}) }"), 'block');
check('LongPause: the Serena shell has no background sign, timeout', sh('timeout /t 60 & echo done', SER), 'block', 'LongPause');
check('LongPause: the Serena shell has no background sign, ping', sh('ping -n 60 127.0.0.1 >nul & echo done', SER), 'block', 'LongPause');
check('LongPause: the Serena shell has no background sign, sleep', sh('sleep 60 &', SER), 'block', 'LongPause');
check('LongPause: inside cmd /c the ampersand joins commands', sh('cmd /c "timeout /t 60 & echo done"'), 'block', 'LongPause');
for (const [n, c] of [['docker exec', 'docker exec -it web tail -f /var/log/app.log'], ['kubectl exec', 'kubectl exec pod -- tail -f /var/log/x'], ['find -exec', "find . -name '*.log' -exec tail -f {} +"], ['docker-compose logs', 'docker-compose logs -f web'], ['oc logs', 'oc logs -f pod/x'], ['aws logs tail', 'aws logs tail /x --follow'], ['tail -fn100', 'tail -fn100 app.log']]) check('EndlessFollow: ' + n, sh(c), 'block', 'EndlessFollow');
for (const [n, c] of [['Get-Content -Wait:$true', 'Get-Content app.log -Wait:$true'], ['type -Wait', 'type app.log -Wait'], ['cat -Wait', 'cat app.log -Wait -Tail 10'], ['behind an assignment', '$out = Get-Content app.log -Wait']]) check('EndlessFollow: PowerShell ' + n, ps(c), 'block', 'EndlessFollow');
for (const [n, c] of [['ping', '$o = ping -n 60 localhost'], ['Test-Connection', '$r = Test-Connection localhost -Count 60 -Quiet'], ['Start-Sleep', '$x = Start-Sleep 60']]) check('a PowerShell wait behind an assignment: ' + n, ps(c), 'block');
for (const [n, c] of [['su -c', 'su -c "sleep 60" root'], ['docker run sh -c', 'docker run --rm alpine sh -c "sleep 60"'], ['kubectl run sh -c', 'kubectl run x --image=busybox -- sh -c "sleep 60"'], ['flock -c', 'flock /tmp/l -c "sleep 60"'], ['git rebase -x', "git rebase -x 'sleep 60' HEAD~3"], ['docker exec', 'docker exec c sleep 60'], ['find -exec', 'find . -exec sleep 60 {} \\;']]) check('LongPause: a command that runs its words, ' + n, sh(c), 'block', 'LongPause');
check('a python loop of 60 times 2 s', sh('python -c "import time\nfor i in range(60): time.sleep(2)"'), 'block');
check('LongPause: python asyncio.sleep', sh('python -c "import asyncio; asyncio.run(asyncio.sleep(60))"'), 'block', 'LongPause');
check('ping6 with a count of 60', sh('ping6 -c 60 ::1'), 'block');
check('a background sleep that the same command waits for', sh('sleep 300 & wait'), 'block');
// ordinary work that was blocked
for (const [n, c] of [['a time limit from a name', 'timeout $T npm test'], ['a time limit from a name with a default', 'timeout ' + D + 'TEST_TIMEOUT:-120} npm test'], ['a time limit from a quoted name', 'timeout "$T" pytest -x'], ['wait for the own server after the work', 'node server.js & PID=$!; sleep 2; curl -s localhost:3000; kill $PID; wait $PID'], ['two jobs side by side and wait', 'npm test & npm run lint & wait'], ['command -v asks if timeout exists', 'command -v timeout >/dev/null && echo yes'], ['command -v sleep', 'command -v sleep'], ['ping with a count and a Linux TTL', 'ping -c 3 -t 64 8.8.8.8'], ['journalctl -F lists field values', 'journalctl -F _SYSTEMD_UNIT'], ['a while read loop over a file', 'while IFS= read -r l; do :; done < f']]) check('pass: ' + n, sh(c), 'pass');
check('pass: Wait-Process with a limit of 20 s', ps('Wait-Process -Id 1 -Timeout 20'), 'pass');
check('ShortPause: if and else are two ways, not a sum', js('if (ok) { await sleep(20000) } else { await sleep(20000) }'), 'pass', 'ShortPause');
noNote('no note: an unknown command with the word watch', js('const r = await ' + tpl(D + 'bin} watch --run ' + D + 'file}') + '; log(r)'));
{ const r = explain(js('await ' + tpl(D + 'tool} sleep 60')));
  if ((r.items || []).some(i => /NaN/.test(String(i.text)))) fail('an item shows the text as written, not NaN', JSON.stringify(r.items.map(i => i.text))); else passed++; }

// ---- round 7: doors, other tools that can wait (PLAN-round7.md section 3)
const door = (tool_name, tool_input, id) => ({ hook_event_name: 'PreToolUse', tool_name, session_id: 's' + (++seq), tool_input, ...(id ? { tool_use_id: id } : {}) });
const CTX = 'mcp__context-mode__ctx_execute', CTXB = 'mcp__context-mode__ctx_batch', SYSH = 'mcp__synapse__shell', IDE = 'mcp__ide__executeCode', BW = 'mcp__synapse__browser_wait';
// #137
const pyEvent = code => door(CTX, { language: 'python', code });
check('Python module alias', pyEvent('import time as t\nt.sleep(60)'), 'block', 'LongPause');
check('Python direct import', pyEvent('import time; time.sleep(60)'), 'block', 'LongPause');
check('Python function alias', pyEvent('from time import sleep as zz; zz(60)'), 'block');
check('Python short alias call', pyEvent('import time as t\nt.sleep(2)'), 'pass', 'ShortPause');
check('Python alias last', pyEvent('import os, time as t\nt.sleep(60)'), 'block', 'LongPause');
check('Python alias after a comma with no space', pyEvent('import os,time as t\nt.sleep(60)'), 'block', 'LongPause');
check('Python inline alias', sh('python -c "import time as t; t.sleep(60)"'), 'block', 'LongPause');
check('Python inline alias after a comma with no space', sh('python -c "import os,time as t; t.sleep(60)"'), 'block', 'LongPause');
check('Python clock read', sh('python -c "import time as t; print(t.time())"'), 'pass');
check('Python alias first', pyEvent('import time as t, os\nt.sleep(60)'), 'block', 'LongPause');
check('Python asyncio alias', pyEvent('import asyncio as aio; await aio.sleep(60)'), 'block', 'LongPause');
check('Python quoted import', pyEvent('print("import time as t"); t.sleep(60)'), 'pass');
// #136: the tool kills the entire call at timeoutMs.
const ctxTimer = 'await new Promise(r => setTimeout(r, 60000))';
check('door ctx_execute: JS 5 s limit', door(CTX, { language: 'javascript', code: ctxTimer, timeoutMs: 5000 }), 'pass', 'ShortPause');
check('door ctx_execute: Python 5 s limit', door(CTX, { language: 'python', code: 'import time; time.sleep(60)', timeoutMs: 5000 }), 'pass', 'ShortPause');
check('door ctx_execute: JS no limit', door(CTX, { language: 'javascript', code: ctxTimer }), 'block', 'LongPause');
check('door ctx_execute: JS 120 s limit', door(CTX, { language: 'javascript', code: ctxTimer, timeoutMs: 120000 }), 'block', 'LongPause');
check('door ctx_execute: 5 s limit', door(CTX, { language: 'shell', code: 'sleep 60', timeoutMs: 5000 }), 'pass', 'ShortPause');
check('door ctx_execute: 25 s limit', door(CTX, { language: 'shell', code: 'sleep 60', timeoutMs: 25000 }), 'pass', 'ShortPause');
check('door ctx_execute: no limit', door(CTX, { language: 'shell', code: 'sleep 60' }), 'block', 'LongPause');
check('door ctx_execute: 120 s limit', door(CTX, { language: 'shell', code: 'sleep 60', timeoutMs: 120000 }), 'block', 'LongPause');
check('door ctx_execute: invalid limit', door(CTX, { language: 'shell', code: 'sleep 60', timeoutMs: 'abc' }), 'block', 'LongPause');
check('Bash: 5 s deadline on 120 s sleep', sh('timeout 5 sleep 120'), 'pass', 'ShortPause');
check('door ctx_execute: shell sleep 45', door(CTX, { language: 'shell', code: 'sleep 45' }), 'block', 'LongPause');
check('door ctx_execute: powershell Start-Sleep 60', door(CTX, { language: 'powershell', code: 'Start-Sleep 60' }), 'block', 'LongPause');
check('door ctx_execute: python time.sleep', door(CTX, { language: 'python', code: 'import time\ntime.sleep(60)' }), 'block', 'LongPause');
check('door ctx_execute: javascript timer of 60 s', door(CTX, { language: 'javascript', code: 'await new Promise(r => setTimeout(r, 60000))' }), 'block');
check('door ctx_execute: typescript loop with a pause', door(CTX, { language: 'typescript', code: 'while (!(await up())) { await new Promise(r => setTimeout(r, 5000)) }' }), 'block', 'PauseInLoop');
check('door ctx_execute: a follow', door(CTX, { language: 'shell', code: 'tail -f app.log' }), 'block', 'EndlessFollow');
check('door ctx_execute: the ampersand is not trusted', door(CTX, { language: 'shell', code: 'sleep 60 &' }), 'block', 'LongPause');
check('door ctx_execute: background flag', door(CTX, { language: 'shell', code: 'sleep 300', background: true }), 'pass', 'BackgroundJob');
check('door ctx_execute: short pause', door(CTX, { language: 'shell', code: 'sleep 2; git status' }), 'pass', 'ShortPause');
uncaught('door ctx_execute: plain shell work', door(CTX, { language: 'shell', code: 'git log --oneline -5' }));
uncaught('door ctx_execute: plain python work', door(CTX, { language: 'python', code: 'print(sum(range(10)))' }));
check('door ctx_batch: two sleeps of 20 s add up', door(CTXB, { commands: ['sleep 20', 'sleep 20'], queries: ['x'] }), 'block', 'LongPause');
check('door ctx_batch: a wait in the third command', door(CTXB, { commands: ['git status', 'npm test', 'sleep 45'], queries: ['x'] }), 'block', 'LongPause');
uncaught('door ctx_batch: plain work', door(CTXB, { commands: ['git status', 'git log -3'], queries: ['what changed'] }));
noNote('door ctx_batch: a sign in the questions is no wait', door(CTXB, { commands: ['git log -3'], queries: ['where is sleep 60 called'] }));
check('door synapse shell: sleep with its length as an argument', door(SYSH, { operation: 'run', command: 'sleep', args: ['45'] }), 'block', 'LongPause');
check('door synapse shell: powershell -Command', door(SYSH, { command: 'powershell', args: ['-NoProfile', '-Command', 'Start-Sleep 60'] }), 'block', 'LongPause');
check('door synapse shell: a durable job is a background job', door(SYSH, { operation: 'start', command: 'sleep', args: ['300'] }), 'pass', 'BackgroundJob');
uncaught('door synapse shell: plain work', door(SYSH, { operation: 'run', command: 'git', args: ['status'] }));
// Issue #35: a status read of a durable job is a Poll of the job it names; cancel is none; Codex keeps no log, so for it status stays no Poll.
// A status read is a wait only after this caller received that job's end. A job this caller has no record of passes (fail open).
check('door synapse shell: a status read of a job this caller has no record of passes (fail open)', door(SYSH, { operation: 'status', job_id: 'j1' }), 'pass', 'PollWithRunningScript');
uncaught('door synapse shell: a status read that names no job is no Poll', door(SYSH, { operation: 'status' }));
uncaught('door synapse shell: cancelling a job is no Poll', door(SYSH, { operation: 'cancel', job_id: 'j1' }));
{
  const dir = newDir();
  const call = (hook, operation, sid, id = 'j1', extra = {}) => ({ hook_event_name: hook, tool_name: SYSH, session_id: sid, tool_use_id: 'j-' + operation, tool_input: { operation, job_id: id, ...(operation === 'start' ? { command: 'sleep', args: ['300'] } : {}) }, ...extra });
  const reply = (operation, status, id = 'j1') => JSON.stringify({ operation, [operation]: { job: { job_id: id, status } } });
  plain(call('PreToolUse', 'start', 'j-s'), T0, dir);
  plain(call('PostToolUse', 'start', 'j-s', 'j1', { tool_response: reply('start', 'running') }), T0 + 200, dir);
  plain(call('PostToolUse', 'start', 'j-s', 'j2', { tool_response: reply('start', 'running', 'j2') }), T0 + 300, dir);
  check('door synapse shell: a status read while the job runs passes', call('PreToolUse', 'status', 'j-s'), 'pass', 'PollWithRunningScript', T0 + 10000, dir);
  check('door synapse shell: another caller has no record of that job, so its status read passes (fail open)', call('PreToolUse', 'status', 'j-other'), 'pass', 'PollWithRunningScript', T0 + 10000, dir);
  check('door synapse shell: a Poll gets nothing from a running job', poll('j-s'), 'block', 'PollWithNothingRunning', T0 + 10000, dir);
  plain(call('PostToolUse', 'status', 'j-s', 'j1', { tool_response: reply('status', 'ok') }), T0 + 10100, dir);
  check('door synapse shell: after the finished reply a status read of that job is a Poll with nothing running', call('PreToolUse', 'status', 'j-s'), 'block', 'PollWithNothingRunning', T0 + 20000, dir);
  check('door synapse shell: job A ended, job B running: a status read of B passes', call('PreToolUse', 'status', 'j-s', 'j2'), 'pass', 'PollWithRunningScript', T0 + 20000, dir);
  const real = plain(call('PreToolUse', 'status', 'j-s'), T0 + 20000, dir);
  if (real.stdout.includes('"deny"') && real.stdout.includes('[station: PollWithNothingRunning]')) passed++; else fail('door synapse shell: the real status read after the end is denied and names its station', real.stdout.slice(0, 120));
}
{
  const r = spawnSync(process.execPath, [HOOK, '--codex', '--explain'], { input: JSON.stringify(door(SYSH, { operation: 'status', job_id: 'j1' })), encoding: 'utf8', timeout: 15000, env: { ...process.env, WAIT_GUARD_STATE_DIR: shared, WAIT_GUARD_NOW: String(T0) } });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* reported below */ }
  if (r.status === 0 && j.bin === 'pass' && Array.isArray(j.signs) && !j.signs.length && !(j.items || []).length) passed++; else fail('door synapse shell: Codex keeps no log, so a status read stays no Poll', String(r.stdout).slice(0, 120));
}
check('door ide: python sleep', door(IDE, { code: 'import time\ntime.sleep(60)' }), 'block', 'LongPause');
uncaught('door ide: python work', door(IDE, { code: 'df.describe()' }));
check('door browser wait: a limit of 5 s', door(BW, { operation: 'for_condition', wait: { condition: 'selector', selector: { selector: '#save', timeout_ms: 5000 } } }), 'pass', 'ShortPause');
check('door browser wait: a limit of 60 s', door(BW, { operation: 'for_condition', wait: { condition: 'text', text: { text: 'Saved', timeout_ms: 60000 } } }), 'block', 'LongPause');
check('door browser wait: no limit written', door(BW, { operation: 'for_condition', wait: { condition: 'load_state', load_state: { state: 'load' } } }), 'note', 'UnknownBin');

// ---- round 7: the clock (PLAN-round7.md section 4). A real Post event carries duration_ms and tool_input (measured), so the clock keeps no record of its own.
import { readdirSync as listDir } from 'node:fs';
const post = (tool_name, tool_input, duration_ms, name = 'PostToolUse') => ({ hook_event_name: name, tool_name, session_id: 's' + (++seq), tool_use_id: 'tu' + seq, tool_input, tool_response: { stdout: 'ok' }, ...(duration_ms === undefined ? {} : { duration_ms }) });
const slowList = dir => { const f = join(dir, 'slow.jsonl'); return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []; };
const clean = r => r.status === 0 && !r.stderr && (!String(r.stdout || '').trim() || (() => { try { JSON.parse(r.stdout); return true; } catch { return false; } })());
// sends one end event; gives the answer, the lines of the slow list and the files of the state folder
function timed(ev, dir = newDir()) { const po = plain(ev, T0, dir); return { po, dir, lines: slowList(dir), said: String(po.stdout || ''), files: listDir(dir) }; }
const expect = (name, ok, text) => ok ? passed++ : fail(name, text);
const quiet = (name, ev) => { const r = timed(ev); expect(name, clean(r.po) && r.said.trim() === '' && r.files.length === 0, 'said ' + r.said.slice(0, 80) + ' files ' + r.files.join()); };
{ const r = timed(post('Bash', { command: 'npm test' }, 95000));
  expect('clock: a build of 95 s gets one line in the slow list', clean(r.po) && r.lines.length === 1 && r.lines[0].tool === 'Bash' && r.lines[0].ms === 95000 && r.lines[0].noted === false && r.lines[0].text === 'npm' && Array.isArray(r.lines[0].signs) && Number.isFinite(r.lines[0].at), JSON.stringify(r.lines) + ' status ' + r.po.status);
  expect('clock: a long build gets no message', r.said.trim() === '', r.said.slice(0, 120));
  expect('clock: the slow list is the only file it writes', r.files.join() === 'slow.jsonl', r.files.join()); }
quiet('clock: a call of 5 s writes nothing', post('Bash', { command: 'npm test' }, 5000));
quiet('clock: one millisecond under the limit writes nothing', post('Bash', { command: 'npm test' }, 29999));
{ const r = timed(post('Bash', { command: 'npm test' }, 30000)); expect('clock: exactly the limit is slow', r.lines.length === 1 && r.lines[0].ms === 30000, JSON.stringify(r.lines)); }
{ const r = timed(post('Bash', { command: 'mytool sleep 60' }, 62000)); let ctx = '';
  try { ctx = JSON.parse(r.said).hookSpecificOutput.additionalContext; } catch {}
  expect('clock: a noted call that ran 62 s gets the message', clean(r.po) && /wait-guard/.test(ctx) && /62 s/.test(ctx), r.said.slice(0, 200));
  expect('clock: the message names the event PostToolUse', /"hookEventName"\s*:\s*"PostToolUse"/.test(r.said), r.said.slice(0, 120));
  expect('clock: a noted long call is marked in the slow list', r.lines.length === 1 && r.lines[0].noted === true, JSON.stringify(r.lines));
  expect('clock: reading the call again adds nothing to the unknown list', !r.files.includes('unknown.jsonl'), r.files.join()); }
quiet('clock: a noted call that ran 3 s gets no message', post('Bash', { command: 'mytool sleep 60' }, 3000));
{ const r = timed(post('Bash', { command: 'npm run build' }, 31000, 'PostToolUseFailure')); expect('clock: a call that failed after 31 s is timed too', clean(r.po) && r.lines.length === 1 && r.lines[0].ms === 31000 && r.said.trim() === '', JSON.stringify(r.lines) + r.said.slice(0, 80)); }
{ const r = timed(post('Bash', { command: 'mytool sleep 60' }, 62000, 'PostToolUseFailure')); expect('clock: the message of a failed call names PostToolUseFailure', /"hookEventName"\s*:\s*"PostToolUseFailure"/.test(r.said) && /62 s/.test(r.said), r.said.slice(0, 160)); }
quiet('clock: an end event with no run time writes nothing', post('Bash', { command: 'npm test' }, undefined));
quiet('clock: a run time that is text writes nothing', post('Bash', { command: 'npm test' }, '95000'));
quiet('clock: a negative run time writes nothing', post('Bash', { command: 'npm test' }, -95000));
quiet('clock: a run time of null writes nothing', post('Bash', { command: 'npm test' }, null));
quiet('clock: a background job is not timed', post('Bash', { command: 'npm run dev', run_in_background: true }, 95000));
quiet('clock: a door background job is not timed', post(CTX, { language: 'shell', code: 'npm run dev', background: true }, 95000));
{ const r = timed(post('Poll', {}, 60000));
  expect('clock: Poll writes collection evidence but is not timed', clean(r.po) && r.said.trim() === '' && r.lines.length === 0 && r.files.length === 1 && r.files[0].endsWith('.log') && JSON.parse(readFileSync(join(r.dir, r.files[0]), 'utf8').trim())[0] === 'COLLECT', r.files.join()); }
quiet('clock: a tool the guard does not check is not timed', post('Read', { file_path: 'x' }, 95000));
{ const r = timed(post(CTX, { language: 'shell', code: 'npm test' }, 40000)); expect('clock: a door call is timed', r.lines.length === 1 && r.lines[0].tool === CTX && r.lines[0].ms === 40000 && r.lines[0].text === 'npm', JSON.stringify(r.lines)); }
{ const r = timed(post(BW, { operation: 'for_condition', wait: { condition: 'load_state', load_state: { state: 'load' } } }, 45000)); expect('clock: a browser wait with no limit that ran 45 s gets the message', /45 s/.test(r.said) && r.lines.length === 1 && r.lines[0].noted === true, r.said.slice(0, 120) + JSON.stringify(r.lines)); }
{ const r = timed(post('Bash', { command: 'npm test -- ' + 'x'.repeat(5000) }, 40000)); expect('clock: the text in the slow list is cut short', r.lines.length === 1 && String(r.lines[0].text).length <= 300, r.lines.length + ' lines, text ' + (r.lines[0] ? String(r.lines[0].text).length : 0)); }
{ const r = timed(post('Bash', { command: 'sleep 45' }, 46000)); expect('clock: an end event never denies', clean(r.po) && !/"deny"/.test(r.said), r.said.slice(0, 120)); }
{ const d = newDir(); const pre = door('Bash', { command: 'npm test' }, 'c20'); const r0 = plain(pre, T0, d);
  expect('clock: a start event of a shell call writes no file', clean(r0) && listDir(d).length === 0, listDir(d).join()); }
{ const d = newDir(); const ev = post('Bash', { command: 'npm test' }, 95000); plain(ev, T0, d);
  const p = plain({ hook_event_name: 'PreToolUse', tool_name: 'Poll', session_id: ev.session_id, tool_input: {} }, T0 + 1000, d);
  expect('clock: a slow line is not a running script for Poll', /"deny"/.test(String(p.stdout)), String(p.stdout).slice(0, 100)); }
{ const d = newDir(); timed(post('Bash', { command: 'npm test' }, 40000), d); const r = timed(post('Bash', { command: 'npm run lint' }, 91000), d);
  expect('clock: two slow calls give two lines', r.lines.length === 2 && r.lines[0].ms === 40000 && r.lines[1].ms === 91000, JSON.stringify(r.lines.map(x => x.ms))); }
{ const d = newDir(); const ev = post('REPL', { code: 'const x = await build(); x' }, 35000); const r = timed(ev, d);
  expect('clock: a script call that held 35 s is in the slow list', r.lines.length === 1 && r.lines[0].tool === 'REPL' && r.lines[0].ms === 35000, JSON.stringify(r.lines)); }

// ---- issue 39: the slow list and the unknown list keep the first word of a call and nothing after it (the rest of a command or a script can hold a secret)
// First word = the first whitespace-separated word with no "=" in it, cut to firstWordChars of src/config.json; no such word gives ''.
const firstWordChars = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'src', 'config.json'), 'utf8')).firstWordChars;
const rawList = (dir, name) => existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8') : '';
function keepsOnly(name, tool, input, ms, word, hidden) {
  const r = timed(post(tool, input, ms)); const raw = rawList(r.dir, 'slow.jsonl');
  expect(name, clean(r.po) && r.lines.length === 1 && r.lines[0].text === word && hidden.every(h => !raw.includes(h)), 'rows ' + raw.slice(0, 240));
}
expect('config: firstWordChars is a positive whole number', Number.isInteger(firstWordChars) && firstWordChars > 0, String(firstWordChars));
keepsOnly('slow list: a flag with a secret keeps the tool name only', 'Bash', { command: 'npm test --token=abc123 --long-arg' }, 95000, 'npm', ['abc123', 'long-arg', '--token']);
keepsOnly('slow list: a leading assignment is skipped and its value never kept', 'Bash', { command: 'TOKEN=abc123 npm run build' }, 95000, 'npm', ['abc123', 'TOKEN']);
keepsOnly('slow list: a PowerShell assignment is skipped and its value never kept', 'PowerShell', { command: "$env:KEY='abc123'; npm test" }, 95000, 'npm', ['abc123', 'KEY']);
keepsOnly('slow list: a text of assignments only keeps an empty text', 'Bash', { command: 'TOKEN=abc123 KEY=xyz789' }, 95000, '', ['abc123', 'xyz789', 'TOKEN']);
keepsOnly('slow list: a first word on a later line is still the first word', 'Bash', { command: '\n  KEY=abc123\n  npm test' }, 95000, 'npm', ['abc123', 'KEY']);
keepsOnly('slow list: a script keeps its first word only', 'REPL', { code: "const token = 'abc123'; await build()" }, 95000, 'const', ['abc123', 'token']);
keepsOnly('slow list: a door call keeps its first word only', CTX, { language: 'shell', code: 'TOKEN=abc123 npm test' }, 40000, 'npm', ['abc123', 'TOKEN']);
{ const r = timed(post('Bash', { command: 'x'.repeat(5000) + ' --token=abc123' }, 95000)); const raw = rawList(r.dir, 'slow.jsonl');
  expect('slow list: a first word of 5,000 characters is cut to firstWordChars', r.lines.length === 1 && Number.isInteger(firstWordChars) && r.lines[0].text === 'x'.repeat(firstWordChars) && !raw.includes('abc123'), 'text length ' + (r.lines[0] ? String(r.lines[0].text).length : 0)); }
{ const r = timed(post('Bash', { command: 'mytool sleep 60 --apikey=hunter2 deploytarget' }, 62000)); const raw = rawList(r.dir, 'slow.jsonl');
  expect('slow list: a noted call keeps its first word only', clean(r.po) && r.lines.length === 1 && r.lines[0].noted === true && r.lines[0].text === 'mytool' && !/hunter2|deploytarget|apikey/.test(raw + r.said), 'rows ' + raw.slice(0, 240) + ' said ' + r.said.slice(0, 120)); }

// Quoted assignment values must never become the stored word.
{
  const { UnknownBin } = await import('./src/UnknownBin.mjs');
  for (const source of ['KEY="a b" npm test', "KEY='a b' npm test", 'KEY="a \\"b c" npm test', 'KEY="a b']) {
    const word = source.endsWith('test') ? 'npm' : '';
    expect('first word: quoted assignment ' + source, UnknownBin.firstWord(source) === word, JSON.stringify(UnknownBin.firstWord(source)));
  }
  keepsOnly('slow list: quoted assignment stays private', 'Bash', { command: 'KEY="a b" npm test' }, 95000, 'npm', ['KEY', 'b"']);
  const bin = new UnknownBin();
  const source = 'KEY="' + 'x'.repeat(290) + ' private tail" mytool sleep 60';
  bin.note({ now: T0, tool: 'Bash', hook: 'PreToolUse' }, [], { text: source });
  expect('unknown list: parse full assignment before shortening', JSON.parse(bin.lines[0]).text === 'mytool', bin.lines[0]);
}

// ---- round 7: reader holes seen while checking the build (PLAN-round7.md section 3b)
check('door ctx_execute: a language the table does not name is read as shell', door(CTX, { language: 'bash', code: 'sleep 45' }), 'block', 'LongPause');
uncaught('door ctx_execute: plain work in a language the table does not name', door(CTX, { language: 'ruby', code: 'puts 1 + 1' }));
check('python: a pause written as a product', sh('python -c "import time; time.sleep(5 * 60)"'), 'block', 'LongPause');
check('python: a short pause written as a product', sh('python -c "import time; time.sleep(2 * 3)"'), 'pass', 'ShortPause');
check('door ide: a pause written as a product', door(IDE, { code: 'import time\ntime.sleep(5 * 60)' }), 'block', 'LongPause');
check('shell: arithmetic the reader cannot work out is not a short pause', sh('sleep $((1 << 2 + 3))'), 'block');

// ---- unknown bin: passes, and is written to the list
{
  const dir = newDir();
  check('UnknownBin: a foreground watch tool', sh('npx tsc --watch'), 'note', null, T0, dir);
  const list = join(dir, 'unknown.jsonl');
  if (existsSync(list)) fail('UnknownBin: explain writes nothing', 'unknown.jsonl exists after --explain');
  else passed++;
  const r = plain(sh('npx tsc --watch'), T0, dir);
  if (r.status === 0 && !r.stdout.trim() && !r.stderr.trim()) passed++; else fail('UnknownBin: the plain call prints nothing', 'stdout ' + JSON.stringify(r.stdout.slice(0, 80)));
  const lines = existsSync(list) ? readFileSync(list, 'utf8').split('\n').filter(Boolean) : [];
  let ok = false; try { ok = lines.length === 1 && JSON.parse(lines[0]).tool === 'Bash'; } catch { ok = false; }
  if (ok) passed++; else fail('UnknownBin: one line in unknown.jsonl after the plain call', 'got ' + lines.length + ' lines');
}

// ---- issue 39: the unknown list keeps the first word of a noted call only
{
  const dir = newDir();
  const call = sh('mytool sleep 60 --apikey=hunter2 deploytarget');
  check('UnknownBin: a noted call with a secret-looking argument', call, 'note', 'UnknownBin', T0, dir);
  plain(call, T0, dir);
  const raw = rawList(dir, 'unknown.jsonl'); let rows = []; try { rows = raw.split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { rows = []; }
  expect('unknown list: the row keeps the first word only', rows.length === 1 && rows[0].tool === 'Bash' && rows[0].text === 'mytool', 'rows ' + raw.slice(0, 240));
  expect('unknown list: no later word of the call is in the file', raw !== '' && !/hunter2|deploytarget|apikey/.test(raw), 'rows ' + raw.slice(0, 240));
  const shown = (explain(call, T0, newDir()).items || []).find(i => i.station === 'UnknownBin');
  expect('unknown list: the text given to --explain stays whole', !!shown && String(shown.text).includes('hunter2'), JSON.stringify(shown)); }

// ---- poll belt (each case in its own state folder)
{
  const dir = newDir();
  check('PollWithNothingRunning: a fresh caller', poll('p1'), 'block', 'PollWithNothingRunning', T0, dir);
}
{
  const dir = newDir();
  plain(js('await build()', 'p2', 'a'), T0, dir);
  check('PollWithRunningScript: 10 s after the start', poll('p2'), 'pass', 'PollWithRunningScript', T0 + 10000, dir);
  check('PollWithRunningScript: another caller gets nothing from it', poll('p2-other'), 'block', 'PollWithNothingRunning', T0 + 10000, dir);
}
{
  const dir = newDir();
  plain(js('log(1)', 'p3', 'a'), T0, dir);
  plain(end('p3', 'a'), T0 + 5000, dir);
  // Issue #117: an end is never a delivery. Its Poll passes until a Poll reply is collected at or after the end (and for at most ten minutes).
  check('Poll: 5 s after a script ended, nothing collected it: the Poll passes (issue #117; was block: sync END = END + delivery)', poll('p3'), 'pass', 'PollWithRunningScript', T0 + 10000, dir);
  check('Poll: 6 minutes after a script ended, nothing collected it: the Poll passes (issue #117; was block)', poll('p3'), 'pass', 'PollWithRunningScript', T0 + 5000 + 360000, dir);
  check('Poll: exactly 10 minutes after the end is the last pass of an uncollected end (issue #117)', poll('p3'), 'pass', 'PollWithRunningScript', T0 + 5000 + 600000, dir);
  check('Poll: 1 ms later an uncollected end no longer opens a Poll (issue #117)', poll('p3'), 'block', 'PollWithNothingRunning', T0 + 5000 + 600001, dir);
  plain(collect('p3'), T0 + 11000, dir);
  check('Poll: after the Poll reply that collected the end, the Poll is a wait (issue #117)', poll('p3'), 'block', 'PollWithNothingRunning', T0 + 12000, dir);
  const real = plain(poll('p3'), T0 + 12000, dir);
  if (real.stdout.includes('"deny"') && real.stdout.includes('[station: PollWithNothingRunning]')) passed++; else fail('Poll: the real Poll after the collection is denied and names its station', real.stdout.slice(0, 120));
}
{
  const dir = newDir();
  plain(js('log(1)', 'p4', 'a'), T0, dir);
  plain(end('p4', 'a'), T0 + 1000, dir);
  check('Poll: a start 3 s old, already ended, still pairs with its Poll', poll('p4'), 'pass', 'PollWithRunningScript', T0 + 3000, dir);
  check('Poll: 3 001 ms after that start still passes while no Poll reply collected the end (issue #117; was block)', poll('p4'), 'pass', 'PollWithRunningScript', T0 + 3001, dir);
  plain(collect('p4'), T0 + 3100, dir);
  check('Poll: once a Poll reply collected the end, a Poll more than 3 s after the start is a wait', poll('p4'), 'block', 'PollWithNothingRunning', T0 + 3200, dir);
}
// Issue #117 known answers (synthetic times, start at T0): an end is never a delivery; a Poll reply collected at or after it is.
{
  const dir = newDir();
  plain(js('log(1)', 'i17a', 'a'), T0, dir);
  plain(pollResult('i17a', 'status only: running'), T0 + 3500, dir);
  plain(end('i17a', 'a'), T0 + 5500, dir);
  check('Poll (issue #117 a): an end after a status-only Poll reply is undelivered, the next Poll passes', poll('i17a'), 'pass', 'PollWithRunningScript', T0 + 7300, dir);
  plain(collect('i17a'), T0 + 7400, dir);
  check('Poll (issue #117 a): after the Poll reply that came after the end, a Poll is a wait', poll('i17a'), 'block', 'PollWithNothingRunning', T0 + 9000, dir);
}
{
  const dir = newDir();
  plain(js('log(1)', 'i17b', 'a'), T0, dir);
  plain(end('i17b', 'a'), T0 + 3800, dir);
  plain(pollResult('i17b', settledEvent(7)), T0 + 3900, dir);
  check('Poll (issue #117 b): the Poll reply that carried the settle came right after the end, so a Poll is a wait', poll('i17b'), 'block', 'PollWithNothingRunning', T0 + 10000, dir);
}
{
  const dir = newDir();
  plain(js('log(1)', 'i17c', 'a'), T0, dir);
  plain(end('i17c', 'a'), T0 + 300, dir);
  check('Poll (issue #117 c): a script that ended after 0.3 s and no Poll since: one Poll passes', poll('i17c'), 'pass', 'PollWithRunningScript', T0 + 5000, dir);
  plain(collect('i17c'), T0 + 5100, dir);
  check('Poll (issue #117 c): after its collection the next Poll is a wait', poll('i17c'), 'block', 'PollWithNothingRunning', T0 + 6000, dir);
}
// Issue #4, async REPL: only the Poll result that carries the settle delivers the script.
{
  const dir = newDir();
  plain(js('log(1)', 'p7', 'a'), T0, dir);
  plain(dispatchEnd('p7', 'a', 7), T0 + 200, dir);
  plain(pollResult('p7', '<event nonce="n" kind="repl-status" pending="1">#7 running for 0s</event>'), T0 + 1100, dir);
  check('Poll: a Poll result that only said the async script was running leaves it running', poll('p7'), 'pass', 'PollWithRunningScript', T0 + 20000, dir);
  plain(pollResult('p7', settledEvent(8)), T0 + 21000, dir);
  check('Poll: the settle of another script leaves it running', poll('p7'), 'pass', 'PollWithRunningScript', T0 + 30000, dir);
  plain(pollResult('p7', settledEvent(7)), T0 + 31000, dir);
  check('Poll: after the Poll result that delivered its settle, it is a wait', poll('p7'), 'block', 'PollWithNothingRunning', T0 + 40000, dir);
}
{
  const dir = newDir();
  plain(js('log(1)', 'p8', 'a'), T0, dir);
  plain(dispatchEnd('p8', 'a', 7), T0 + 200, dir);
  check('Poll: an async script that never settled still runs at the age limit, 15 min since issue #34 (was 2 h)', poll('p8'), 'pass', 'PollWithRunningScript', T0 + 900000, dir);
  check('Poll: an async script that never settled is forgotten 1 ms after the age limit, 15 min since issue #34 (was 2 h)', poll('p8'), 'block', 'PollWithNothingRunning', T0 + 900001, dir);
}
{
  const dir = newDir();
  plain(js('log(1)', 'p9', 'a'), T0, dir);
  plain({ ...dispatchEnd('p9', 'a', 7), tool_response: '(dispatched #7) and then the real output' }, T0 + 200, dir);
  check('Poll: a receipt followed by more text is a real result: the script ended, and its Poll passes until a Poll reply collects it (issue #117; was block)', poll('p9'), 'pass', 'PollWithRunningScript', T0 + 20000, dir);
  plain(collect('p9'), T0 + 21000, dir);
  check('Poll: after that collection the Poll is a wait', poll('p9'), 'block', 'PollWithNothingRunning', T0 + 22000, dir);
}
{
  const dir = newDir();
  plain(js('log(1)', 'p5', 'a'), T0 + 3600000, dir);
  plain(end('p5', 'a'), T0 + 3601000, dir);
  check('Poll: an ended script an hour in the future opens nothing', poll('p5'), 'block', 'PollWithNothingRunning', T0, dir);
  plain(js('await build()', 'p6', 'b'), T0 + 3600000, dir);
  check('Poll: a running script counts whatever the clock did', poll('p6'), 'pass', 'PollWithRunningScript', T0, dir);
  check('Poll: side by side pauses count once', js('await Promise.all([sleep(20000), sleep(20000)])'), 'pass', 'ShortPause', T0, dir);
}

// Issue #27: known readiness utilities deserve a note when length is unknown.
check('npx readiness waiter is noted', sh('npx wait-on http://127.0.0.1:3000'), 'note', 'UnknownBin');
check('direct port waiter is noted', sh('wait-port 127.0.0.1:3000'), 'note', 'UnknownBin');
check('npx flags before waiter are supported', sh('npx --yes wait-for-it 127.0.0.1:3000'), 'note', 'UnknownBin');
noNote('installing waiter package is ordinary work', sh('npm install wait-on'));
noNote('mentioning waiter is data', sh('echo wait-on'));
check('background waiter passes', sh('wait-port 127.0.0.1:3000', 'Bash', {run_in_background: true}), 'pass', 'BackgroundJob');

// Issue #25: a file-watching server in the foreground never ends, like tail -f. It gets a note, not a block.
// A help or version call ends at once, and a background run is the right way to start a server.
for (const command of ['nodemon server.js', 'nodemon --exec "npm run dev"', 'npx nodemon app.js', 'npx --yes nodemon app.js', './node_modules/.bin/nodemon server.js']) {
  check('UnknownBin: foreground ' + command, sh(command), 'note', 'UnknownBin');
}
for (const command of ['nodemon --help', 'nodemon -h', 'nodemon --version', 'nodemon -v', 'npx nodemon --version']) {
  noNote('no note: ' + command + ' ends at once', sh(command));
}
check('BackgroundJob: nodemon with the background flag', sh('nodemon server.js', 'Bash', { run_in_background: true }), 'pass', 'BackgroundJob');
check('BackgroundJob: nodemon with a trailing ampersand', sh('nodemon server.js &'), 'pass', 'BackgroundJob');
for (const command of ['jest --watch', 'tsc --watch']) check('UnknownBin: foreground ' + command + ' keeps its note', sh(command), 'note', 'UnknownBin');
check('EndlessFollow: tail -f stays a block', sh('tail -f x'), 'block', 'EndlessFollow');
for (const command of ['npm install nodemon', 'echo nodemon', 'cat nodemon.json', 'which nodemon']) noNote('no note: the word nodemon as data, ' + command, sh(command));

// Issue #99: bunx, bun x, pnpm dlx/exec and yarn dlx/exec run the binary after them, so that binary is the command read.
for (const [n, c] of [
  ['bunx', 'bunx sleep 60'],
  ['bunx --bun', 'bunx --bun sleep 60'],
  ['bunx -p with a value', 'bunx -p typescript sleep 60'],
  ['bun x', 'bun x sleep 60'],
  ['pnpm dlx', 'pnpm dlx sleep 60'],
  ['pnpm dlx --package with a value', 'pnpm dlx --package typescript sleep 60'],
  ['pnpm dlx --package=value', 'pnpm dlx --package=typescript sleep 60'],
  ['pnpm exec', 'pnpm exec sleep 60'],
  ['pnpm exec --filter with a value', 'pnpm exec --filter app sleep 60'],
  ['yarn dlx', 'yarn dlx sleep 60'],
  ['yarn dlx -p with a value', 'yarn dlx -p typescript sleep 60'],
  ['yarn exec', 'yarn exec sleep 60'],
  ['rtk bypass pnpm dlx', 'rtk bypass pnpm dlx sleep 60'],
]) check('LongPause: behind ' + n, sh(c), 'block', 'LongPause');
check('ShortPause: a short sleep behind bunx stays allowed', sh('bunx sleep 5'), 'pass', 'ShortPause');
check('bunx: a watch tool is noted like npx', sh('bunx tsc --watch'), 'note');
check('pnpm dlx: a watch tool is noted', sh('pnpm dlx tsc --watch'), 'note');
check('pnpm run watch is still a noted watch tool', sh('pnpm run watch'), 'note');
noNote('pnpm install is ordinary work', sh('pnpm install'));
noNote('pnpm run build is ordinary work', sh('pnpm run build'));
noNote('pnpm dlx of a scaffolding tool is ordinary work', sh('pnpm dlx create-vite app'));
noNote('bunx of a formatter is ordinary work', sh('bunx prettier --write .'));

// npm exec (alias npm x) and pnpx (alias of pnpm dlx). -c/--call is a shell string and is not read.
for (const [n, c] of [
  ['npm exec', 'npm exec sleep 60'],
  ['npm exec --package=value', 'npm exec --package=x sleep 60'],
  ['npm exec --package with a value', 'npm exec --package typescript sleep 60'],
  ['npm exec -w with a value', 'npm exec -w app sleep 60'],
  ['npm exec after a double dash', 'npm exec -- sleep 60'],
  ['npm x', 'npm x sleep 60'],
  ['pnpx', 'pnpx sleep 60'],
  ['pnpx --package with a value', 'pnpx --package typescript sleep 60'],
]) check('LongPause: behind ' + n, sh(c), 'block', 'LongPause');
check('npm run watch is still a noted watch tool', sh('npm run watch'), 'note');
noNote('npm install is ordinary work', sh('npm install'));
noNote('npm run build is ordinary work', sh('npm run build'));
noNote('npm test is ordinary work', sh('npm test'));

// Issue #28: process waits use milliseconds; omitted/-1 means unbounded.
check('PowerShell unbounded process wait', ps('$p.WaitForExit()'), 'block');
check('PowerShell long process wait', ps('$worker.WaitForExit(60000)'), 'block');
check('PowerShell process wait boundary', ps('$p.WaitForExit(30000)'), 'block');
check('PowerShell nonblocking process check', ps('$p.WaitForExit(0)'), 'pass', 'ShortPause');
check('PowerShell short process wait', ps('$p.WaitForExit(2000)'), 'pass', 'ShortPause');
noNote('PowerShell process wait mentioned as data', ps("Write-Output '$p.WaitForExit()'"));

// Issue #9 / D12: definitely bare, nonblocking pauses run side by side.
check('forty bare 1-second pauses overlap', js('sleep(1000);'.repeat(40)), 'pass', 'ShortPause');
check('bare pause overlaps awaited work', js('sleep(20000); await sleep(20000);'), 'pass', 'ShortPause');
check('awaited pauses still add up', js('await sleep(1000);'.repeat(40)), 'block');
check('bare longest pause still blocks', js('sleep(45000); sleep(1000);'), 'block');
check('blocking Atomics pauses still add up', js('Atomics.wait(a, 0, 0, 1000);'.repeat(30)), 'block');
check('awaited member pauses still add up', js('await page.waitForTimeout(20000);'.repeat(3)), 'block');

// Issue #23: an awaited interval is an unbounded foreground poll even below 5 s.
check('awaited 1-second interval poll', js('await new Promise(r => { const t = setInterval(() => { if (ok()) { clearInterval(t); r(); } }, 1000); });'), 'block');
check('awaited sub-second readiness poll', js('await new Promise(resolve => setInterval(() => { if (ready()) resolve(); }, 250));'), 'block');
check('interval directly resolving promise is bounded', js('await new Promise(resolve => setInterval(resolve, 1000));'), 'pass', 'LongInterval');
check('interval unconditionally resolving promise is bounded', js('await new Promise(resolve => setInterval(() => { resolve(); }, 1000));'), 'pass', 'LongInterval');
check('standalone short interval keeps existing policy', js('setInterval(() => log(1), 1000);'), 'pass', 'LongInterval');
check('interval beside real work in a race is a limit', js('await Promise.race([new Promise(r => setInterval(r, 1000)), work()]);'), 'pass', 'TimerAsLimit');

// Issue #38: one log per caller per UTC day, named <key>.<YYYY-MM-DD>.log. A Poll reads the day before, then today, as one stream.
// T0 is 2027-01-15T08:00:00Z. A day that is not read is proved by content, not by timing: the old log holds an open start that would be seen if it were read.
{
  const DAY = 86400000;
  const stamp = (day, time) => Date.parse(day + 'T' + time + 'Z');
  const early = sid => ({ hook_event_name: 'PostToolUse', tool_name: 'Poll', session_id: sid, tool_use_id: 'c' + (++seq), tool_input: {}, tool_response: { result: 'ok' } });
  const rows = (dir, file) => readFileSync(join(dir, file), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)[0]);
  // Writes one log far in the past to learn the caller key from its name. Gives the key, or undefined when the name is not <key>.<day>.log.
  const keyOf = (dir, sid) => { plain(js('log(1)', sid, 'seed'), T0 - 10 * DAY, dir); return new RegExp('^(' + sid + '-[0-9a-f]+)\\.\\d{4}-\\d{2}-\\d{2}\\.log$').exec(listDir(dir)[0] ?? '')?.[1]; };

  {
    const dir = newDir();
    plain(js('await build()', 'd1', 'a'), stamp('2027-01-15', '23:59:00'), dir);
    plain(end('d1', 'a'), stamp('2027-01-16', '00:00:10'), dir);
    const files = listDir(dir).sort();
    const names = files.map(f => /^(d1-[0-9a-f]+)\.(\d{4}-\d{2}-\d{2})\.log$/.exec(f));
    const named = names.length === 2 && names.every(Boolean) && names[0][1] === names[1][1] && names[0][2] === '2027-01-15' && names[1][2] === '2027-01-16';
    expect('log: one file per caller per UTC day, named <key>.<YYYY-MM-DD>.log', named, files.join());
    expect('log: the start is in the day it happened, the end in the next day', named && rows(dir, files[0]).join() === 'START' && rows(dir, files[1]).join() === 'END', files.join());
  }
  {
    const dir = newDir();
    plain(js('await build()', 'd2', 'a'), stamp('2027-01-15', '23:59:00'), dir);
    check('Poll across midnight: a script started at 23:59:00 is still running at 00:00:30', poll('d2'), 'pass', 'PollWithRunningScript', stamp('2027-01-16', '00:00:30'), dir);
  }
  {
    const dir = newDir();
    plain(js('await build()', 'd3', 'a'), stamp('2027-01-15', '23:50:00'), dir);
    plain(early('d3'), stamp('2027-01-15', '23:52:00'), dir);
    plain(end('d3', 'a'), stamp('2027-01-15', '23:58:00'), dir);
    check('Poll across midnight: a result that settled 5 min before the Poll is still undelivered', poll('d3'), 'pass', 'PollWithRunningScript', stamp('2027-01-16', '00:03:00'), dir);
    plain(early('d3'), stamp('2027-01-16', '00:04:00'), dir);
    check('Poll across midnight: after the result was collected the Poll is a wait', poll('d3'), 'block', 'PollWithNothingRunning', stamp('2027-01-16', '00:05:00'), dir);
  }
  {
    const dir = newDir();
    plain(js('await build()', 'd4', 'a'), stamp('2027-01-14', '00:00:00'), dir);
    check('Poll two days after a start: the start is not read', poll('d4'), 'block', 'PollWithNothingRunning', stamp('2027-01-16', '00:00:30'), dir);
  }
  {
    const dir = newDir();
    const key = keyOf(dir, 'd5');
    if (!key) fail('log: the undated <key>.log of the old layout is not read', 'state file is not <key>.<day>.log: ' + listDir(dir).join());
    else {
      const undated = join(dir, key + '.log'), planted = '\n' + JSON.stringify(['START', 'old', T0 - 1000]);
      writeFileSync(undated, planted);
      check('log: the undated <key>.log of the old layout is not read', poll('d5'), 'block', 'PollWithNothingRunning', T0, dir);
      plain(js('await build()', 'd5', 'a'), T0, dir);
      expect('log: the undated <key>.log of the old layout is not touched', readFileSync(undated, 'utf8') === planted, readFileSync(undated, 'utf8').slice(0, 80));
    }
  }
  {
    const dir = newDir();
    const key = keyOf(dir, 'd6');
    if (!key) fail('log: a big log from two days ago is not read', 'state file is not <key>.<day>.log: ' + listDir(dir).join());
    else {
      const old = [];
      for (let i = 0; i < 20000; i++) old.push(JSON.stringify(['START', 'old' + i, T0 - 2 * DAY + i]), JSON.stringify(['END', 'old' + i, T0 - 2 * DAY + i + 1]));
      old.push(JSON.stringify(['START', 'live', T0 - 1000]));
      writeFileSync(join(dir, key + '.2027-01-13.log'), '\n' + old.join('\n'));
      check('log: a big log from two days ago is not read, even with an open start in it', poll('d6'), 'block', 'PollWithNothingRunning', T0, dir);
      plain(js('await build()', 'd6', 'fresh'), T0, dir);
      check('log: a fresh start today is seen next to a big old log', poll('d6'), 'pass', 'PollWithRunningScript', T0 + 1000, dir);
    }
  }
  // Issue #118: the pause sum (#83) reads the day before and today as one stream, and from each log only its last pauseTailBytes.
  // The 2 MB log of the day before is planted by this test in its own temp dir; the hook only reads it. A pause that is not read is
  // proved by content: it is the 20 s that would chain with the 25 s call if it were read.
  {
    const nap = (sid, command) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: sid, tool_input: { command } });
    const pauseRow = (at, ms) => JSON.stringify(['PAUSE', at, ms]);
    const tailBytes = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'src', 'config.json'), 'utf8')).pauseTailBytes;
    const filler = [];
    for (let bytes = 0, i = 0; bytes < 2 * 1024 * 1024; i++) { const row = JSON.stringify(['START', 'f' + i, T0 - DAY + i]); filler.push(row); bytes += row.length + 1; }
    const midnight = stamp('2027-01-16', '00:00:00');
    {
      const dir = newDir();
      plain(nap('m1', 'sleep 20'), stamp('2027-01-15', '23:59:40'), dir);
      check('pause sum: 20 s filed at 23:59:40 and 25 s at 00:00:00 are one chain', nap('m1', 'sleep 25'), 'block', 'LongPause', midnight, dir);
      const r = plain(nap('m1', 'sleep 25'), midnight, dir);
      expect('pause sum: the reason of that deny counts both calls', r.status === 0 && String(r.stdout).includes('pauses add up to 45 s across 2 calls'), String(r.stdout).slice(0, 160));
    }
    for (const [name, sid, rows, bin, station] of [
      ['a pause outside the last pauseTailBytes of the day before is not read', 'm2', [pauseRow(stamp('2027-01-15', '23:59:40'), 20000), ...filler], 'pass', 'ShortPause'],
      ['a pause inside the last pauseTailBytes of a 2 MB day before is read', 'm3', [...filler, pauseRow(stamp('2027-01-15', '23:59:40'), 20000)], 'block', 'LongPause'],
    ]) {
      const dir = newDir();
      const key = keyOf(dir, sid);
      if (!key) { fail('pause sum: ' + name, 'state file is not <key>.<day>.log: ' + listDir(dir).join()); continue; }
      const log = '\n' + rows.join('\n');
      writeFileSync(join(dir, key + '.2027-01-15.log'), log);
      expect('pause sum: the planted day log of ' + sid + ' is far over the tail that is read', log.length > 8 * tailBytes, log.length + ' bytes, tail ' + tailBytes);
      check('pause sum: ' + name, nap(sid, 'sleep 25'), bin, station, midnight, dir);
    }
  }
}

// Issue #10: a heartbeat around real awaited work is not a poll. It passes only
// when it is not part of an awaited promise, its callback only reports (calls
// from config.heartbeatCalls, no assignment to an outer name), and the script
// itself awaits a call that is not a pause or a timer while it runs.
check('heartbeat around an awaited build', js('const hb = setInterval(() => log("still running"), 10000);\nawait $("npm run build", 600000);\nclearInterval(hb)'), 'pass', 'LongInterval');
check('heartbeat around an awaited fetch', js("const t = setInterval(() => console.log('.'), 15000); const r = await fetch(url); clearInterval(t)"), 'pass', 'LongInterval');
check('heartbeat of unreadable period around real work', js("const hb = setInterval(() => log('.'), period);\nawait build();\nclearInterval(hb)"), 'pass', 'LongInterval');
check('heartbeat with a named callback that settles nothing', js("function tick() { log('.'); }\nconst hb = setInterval(tick, 10000);\nawait build();\nclearInterval(hb)"), 'pass', 'LongInterval');
check('heartbeat around work in try and finally', js('const hb = setInterval(() => log("still running"), 10000);\ntry { await $("npm run build", 600000); } finally { clearInterval(hb); }'), 'pass', 'LongInterval');
check('heartbeat started inside a helper that awaits the work', js("async function withHeartbeat(work) { const hb = setInterval(() => log('.'), 10000); try { return await work(); } finally { clearInterval(hb); } }\nawait withHeartbeat(() => build());"), 'pass', 'LongInterval');
// Everything else about an interval keeps its old answer.
check('heartbeat alone has no work to wait for', js('setInterval(() => log(1), 10000)'), 'block', 'LongInterval');
check('heartbeat beside a long sleep', js('const hb = setInterval(tick, 10000); await sleep(60000)'), 'block', 'LongInterval');
check('a sleep is not real work for a heartbeat', js('const hb = setInterval(() => log(1), 10000); await sleep(2000); clearInterval(hb)'), 'block', 'LongInterval');
check('a delay helper is not real work for a heartbeat', js('const delay = ms => new Promise(r => setTimeout(r, ms)); const hb = setInterval(() => log(1), 10000); await delay(2000); clearInterval(hb)'), 'block', 'LongInterval');
check('work awaited before the interval does not count', js("await build();\nconst hb = setInterval(() => log('.'), 10000);"), 'block', 'LongInterval');
check('an await inside the callback is not the script awaiting', js('const hb = setInterval(async () => { await fetch(url); }, 10000);'), 'block', 'LongInterval');
check('an await in a helper that never runs does not count', js("async function other() { await fetch(url); }\nconst hb = setInterval(() => log('.'), 10000);"), 'block', 'LongInterval');
check('an unreadable callback is not a heartbeat', js('const hb = setInterval(tick, 10000); await build(); clearInterval(hb)'), 'block', 'LongInterval');
check('long interval poll in an awaited promise', js('await new Promise(r => { const t = setInterval(() => { if (ok()) { clearInterval(t); r(); } }, 10000); });'), 'block', 'LongInterval');
check('long interval resolving its own awaited promise', js('await new Promise(r => setInterval(r, 10000));'), 'block', 'LongInterval');
check('heartbeat beside an awaited one-second poll', js("const hb = setInterval(() => log('.'), 10000);\nawait new Promise(r => { const t = setInterval(() => { if (ok()) { clearInterval(t); r(); } }, 1000); });"), 'block', 'LongInterval');
check('captured resolver settled by the interval', js("let done; const p = new Promise(r => done = r);\nconst t = setInterval(() => { if (ok()) done(); }, 10000);\nawait p;"), 'block', 'LongInterval');
check('captured resolver settled by the interval beside real work', js("let done; const p = new Promise(r => done = r);\nconst t = setInterval(() => { if (ok()) done(); }, 10000);\nawait build();\nawait p;"), 'block', 'LongInterval');
check('named callback that settles a captured resolver', js("let done; const p = new Promise(r => done = r);\nfunction tick() { if (ok()) done(); }\nconst t = setInterval(tick, 10000);\nawait build();\nawait p;"), 'block', 'LongInterval');
check('callback that settles a Promise.withResolvers promise', js("const d = Promise.withResolvers();\nconst t = setInterval(() => { if (ok()) d.resolve(); }, 10000);\nawait build();\nawait d.promise;"), 'block', 'LongInterval');
check('destructured withResolvers settled by the interval', js("const { promise, resolve } = Promise.withResolvers();\nconst t = setInterval(() => { if (ok()) resolve(); }, 10000);\nawait build();\nawait promise;"), 'block', 'LongInterval');
// Awaiting anything that is not a call after the interval starts may be awaiting what it settles.
check('resolver stored under a second alias, then awaited', js("let fin; const p = new Promise(r => { fin = r }); const f = fin; setInterval(() => { if (ready()) f() }, 10000); await build(); await p;"), 'block', 'LongInterval');
check('promise settled through an emitter, then awaited', js("const p = new Promise(r => emitter.once('x', r)); setInterval(() => emitter.emit('x'), 10000); await build(); await p;"), 'block', 'LongInterval');
check('a member awaited after the interval', js("const hb = setInterval(() => log('.'), 10000);\nawait build();\nawait obj.done;"), 'block', 'LongInterval');
check('a name awaited before the interval does not stop a heartbeat', js("const p = start();\nawait p;\nconst hb = setInterval(() => log('.'), 10000);\nawait build();\nclearInterval(hb)"), 'pass', 'LongInterval');
// A heartbeat callback may only call listed functions and assign its own names.
check('resolver alias awaited through Promise.all', js("let fin; const p = new Promise(r => { fin = r }); const f = fin; setInterval(() => { if (ready()) f() }, 10000); await Promise.all([p, build()]);"), 'block', 'LongInterval');
check('callback that emits beside real work', js("setInterval(() => emitter.emit('x'), 10000); await build();"), 'block', 'LongInterval');
check('callback that assigns an outer name beside real work', js("setInterval(() => { done = true }, 10000); await build();"), 'block', 'LongInterval');
check('callback that increments an outer name beside real work', js("let n = 0; setInterval(() => { n++; log(n) }, 10000); await build();"), 'block', 'LongInterval');
check('callback with a nested call that is not listed', js("setInterval(() => log(f()), 10000); await build();"), 'block', 'LongInterval');
check('timed message around an awaited build', js('const t0 = Date.now();\nconst hb = setInterval(() => console.log(' + B + D + 'Math.round((Date.now() - t0) / 1000)}s' + B + '), 10000);\nawait $("npm run build", 600000);\nclearInterval(hb)'), 'pass', 'LongInterval');
check('stdout dot around an awaited fetch', js("const t = setInterval(() => process.stdout.write('.'), 15000);\nawait fetch(url);\nclearInterval(t)"), 'pass', 'LongInterval');
check('callback that only changes its own locals', js("const hb = setInterval(() => { let s = 1; s += 1; log(s); }, 10000);\nawait build();\nclearInterval(hb)"), 'pass', 'LongInterval');
check('a script run as its own process keeps the plain interval policy', { hook_event_name: 'PreToolUse', tool_name: 'mcp__context-mode__ctx_execute', session_id: 's' + (++seq), tool_input: { language: 'javascript', code: 'const hb = setInterval(() => log(1), 10000);\nawait build();\nclearInterval(hb)' } }, 'block', 'LongInterval');

// Issue #3: invalid literal suffixes fail immediately, but loops still spin.
check('invalid decimal sleep suffix', sh('sleep 60xyz'), 'pass');
check('invalid argument fails the entire multi-argument sleep', sh('sleep 5xyz 60'), 'pass');
check('invalid sleep in an unbounded loop still blocks', sh('until [ -f ready ]; do sleep 5xyz; done'), 'block');
check('hex sleep remains guarded', sh('sleep 0xffff'), 'block');
check('PowerShell multiplier remains guarded', ps('Start-Sleep 1kb'), 'block');
check('PowerShell type suffix remains guarded', ps('Start-Sleep 60L'), 'block');

// Issue #96: waits that the first reading missed. A readiness waiter with a limit of its own
// (wait-for-it -t N) is a pause of that length, and -t 0 never gives up. A local script file named
// like a known waiter is that waiter. git with a low-speed time limit may wait that long, so it is
// noted. Start-Process -Wait waits for the program it starts, so that program is read as a command.
check('wait-for-it script with -t 60 blocks', sh('./wait-for-it.sh localhost:9999 -t 60'), 'block', 'LongPause');
check('wait-for-it by name with -t 60 blocks', sh('wait-for-it localhost:9999 -t 60'), 'block', 'LongPause');
check('bash runs wait-for-it.sh with -t 60', sh('bash wait-for-it.sh localhost:9999 -t 60'), 'block', 'LongPause');
check('sh runs wait-for-it.sh in a folder, with a command after --', sh('sh ./scripts/wait-for-it.sh db:5432 -t 60 -- npm start'), 'block', 'LongPause');
check('wait-for-it --timeout=60 blocks', sh('./wait-for-it.sh localhost:9999 --timeout=60'), 'block', 'LongPause');
check('npx wait-for-it with -t 60 blocks', sh('npx wait-for-it localhost:9999 -t 60'), 'block', 'LongPause');
check('wait-for-it -t 0 never gives up', sh('./wait-for-it.sh localhost:9999 -t 0'), 'block', 'PauseOfUnknownLength');
check('wait-for-it with a short limit is a short pause', sh('./wait-for-it.sh localhost:9999 -t 10'), 'pass', 'ShortPause');
check('a timeout around wait-for-it shortens the wait', sh('timeout 10 ./wait-for-it.sh localhost:9999 -t 60'), 'pass', 'ShortPause');
check('wait-for-it script with no limit is noted', sh('./wait-for-it.sh localhost:9999'), 'note', 'UnknownBin');
check('wait-for-it run by bash with no limit is noted', sh('bash wait-for-it.sh localhost:9999'), 'note', 'UnknownBin');
check('wait-for-it by name with no limit is noted', sh('wait-for-it localhost:9999'), 'note', 'UnknownBin');
check('wait-for-it in the background passes', sh('./wait-for-it.sh localhost:9999 -t 60', 'Bash', {run_in_background: true}), 'pass', 'BackgroundJob');
check('bash running another script is not read as a waiter', sh('bash deploy.sh wait-for-it.sh -t 60'), 'pass');
check('git with a low-speed time limit is noted', sh('git -c http.lowSpeedTime=30 fetch origin'), 'note', 'UnknownBin');
check('git with a low-speed limit and time is noted', sh('git -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60 push origin main'), 'note', 'UnknownBin');
check('git with the option in quotes is noted', sh('git -c "http.lowSpeedTime=30" ls-remote origin'), 'note', 'UnknownBin');
check('git with the option in the background passes', sh('git -c http.lowSpeedTime=30 fetch origin', 'Bash', {run_in_background: true}), 'pass', 'BackgroundJob');
noNote('plain git fetch is ordinary work', sh('git fetch origin'));
noNote('plain git push is ordinary work', sh('git push origin main'));
noNote('plain git ls-remote is ordinary work', sh('git ls-remote origin'));
noNote('a commit message that names the option is data', sh('git commit -m "document http.lowSpeedTime"'));
noNote('git config that names the option is data', sh('git config http.lowSpeedTime 30'));
check('Start-Process ping -Wait is a ping of 60 s', ps('Start-Process ping -ArgumentList "-n 60 127.0.0.1" -Wait'), 'block', 'LongPause');
check('Start-Process timeout -Wait is a timeout of 60 s', ps('Start-Process timeout -ArgumentList "/t 60" -Wait'), 'block', 'LongPause');
check('Start-Process with -FilePath and a path', ps('Start-Process -FilePath "C:\\Windows\\System32\\ping.exe" -ArgumentList "-n 60 127.0.0.1" -Wait'), 'block', 'LongPause');
check('Start-Process with the arguments as the second word', ps('Start-Process ping "-n 60 127.0.0.1" -Wait'), 'block', 'LongPause');
check('Start-Process with an argument array', ps("Start-Process ping -ArgumentList '-n','60','127.0.0.1' -Wait"), 'block', 'LongPause');
check('Start-Process with -Wait:$true', ps('Start-Process ping -ArgumentList "-n 60 127.0.0.1" -Wait:$true'), 'block', 'LongPause');
check('Start-Process with an option that takes a value', ps('Start-Process ping -WindowStyle Hidden -ArgumentList "-n 60 127.0.0.1" -Wait'), 'block', 'LongPause');
check('Start-Process cmd /c timeout -Wait', ps('Start-Process cmd -ArgumentList "/c timeout /t 60" -Wait'), 'block', 'LongPause');
check('Start-Process powershell with a sleep -Wait', ps('Start-Process powershell -ArgumentList "-Command Start-Sleep 60" -Wait'), 'block', 'LongPause');
check('Start-Process -Wait of a short ping is a short pause', ps('Start-Process ping -ArgumentList "-n 3 127.0.0.1" -Wait'), 'pass', 'ShortPause');
check('Start-Process msiexec -Wait is work, not a wait', ps('Start-Process msiexec -ArgumentList "/i x.msi" -Wait'), 'pass');
check('Start-Process ping without -Wait does not wait', ps('Start-Process ping -ArgumentList "-n 60 127.0.0.1"'), 'pass');
check('Start-Process ping with -Wait:$false does not wait', ps('Start-Process ping -ArgumentList "-n 60 127.0.0.1" -Wait:$false'), 'pass');

// Issue #79 (and the shell cases in the comments on #78): a command word that comes from a substitution or a variable hides the command.
// A word that is only a substitution or a variable gives a pause of unknown length, unless a variable holds a literal on the same command line.
check('LongPause: the command word is a substitution that echoes a literal', sh('$(echo sleep) 60'), 'block', 'LongPause');
check('LongPause: the command word is a backtick substitution that echoes a literal', sh(B + 'echo sleep' + B + ' 60'), 'block', 'LongPause');
check('LongPause: the command word is a quoted substitution that echoes a literal', sh('"$(echo sleep)" 60'), 'block', 'LongPause');
check('ShortPause: a variable that no line sets is ordinary work', sh('$tool 60; sleep 2'), 'pass', 'ShortPause');
check('LongPause: a variable set from a substitution that echoes a literal', sh('c=$(echo sleep); $c 60'), 'block', 'LongPause');
check('LongPause: a substitution that echoes a literal, behind a wrapper', sh('sudo $(echo sleep) 60'), 'block', 'LongPause');
check('LongPause: a substitution that echoes a literal, inside bash -c', sh("bash -c '$(echo sleep) 60'"), 'block', 'LongPause');
check('LongPause: a substitution that echoes a literal, inside eval', sh('eval $(echo sleep) 60'), 'block', 'LongPause');
check('LongPause: a substitution that echoes a literal with its length', sh('$(echo sleep 60)'), 'block', 'LongPause');
check('LongPause: a substitution that runs two echo commands', sh('$(echo sleep; echo 60)'), 'block', 'LongPause');
check('ShortPause: a substitution that echoes a variable is ordinary work', sh('$(echo $x) 60; sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a substitution that runs echo and another command is ordinary work', sh('$(echo sleep; date) 60; sleep 2'), 'pass', 'ShortPause');
for (const c of ['$(which python) -c "print(1)"', '"$@"', '$DOCKER logs app', '$(npm bin)/eslint .']) {
  check('pass: a command word the reader cannot read is ordinary work, ' + c, sh(c), 'pass');
  check('ShortPause: the same beside a short sleep, ' + c, sh(c + '; sleep 2'), 'pass', 'ShortPause');
}
check('LongPause: the command word is a variable set to a literal', sh('c=sleep; $c 60'), 'block', 'LongPause');
check('LongPause: the variable is quoted', sh('c=sleep; "$c" 60'), 'block', 'LongPause');
check('LongPause: the variable is in braces', sh('c=sleep; ' + D + 'c} 60'), 'block', 'LongPause');
check('LongPause: the variable holds the command and its length', sh("c='sleep 60'; $c"), 'block', 'LongPause');
check('LongPause: the variable is behind a wrapper', sh('c=sleep; env FOO=1 $c 60'), 'block', 'LongPause');
check('LongPause: a variable set to a literal is read as the literal, whatever its name', sh('NODE=sleep; "$NODE" 60'), 'block', 'LongPause');
check('ShortPause: a variable set to a literal short sleep', sh('c=sleep; $c 2'), 'pass', 'ShortPause');
check('ShortPause: a deadline caps a sleep read from a substitution', sh('timeout 10 $(echo sleep) 60'), 'pass', 'ShortPause');
check('ShortPause: a substitution as an argument is ordinary', sh('echo $(date); sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a substitution as the directory is ordinary', sh('cd $(git rev-parse --show-toplevel) && sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a substitution that sets a variable is ordinary', sh('x=$(git status); sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a substitution that starts a path is a path', sh('$(git rev-parse --show-toplevel)/build.sh; sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a variable that starts a path is a path', sh('$HOME/bin/build.sh; sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a variable that no line sets and that names a tool is ordinary work', sh('"$NODE" build.js; sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a variable set from a substitution that runs another command is ordinary work', sh('NODE=$(which node); "$NODE" build.js; sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a variable with an argument is ordinary work', sh('$EDITOR notes.txt; sleep 2'), 'pass', 'ShortPause');
check('ShortPause: a variable with a default is ordinary work', sh('"' + D + 'PAGER:-less}" log.txt; sleep 2'), 'pass', 'ShortPause');
check('LongPause: PowerShell call operator with a variable set to a literal', ps("$c = 'Start-Sleep'; & $c 60"), 'block', 'LongPause');
check('ShortPause: a PowerShell call of a variable that no line sets is ordinary work', ps('& $tool 60; Start-Sleep 1'), 'pass', 'ShortPause');
check('ShortPause: a PowerShell variable with no call operator is no command', ps('$x = 5; $x | Write-Host; Start-Sleep 2'), 'pass', 'ShortPause');
check('LongPause: text piped into bash is read as shell code', sh("echo 'sleep 60' | bash"), 'block', 'LongPause');
check('LongPause: printf piped into a shell', sh("printf 'sleep 60\\n' | sh"), 'block', 'LongPause');
check('LongPause: text piped into a shell that reads its script from the pipe', sh("echo 'sleep 60' | bash -s"), 'block', 'LongPause');
check('ShortPause: a short sleep piped into a shell', sh("echo 'sleep 2' | bash"), 'pass', 'ShortPause');
check('unknown: a filter piped into a shell is still only noted', sh('grep sleep notes.txt | bash'), 'note', 'UnknownBin');
check('LongPause: source of a process substitution', sh('source <(echo sleep 60)'), 'block', 'LongPause');
check('LongPause: a shell that runs two echo commands from a process substitution', sh("bash <(echo 'sleep 60'; echo done)"), 'block', 'LongPause');
check('LongPause: dot of a process substitution with quoted text', sh(". <(echo 'sleep 60')"), 'block', 'LongPause');
check('LongPause: a shell that runs a process substitution', sh('bash <(echo sleep 60)'), 'block', 'LongPause');
check('LongPause: a shell that reads a process substitution as its input', sh('bash < <(echo sleep 60)'), 'block', 'LongPause');
check('MentionOnly: a process substitution given to a command that is no shell', sh('diff <(echo sleep 60) b.txt'), 'pass', 'MentionOnly');
check('LongPause: a sleep inside a process substitution', sh('cat <(sleep 60)'), 'block', 'LongPause');
check('ShortPause: a variable inside an arithmetic command is no command', sh('if (( $i > 1 )); then sleep 2; fi'), 'pass', 'ShortPause');
check('ShortPause: a variable and an operator inside an arithmetic command', sh('(( $n == 5 )) && sleep 2'), 'pass', 'ShortPause');
check('LongPause: a sleep in a subshell inside a subshell with no space between the brackets', sh('((sleep 60); echo done)'), 'block', 'LongPause');
answer('speed: 100,000 variables that each name a wrapper', sh('c=env; ' + '$c '.repeat(100000) + 'sleep 60'), null, LIMIT);

// Issue #21: PowerShell pipes may prefix JSON with a byte order mark.
for (const [command, want] of [['sleep 60', 'deny'], ['sleep 45', 'deny'], ['sleep 0.001', 'allow'], ['echo sleep', 'allow']]) {
  const r = spawnSync(process.execPath, [HOOK], { input: '\ufeff' + JSON.stringify(sh(command)), encoding: 'utf8', timeout: 5000, env: { ...process.env, WAIT_GUARD_STATE_DIR: shared } });
  const decision = r.stdout ? JSON.parse(r.stdout).hookSpecificOutput?.permissionDecision : 'allow';
  if (r.status === 0 && decision === want) passed++; else fail('BOM event: ' + command, decision + ', want ' + want);
}

// Issue #22: source over the size limit cannot be read, so the hook refuses it instead of letting it through.
// A call of exactly the limit, or one under it, is read as before. A background run is never read and stays allowed.
const SOURCE_LIMIT = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'src', 'config.json'), 'utf8')).maxSourceChars;
const sleepAtStart = size => 'sleep 60\n' + 'x'.repeat(size - 9);   // exactly size characters
const sleepAtEnd = size => 'x'.repeat(size - 9) + '\nsleep 60';     // exactly size characters
const replSleepAtStart = size => 'await sleep(60000);\n//' + 'x'.repeat(size - 22);
const codexPlain = event => spawnSync(process.execPath, [HOOK, '--codex'], { input: JSON.stringify(event), encoding: 'utf8', timeout: 15000, env: { ...process.env, WAIT_GUARD_STATE_DIR: shared, WAIT_GUARD_NOW: String(T0) } });
// A call that is read: the bin is the wanted one and the OversizedSource station took no part.
function scanned(name, event, bin) {
  const r = explain(event);
  if (r.bin !== bin || (r.items || []).some(i => i.station === 'OversizedSource')) return fail(name, 'bin ' + r.bin + ', want ' + bin + ' read normally; got ' + (r.items || []).map(i => i.station + ':' + i.bin).join(','));
  if (r.code !== 0 || r.err) return fail(name, 'exit ' + r.code + ' stderr ' + JSON.stringify(r.err));
  passed++;
}
check('OversizedSource: a command one character over the limit that starts with sleep 60', sh(sleepAtStart(SOURCE_LIMIT + 1)), 'block', 'OversizedSource');
check('OversizedSource: a harmless command over the limit', sh('echo ' + 'x'.repeat(SOURCE_LIMIT)), 'block', 'OversizedSource');
check('OversizedSource: a PowerShell command over the limit', ps(sleepAtStart(SOURCE_LIMIT + 1)), 'block', 'OversizedSource');
check('OversizedSource: a command of the Serena shell tool over the limit', sh(sleepAtStart(SOURCE_LIMIT + 1), 'mcp__serena__execute_shell_command'), 'block', 'OversizedSource');
check('OversizedSource: REPL code over the limit', js('log(1);\n//' + 'x'.repeat(SOURCE_LIMIT)), 'block', 'OversizedSource');
check('OversizedSource: REPL code that starts with a long sleep, over the limit', js(replSleepAtStart(SOURCE_LIMIT + 1)), 'block', 'OversizedSource');
check('OversizedSource: ctx_execute code over the limit', door(CTX, { language: 'shell', code: sleepAtStart(SOURCE_LIMIT + 1) }), 'block', 'OversizedSource');
check('OversizedSource: ctx_batch commands over the limit together', door(CTXB, { commands: [sleepAtStart(SOURCE_LIMIT / 2 + 1), sleepAtStart(SOURCE_LIMIT / 2 + 1)] }), 'block', 'OversizedSource');
scanned('at the limit: a sleep 60 after a long word is still read', sh(sleepAtEnd(SOURCE_LIMIT)), 'block');
scanned('one under the limit: a sleep 60 after a long word is still read', sh(sleepAtEnd(SOURCE_LIMIT - 1)), 'block');
scanned('at the limit: a harmless command is read and passes', sh('echo ' + 'x'.repeat(SOURCE_LIMIT - 5)), 'pass');
scanned('one under the limit: a harmless command is read and passes', sh('echo ' + 'x'.repeat(SOURCE_LIMIT - 6)), 'pass');
scanned('at the limit: REPL code with a long sleep is still read', js(replSleepAtStart(SOURCE_LIMIT)), 'block');
scanned('at the limit: harmless REPL code is read and passes', js('log(1);\n//' + 'x'.repeat(SOURCE_LIMIT - 10)), 'pass');
answer('the real answer for a command over the limit that starts with sleep 60 is deny, within 2 s', sh(sleepAtStart(SOURCE_LIMIT + 1)), 'deny', LIMIT);
answer('the real answer for a harmless command over the limit is deny, within 2 s', sh('echo ' + 'x'.repeat(SOURCE_LIMIT)), 'deny', LIMIT);
answer('the real answer for REPL code over the limit is deny, within 2 s', js(replSleepAtStart(SOURCE_LIMIT + 1)), 'deny', LIMIT);
answer('a command of exactly the limit is still denied for its sleep, within 2 s', sh(sleepAtEnd(SOURCE_LIMIT)), 'deny', LIMIT);
answer('a background command over the limit is never read and stays allowed', sh(sleepAtStart(SOURCE_LIMIT + 1), 'Bash', { run_in_background: true }), 'allow', LIMIT);
{
  const r = plain(sh(sleepAtStart(SOURCE_LIMIT + 1)));
  let reason = '';
  try { reason = JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason; } catch { /* reported below */ }
  if (r.status === 0 && !r.stderr && reason.includes('[station: OversizedSource]') && /shorten/i.test(reason) && /file/i.test(reason) && reason.length < 1000) passed++;
  else fail('the deny reason names the station, says what to do and stays short', 'status ' + r.status + ', reason length ' + reason.length + ', ' + reason.slice(0, 160));
}
for (const [name, event] of [
  ['a Bash command', sh(sleepAtStart(SOURCE_LIMIT + 1))],
  ['a harmless Bash command', sh('echo ' + 'x'.repeat(SOURCE_LIMIT))],
  ['REPL code from the Codex node tool', door('mcp__node_repl__js', { code: replSleepAtStart(SOURCE_LIMIT + 1) })],
]) {
  const r = codexPlain(event);
  if (r.status === 0 && !r.stderr && /"deny"/.test(r.stdout) && r.stdout.includes('[station: OversizedSource]')) passed++;
  else fail('Codex mode: ' + name + ' over the limit is denied', 'status ' + r.status + ', stderr ' + JSON.stringify(String(r.stderr).slice(0, 80)) + ', stdout ' + r.stdout.slice(0, 160));
}
{
  const r = codexPlain(sh(sleepAtEnd(SOURCE_LIMIT)));
  if (r.status === 0 && !r.stderr && /"deny"/.test(r.stdout) && !r.stdout.includes('OversizedSource')) passed++;
  else fail('Codex mode: a command of exactly the limit is still read', 'status ' + r.status + ', stdout ' + r.stdout.slice(0, 160));
}

// Issue #80: a command that will wait is denied through the existing stations. A command that may wait up to a limit
// (the network or another process decides how long) is noted and never blocked.
const ATOMICS = 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,';
check('node -e Atomics.wait 60 s', sh('node -e "' + ATOMICS + '60000)"'), 'block', 'LongPause');
check('node --eval Atomics.wait 60 s', sh('node --eval "' + ATOMICS + '60000)"'), 'block', 'LongPause');
check('node -p Atomics.wait 60 s', sh('node -p "' + ATOMICS + '60000)"'), 'block', 'LongPause');
check('node --eval setTimeout 60 s takes the -e path', sh('node --eval "setTimeout(() => {}, 60000)"'), 'block', 'LongPause');
check('node -e setTimeout 60 s stays caught', sh('node -e "setTimeout(() => {}, 60000)"'), 'block', 'LongPause');
check('node -e Atomics.wait 2 s is a short pause', sh('node -e "' + ATOMICS + '2000)"'), 'pass', 'ShortPause');
check('node -e Atomics.wait with a length from a name is unknown', sh('node -e "' + ATOMICS + 'ms)"'), 'block', 'PauseOfUnknownLength');

check('nc -l listens forever', sh('nc -l 45999'), 'block', 'EndlessFollow');
check('ncat -l listens forever', sh('ncat -l 45999'), 'block', 'EndlessFollow');
check('netcat with combined flags listens forever', sh('netcat -lvp 45999'), 'block', 'EndlessFollow');
check('ncat --listen listens forever', sh('ncat --listen 45999'), 'block', 'EndlessFollow');
check('busybox nc -l listens forever', sh('busybox nc -l -p 45999'), 'block', 'EndlessFollow');
check('a listener under a deadline of 60 s', sh('timeout 60 nc -l 45999'), 'block', 'EndlessFollow');
check('a listener under a deadline of 10 s is a short pause', sh('timeout 10 nc -l 45999'), 'pass', 'ShortPause');
check('a background listener passes', sh('nc -l 45999', 'Bash', { run_in_background: true }), 'pass', 'BackgroundJob');
uncaught('nc as a client is ordinary work', sh('nc -zv 127.0.0.1 80'));

check('timeout 60 yes never ends by itself', sh('timeout 60 yes > /dev/null'), 'block', 'EndlessFollow');
check('timeout 10 yes is a short pause', sh('timeout 10 yes > /dev/null'), 'pass', 'ShortPause');
check('timeout 60 cat with no file ends at once: the tool gives cat no open stdin', sh('timeout 60 cat'), 'pass');
check('timeout 60 cat of a file ends by itself', sh('timeout 60 cat notes.txt'), 'pass');
check('timeout 60 cat of piped text ends by itself', sh('echo hi | timeout 60 cat'), 'pass');
check('timeout 60 cat of a here-document ends by itself', sh('timeout 60 cat <<EOF\nhi\nEOF'), 'pass');
check('timeout 60 tail -f stays caught', sh('timeout 60 tail -f app.log'), 'block', 'EndlessFollow');
check('timeout 60 sleep infinity stays caught', sh('timeout 60 sleep infinity'), 'block', 'PauseOfUnknownLength');
check('timeout 5 npm test is as before', sh('timeout 5 npm test'), 'pass');
check('yes with no deadline feeds a pipe', sh('yes | head -n 3'), 'pass');

check('busybox sleep 60', sh('busybox sleep 60'), 'block', 'LongPause');
check('busybox sleep 2', sh('busybox sleep 2'), 'pass', 'ShortPause');

check('Task.Delay 60 s then Wait', ps('[System.Threading.Tasks.Task]::Delay(60000).Wait()'), 'block', 'LongPause');
check('Task.Delay by its short namespace then Wait', ps('[Threading.Tasks.Task]::Delay(60000).Wait()'), 'block', 'LongPause');
check('Task.Delay then GetAwaiter().GetResult()', ps('[Threading.Tasks.Task]::Delay(60000).GetAwaiter().GetResult()'), 'block', 'LongPause');
check('Task.Delay 2 s then Wait is a short pause', ps('[System.Threading.Tasks.Task]::Delay(2000).Wait()'), 'pass', 'ShortPause');
check('Thread.Sleep 60 s stays caught', ps('[Threading.Thread]::Sleep(60000)'), 'block', 'LongPause');

check('curl --max-time is noted', sh('curl --max-time 60 http://10.255.255.1'), 'note', 'UnknownBin');
check('curl -m is noted', sh('curl -s -m 60 http://10.255.255.1'), 'note', 'UnknownBin');
uncaught('curl with no limit is ordinary work', sh('curl -s http://localhost:3000/health'));
uncaught('curl retry options are no limit', sh('curl --retry 5 --retry-delay 30 --retry-connrefused http://localhost:3000/'));
check('ping with a reply limit is noted', sh('ping -n 1 -w 60000 10.255.255.1'), 'note', 'UnknownBin');
check('ping -n 4 is as before', sh('ping -n 4 localhost'), 'pass', 'ShortPause');
check('ssh ConnectTimeout is noted', sh('ssh -o ConnectTimeout=60 10.255.255.1'), 'note', 'UnknownBin');
uncaught('ssh with other options is ordinary work', sh('ssh -o StrictHostKeyChecking=no host ls'));
check('flock -w is noted', sh('flock -w 60 /tmp/lk true'), 'note', 'UnknownBin');
uncaught('flock -n does not wait', sh('flock -n /tmp/lk true'));
check('read -t is noted', sh('read -t 60 x'), 'note', 'UnknownBin');
check('wait on a literal pid is noted', sh('wait 1234'), 'note', 'UnknownBin');
check('docker wait is noted', sh('docker wait abc'), 'note', 'UnknownBin');
uncaught('docker ps is ordinary work', sh('docker ps'));
check('Wait-Event is noted', ps('Wait-Event -Timeout 60'), 'note', 'UnknownBin');
noNote('a noted command mentioned as data gets no note', sh('echo "docker wait abc; read -t 5 x; curl -m 60 y"'));
noNote('a commit message that names noted commands gets no note', sh('git commit -m "add curl --max-time and docker wait 1234 to the notes"'));

check('bare Task.Delay returns immediately', ps('[Task]::Delay(60000)'), 'pass');
check('redirected cat finishes', sh('timeout 60 cat < notes.txt'), 'pass');
check('piped yes finishes', sh('timeout 60 yes | head -n 3'), 'pass');

// Issue #84: an awaited promise that nothing can settle holds the script to its time limit.
const hang = 'PauseOfUnknownLength';
check('never settles: executor with no parameters', js('await new Promise(() => {})'), 'block', hang);
check('never settles: function executor with no parameters', js('await new Promise(function () {})'), 'block', hang);
check('never settles: async executor with no parameters', js('await new Promise(async () => { await work(); })'), 'block', hang);
check('never settles: single parameter never used', js('await new Promise(r => {})'), 'block', hang);
check('never settles: resolve and reject never used', js('await new Promise((resolve, reject) => { log(1); })'), 'block', hang);
check('never settles: stored promise awaited later', js('const p = new Promise(() => {}); log(1); await p'), 'block', hang);
check('never settles: resolve kept in a variable and never called', js('let res; const p = new Promise(r => res = r); await p'), 'block', hang);
check('never settles: both resolvers kept and never called', js('let resolve, reject; const p = new Promise((a, b) => { resolve = a; reject = b; }); await p'), 'block', hang);
check('never settles: returned by a helper', js('const never = () => new Promise(() => {}); await never()'), 'block', hang);
check('never settles: inside an awaited Promise.all', js('await Promise.all([work(), new Promise(() => {})])'), 'block', hang);
check('never settles: in a loop', js('while (!done()) { await new Promise(() => {}); }'), 'block');
check('never settles: Promise.race of an empty array', js('await Promise.race([])'), 'block', hang);
check('never settles: Promise.race of an empty array, spaced', js('await Promise.race( [ ] )'), 'block', hang);
{
  const r = plain(js('await new Promise(() => {})'));
  if (r.status === 0 && r.stdout.includes('"deny"') && r.stdout.includes('[station: PauseOfUnknownLength] pause length is unknown')) passed++; else fail('never settles: deny reason names the station', r.stdout.slice(0, 160));
}
check('settles: a timer resolves it', js('await new Promise(r => setTimeout(r, 2000))'), 'pass', 'ShortPause');
check('settles: an event gets resolve', js("const p = new Promise(r => { emitter.once('done', r) }); await p"), 'pass');
check('settles: resolve kept in a variable and called elsewhere', js("let res; const p = new Promise(r => res = r); child.on('exit', () => res()); await p"), 'pass');
check('settles: resolve called at once', js('await new Promise(r => r())'), 'pass');
check('settles: reject called', js("await new Promise((resolve, reject) => { reject(new Error('x')); })"), 'pass');
check('settles: executor that throws rejects at once', js("await new Promise(() => { throw new Error('x'); })"), 'pass');
check('never settles but not awaited', js('const p = new Promise(() => {}); log(p)'), 'pass');
check('Promise.all of an empty array settles at once', js('await Promise.all([])'), 'pass');
check('Promise.any of an empty array rejects at once', js('await Promise.any([])'), 'pass');
check('Promise.race with a member that can finish', js('await Promise.race([work()])'), 'pass');
check('a quoted never-settling promise is only a mention', js("await write('a.js', 'await new Promise(() => {})')"), 'pass', 'MentionOnly');

// ---- issue 85 (2026-12-20): a server or a prompt that never ends by itself, awaited in the foreground, holds the turn until the shell's own 10 minute limit.
// Each must answer as an endless follow. A limit under 30 s, the background, or no await keeps the call allowed.
for (const [n, e] of [
  ['REPL awaited pnpm dev', js('await ' + tpl('pnpm dev'))],
  ['REPL awaited python -m http.server', js('await ' + tpl('python -m http.server 8999'))],
  ['REPL awaited node setInterval', js('await ' + tpl('node -e "setInterval(()=>{},1000)"'))],
  ['Bash cmd //c pause', sh('cmd //c pause')],
  ['PowerShell Read-Host', ps('Read-Host "x"')],
  ['Bash less +F', sh('less +F app.log')],
  ['REPL awaited tools.Bash pnpm dev', js("await tools.Bash({command: 'pnpm dev'})")],
  ['REPL awaited tools.PowerShell Read-Host', js("await tools.PowerShell({command: 'Read-Host x'})")],
  ['REPL awaited function form with no limit', js("await $('pnpm dev')")],
  ['REPL awaited with a limit of 60 s', js('await ' + tpl('pnpm dev') + '.timeout(60000)')],
  ['REPL awaited with the shell limit of 10 minutes', js('await ' + tpl('pnpm dev') + '.timeout(600000)')],
  ['REPL awaited function form with a limit of 90 s', js("await $('pnpm dev', 90000)")],
  ['door ctx_execute pnpm dev', door(CTX, { language: 'shell', code: 'pnpm dev' })],
  ['behind cd and &&', sh('cd web && pnpm dev')],
  ['inside bash -c', sh("bash -c 'pnpm dev'")],
  ['behind powershell -Command', sh('powershell -NoProfile -Command Read-Host')],
  ['PowerShell Read-Host behind an assignment', ps('$name = Read-Host -Prompt "Name"')],
  ['PowerShell pause', ps('pause')],
  ['Bash pause', sh('pause')],
  ['cmd /c pause', sh('cmd /c pause')],
  ['cmd /c "pause"', sh('cmd /c "pause"')],
  ['node --eval setInterval', sh('node --eval "setInterval(() => {}, 1000)"')],
  ['node -e setInterval with a named callback', sh("node -e 'setInterval(tick, 500)'")],
  ['node -e setInterval(f, 1000)', sh('node -e "setInterval(f, 1000)"')],
  ['node -e setInterval with process.exit only in a string', sh('node -e "setInterval(f, 1000); console.log(\'process.exit\')"')],
]) check('EndlessFollow: ' + n, e, 'block', 'EndlessFollow');
for (const c of ['npm run dev', 'pnpm dev', 'yarn dev', 'bun dev', 'pnpm run dev', 'yarn run dev', 'bun run dev', 'pnpm dev --port 3000', 'npm run dev -- --host', 'vite', 'vite --port 3000', 'vite preview', 'next dev', 'next dev -p 4000', 'npx vite', 'npx next dev', './node_modules/.bin/vite']) check('EndlessFollow: dev server ' + c, sh(c), 'block', 'EndlessFollow');
for (const c of ['python3 -m http.server', 'python3.12 -m http.server 8000 --bind 127.0.0.1', 'py -3 -m http.server', 'python -m http.server 8000', 'python -u -m http.server', 'npx serve', 'npx serve dist', 'npx -y serve dist', 'npx --yes --package foo serve', 'serve dist', 'http-server -p 8080', 'npx http-server']) check('EndlessFollow: static server ' + c, sh(c), 'block', 'EndlessFollow');
// #127 and #128: foreground servers and followers still obey #85.
for (const c of [
  'npm -w web run dev', 'npm --prefix web run dev', 'pnpm --filter web dev',
  'pnpm -C web dev', 'yarn workspace web dev', 'yarn --cwd web dev',
  'bun --cwd web run dev', 'npm run -w web dev', 'npm run dev', 'pnpm dev',
  'npm run dev --prefix web', 'python manage.py runserver', 'php -S localhost:8000',
  'flask --app app run', 'kubectl -n default port-forward svc/web 8080:80', 'npm --silent run dev',
  'uvicorn app:app --reload', 'flask run', 'docker compose up', 'docker run -p 8080:80 nginx',
  'kubectl port-forward svc/web 8080:80', 'ssh -N -L 8080:localhost:80 host',
  'npx webpack serve', 'ng serve', 'npx astro dev', 'npx wrangler dev', 'npx live-server',
  'npx turbo dev', 'dotnet watch run', 'cargo watch -x test', 'kubectl get pods -w',
  'docker stats', 'docker events', 'pm2 logs', 'adb logcat', 'vmstat 1',
]) {
  check('EndlessFollow: foreground ' + c, sh(c), 'block', 'EndlessFollow');
  check('BackgroundJob: flag ' + c, sh(c, 'Bash', { run_in_background: true }), 'pass', 'BackgroundJob');
  check('BackgroundJob: ampersand ' + c, sh(c + ' &'), 'pass', 'BackgroundJob');
}
for (const c of [
  'npm -w web run build', 'pnpm --filter web build', 'yarn workspace web test',
  'npm --prefix web run lint', 'docker compose up -d', 'docker stats --no-stream',
  'docker run --rm alpine echo hi', 'docker run -d -p 8080:80 nginx', 'kubectl get pods',
  'ssh host uptime', 'docker ps', 'flask --version', 'cargo test', 'npm run build',
  'dotnet build', 'vmstat 1 5', 'adb logcat -d', 'adb logcat -c', 'adb logcat --dump', 'docker run -d',
]) check('pass: finite or detached ' + c, sh(c), 'pass');
// allowed: the background, or a limit under 30 s that moves the call to the background
check('BackgroundJob: pnpm dev with run_in_background', sh('pnpm dev', 'Bash', { run_in_background: true }), 'pass', 'BackgroundJob');
check('BackgroundJob: pnpm dev with a trailing ampersand', sh('pnpm dev &'), 'pass', 'BackgroundJob');
check('BackgroundJob: python http.server behind nohup', sh('nohup python -m http.server 8999 > srv.log 2>&1 &'), 'pass', 'BackgroundJob');
check('BackgroundJob: PowerShell Start-Job around pnpm dev', ps('Start-Job { pnpm dev }'), 'pass', 'BackgroundJob');
check('BackgroundJob: tools.Bash pnpm dev with run_in_background', js("await tools.Bash({command: 'pnpm dev', run_in_background: true})"), 'pass', 'BackgroundJob');
check('BackgroundJob: door ctx_execute pnpm dev in the background', door(CTX, { language: 'shell', code: 'pnpm dev', background: true }), 'pass', 'BackgroundJob');
check('ShortPause: awaited pnpm dev with .timeout(3000)', js('await ' + tpl('pnpm dev') + '.timeout(3000)'), 'pass', 'ShortPause');
check('ShortPause: python http.server with .timeout(3000) before nothrow', js('await ' + tpl('python -m http.server 8999') + '.timeout(3000).nothrow()'), 'pass', 'ShortPause');
check('ShortPause: node setInterval with .nothrow() then .timeout(29000)', js('await ' + tpl('node -e "setInterval(()=>{},1000)"') + '.nothrow().timeout(29000)'), 'pass', 'ShortPause');
check('ShortPause: function form with a limit of 3 s', js("await $('pnpm dev', 3000)"), 'pass', 'ShortPause');
check('ShortPause: timeout 5 python -m http.server', sh('timeout 5 python -m http.server'), 'pass', 'ShortPause');
check('ShortPause: timeout 10 pnpm dev', sh('timeout 10 pnpm dev'), 'pass', 'ShortPause');
// allowed: nothing that stays in the foreground, or no await, or help and version output
for (const [n, e] of [
  ['pnpm dev --help', sh('pnpm dev --help')],
  ['npm run dev -- --version', sh('npm run dev -- --version')],
  ['pnpm build', sh('pnpm build')],
  ['npm run build', sh('npm run build')],
  ['npm start is left alone', sh('npm start')],
  ['vite build', sh('vite build')],
  ['vite --version', sh('vite --version')],
  ['npx vite build', sh('npx vite build')],
  ['python -m http.server --help', sh('python -m http.server --help')],
  ['python -m unittest', sh('python -m unittest discover')],
  ['http-server --help', sh('http-server --help')],
  ['python -m unittest http.server: the module is the word after -m', sh('python -m unittest http.server')],
  ['npx echo serve: the program is the first word after npx', sh('npx echo serve')],
  ['npx -p serve echo hi: the value of -p is not the program', sh('npx -p serve echo hi')],
  ['node -e setInterval( inside a string', sh("node -e 'console.log(\"setInterval(\")'")],
  ['node -e setInterval( inside a comment', sh("node -e 'console.log(1) // setInterval(f, 5)'")],
  ['less --version', sh('less --version')],
  ['less without a follow', sh('less app.log')],
  ['ls piped into less', sh('ls | less')],
  ['Get-Help Read-Host', ps('Get-Help Read-Host')],
  ['echo of the words', sh('echo "pnpm dev"')],
  ['commit message with the words', sh('git commit -m "Run pnpm dev, python -m http.server and cmd /c pause"')],
  ['grep for the words', sh('grep -rn "Read-Host" scripts/')],
  ['node -e without a timer', sh('node -e "console.log(1)"')],
  ['node setInterval stopped by clearInterval', sh('node -e "const t = setInterval(() => { clearInterval(t) }, 500)"')],
  ['node setInterval stopped by process.exit', sh('node -e "setInterval(() => {}, 500); process.exit(0)"')],
  ['node setInterval that is unreferenced', sh('node -e "setInterval(() => {}, 500).unref()"')],
  ['REPL pnpm dev not awaited', js(tpl('pnpm dev') + '; log(1)')],
  ['REPL pnpm dev stored and never awaited', js('const p = ' + tpl('pnpm dev') + '; log(p)')],
  ['REPL a string that holds the command', js('log("pnpm dev")')],
  ['REPL awaited pnpm build', js('await ' + tpl('pnpm build'))],
]) check('pass: ' + n, e, 'pass');
noNote('no note: /dev/null in a redirect', sh('curl -s localhost:3000 > /dev/null'));
noNote('no note: a path under /dev', sh('ls /dev/null'));
answer('issue 85: a foreground dev server is denied', sh('pnpm dev'), 'deny');
answer('issue 85: a dev server in the background is allowed', sh('pnpm dev', 'Bash', { run_in_background: true }), 'allow');
answer('issue 85: a dev server with a limit of 3 s is allowed', js('await ' + tpl('pnpm dev') + '.timeout(3000)'), 'allow');
{
  const r = plain(sh('python -m http.server 8999'));
  if (r.status === 0 && r.stdout.includes('"deny"') && r.stdout.includes('[station: EndlessFollow]')) passed++; else fail('issue 85: the deny reason names EndlessFollow', r.stdout.slice(0, 160));
}

// ---- LongPause adds up the pauses of one caller across calls (issue 83); a plain call files an allowed pause, --explain never does.
{
  const dir = newDir(), caller = 'sum' + (++seq);
  const nap = (command, session = caller, tool = 'Bash') => ({ hook_event_name: 'PreToolUse', tool_name: tool, session_id: session, tool_input: { command } });
  check('LongPause sum: a first pause of 25 s is short', nap('sleep 25'), 'pass', 'ShortPause', T0, dir);
  check('LongPause sum: --explain files nothing, the same pause is still short', nap('sleep 25'), 'pass', 'ShortPause', T0, dir);
  const first = plain(nap('sleep 25'), T0, dir);
  if (first.status !== 0 || first.stdout) fail('LongPause sum: the first pause of 25 s is allowed', String(first.stdout).slice(0, 160)); else passed++;
  check('LongPause sum: a second pause of 25 s of the same caller reaches the limit', nap('sleep 25'), 'block', 'LongPause', T0 + 1000, dir);
  check('LongPause sum: PowerShell adds to the same caller', nap('Start-Sleep 10', caller, 'PowerShell'), 'block', 'LongPause', T0 + 1000, dir);
  check('LongPause sum: 4 s more is 29 s, still short', nap('sleep 4'), 'pass', 'ShortPause', T0 + 1000, dir);
  check('LongPause sum: 5 s more is 30 s, the limit', nap('sleep 5'), 'block', 'LongPause', T0 + 1000, dir);
  check('LongPause sum: another caller starts from zero', nap('sleep 25', caller + 'x'), 'pass', 'ShortPause', T0 + 1000, dir);
  check('LongPause sum: a pause that starts 16 s after the first one ended is a new chain', nap('sleep 25'), 'pass', 'ShortPause', T0 + 25000 + 16000, dir);
}

// Issue #86: a small local file that an interpreter runs is read before the call is judged: bash or sh on a file,
// node on .js/.mjs/.cjs, python on .py, and make -f on a makefile (its named target, else its first target).
// The files are written by this test into its own temp directory; the hook only reads them (it never writes or runs them).
// Relative paths start at the "cwd" field of the call, else at the hook's own directory. Depth is one.
// A missing file, a file over scriptFileMaxBytes (65536) and a dry run (bash -n, node --check, make -n) are read as before.
{
  const dir = mkdtempSync(join(tmpdir(), 'wg-files-'));
  const fixed = name => join(dir, name).replaceAll('\\', '/');
  const put = (name, text) => { writeFileSync(join(dir, name), text); return '"' + fixed(name) + '"'; };
  const inDir = (event, cwd = dir) => ({ ...event, cwd });
  const asToday = (name, event) => {
    const r = explain(event);
    if (r.bin === 'pass' && r.code === 0 && !r.err && !(r.items || []).length) passed++;
    else fail(name, 'want pass and no item; got bin ' + r.bin + ' items ' + JSON.stringify(r.items) + ' stderr ' + JSON.stringify(r.err));
  };
  const timer = ms => 'setTimeout(() => {}, ' + ms + ');\n';
  put('walk-like.cjs', `const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
  const page = browser.contexts()[0].pages()[0];
  const queue = process.argv.slice(2);
  const visit = async (u) => { const r = await page.goto(u); await page.waitForTimeout(1500); return r && r.status(); };
  for (const u of queue.slice(0, 160)) { console.log(u, await visit(u)); }
  await browser.close();
})();`);
  put('poll-like.cjs', `const http = require('http');
const get = () => new Promise(r => http.get('http://127.0.0.1:3016/', res => r(res.statusCode)).on('error', () => r(0)));
(async () => {
  let ok = 0;
  while (!ok) { ok = await get(); await new Promise(r => setTimeout(r, 2000)); }
})();`);
  const root = fixed('') + '/';
  check('#156 REPL walker', inDir(js("const scr = '" + root + "'; await $`node ${scr+'walk-like.cjs'} https://a https://b`.cwd(scr).timeout(900000).nothrow();")), 'pass');
  check('#156 Bash walker', inDir(sh(`cd '${root}' && node '${root}walk-like.cjs' https://a`)), 'pass', 'ShortPause');
  check('#156 goto', js('for (const u of urls) { await page.goto(u); await page.waitForTimeout(1500); }'), 'pass', 'ShortPause');
  check('#156 fetch', js('for (const u of urls) { const r = await fetch(u); out.push(r.status); await sleep(1000); }'), 'pass', 'ShortPause');
  check('#156 poll', js('let ok = false; while (!ok) { ok = (await $`curl -s localhost:3016`.nothrow()).exitCode === 0; await sleep(2000); }'), 'block', 'PauseInLoop');
  check('#156 Bash poll', inDir(sh(`cd '${root}' && node '${root}poll-like.cjs'`)), 'note', 'UnknownBin');
  check('#156 pause', js('for (const x of items) { await sleep(5000); }'), 'block', 'PauseInLoop');
  check('#156 map async callback', js('urls.map(async u => { await fetch(u); await sleep(1000); });'), 'pass', 'ShortPause');
  check('#156 map kept then Promise.all', js('const ps = urls.map(async u => { await fetch(u); await sleep(1000); });\nawait Promise.all(ps);'), 'pass', 'ShortPause');
  check('#156 pause-only helper', js('async function pause() { await sleep(1000); }\nfor (const x of items) { await pause(); }'), 'block', 'PauseInLoop');
  check('#156 work helper', js('async function visit(u) { await page.goto(u); await sleep(1000); }\nfor (const u of urls) { await visit(u); }'), 'pass', 'ShortPause');
  check('#156 map long pause', js('await Promise.all(urls.map(async u => { await sleep(60000); }));'), 'block', 'LongPause');
  check('#156 counted', js('for (let i = 0; i < 30; i++) { await $`curl -s localhost:3016`.nothrow(); await sleep(2000); }'), 'block', 'PauseInLoop');
  check('#156 only short pauses', js('for (const x of items) { await sleep(1000); }'), 'block', 'PauseInLoop');
  check('#156 combined threshold', js('for (const x of items) { await fetch(x); await sleep(3000); await sleep(2000); }'), 'block', 'PauseInLoop');
  check('#156 async', js('for await (const x of items) { await fetch(x); await sleep(4999); }'), 'pass', 'ShortPause');
  check('#156 keys', js('for (const x in items) { await fetch(x); await sleep(1000); }'), 'pass', 'ShortPause');
  const s60 = put('s60.sh', 'sleep 60\n');
  const s20 = put('s20.sh', 'sleep 20\n');
  const s2 = put('s2.sh', 'sleep 2\n');
  const m60 = put('s60.mjs', timer(60000));
  const m20 = put('s20.mjs', timer(20000));
  const m2 = put('s2.mjs', timer(2000));
  const p60 = put('s60.py', 'import time\ntime.sleep(60)\n');
  const p2 = put('s2.py', 'import time\ntime.sleep(2)\n');
  const makefile = put('Makefile', 'all:\n\t@echo all\n\nwait:\n\t@sleep 60\n\nquick:\n\t-sleep 2\n');
  const limit = 65536;

  // Issue #123. Use the same bounded file reader for alternate launch forms.
  const root123 = fixed('').replace(/\/$/, '');
  for (const [name, seconds] of [['wait', 60], ['short', 2]]) {
    put(name + '.sh', 'sleep ' + seconds);
    put(name + '.ps1', 'Start-Sleep -Seconds ' + seconds);
    put(name + '.py', 'import time\ntime.sleep(' + seconds + ')');
  }
  put('wait.ts', timer(60000));
  put('wait.cmd', 'timeout /t 60');
  put('short.ts', timer(2000));
  put('short.cmd', 'timeout /t 2');
  writeFileSync(join(dir, 'Makefile'), 'short:\n\tsleep 2\n', { flag: 'a' });
  // Issue #123: GNU make reads GNUmakefile first, so its echo target runs, not the 60 s one.
  const gnu = join(dir, 'gnu');
  mkdirSync(gnu);
  writeFileSync(join(gnu, 'GNUmakefile'), 'wait:\n\t@echo work\n');
  writeFileSync(join(gnu, 'Makefile'), 'wait:\n\t@sleep 60\n');
  // Issue #123: make -C reads the folder it names; the cwd holds no Makefile of its own.
  const c37 = join(dir, 'c37');
  mkdirSync(join(c37, 'jobs'), { recursive: true });
  writeFileSync(join(c37, 'jobs', 'Makefile'), 'wait:\n\t@sleep 60\n');
  const c38 = join(dir, 'c38');
  mkdirSync(join(c38, 'jobs'), { recursive: true });
  writeFileSync(join(c38, 'jobs', 'Makefile'), 'short:\n\tsleep 2\n');
  check('#123 1 ./wait.sh', inDir(sh(`./wait.sh`)), 'block', 'LongPause');
  check('#123 2 source dir/wait.sh', inDir(sh(`source "${root123}/wait.sh"`)), 'block', 'LongPause');
  check('#123 3 . ./wait.sh', inDir(sh(`. ./wait.sh`)), 'block', 'LongPause');
  check('#123 4 "dir/wait.sh"', inDir(sh(`"${root123}/wait.sh"`)), 'block', 'LongPause');
  check('#123 5 make wait', inDir(sh(`make wait`)), 'block', 'LongPause');
  check('#123 6 make -C "dir" wait', inDir(sh(`make -C "${root123}" wait`)), 'block', 'LongPause');
  check('#123 7 & dir/wait.ps1', inDir(ps(`& "${root123}/wait.ps1"`)), 'block', 'LongPause');
  check('#123 8 .\\wait.ps1', inDir(ps(`.\\wait.ps1`)), 'block', 'LongPause');
  check('#123 9 pwsh -File "dir/wait.ps1"', inDir(ps(`pwsh -File "${root123}/wait.ps1"`)), 'block', 'LongPause');
  check('#123 10 py "dir/wait.py"', inDir(sh(`py "${root123}/wait.py"`)), 'block', 'LongPause');
  check('#123 11 npx tsx "dir/wait.ts"', inDir(sh(`npx tsx "${root123}/wait.ts"`)), 'block', 'LongPause');
  check('#123 12 cmd //c wait.cmd', inDir(sh(`cmd //c wait.cmd`)), 'block', 'LongPause');
  check('#123 13 cd "dir" && bash wait.sh', inDir(sh(`cd "${root123}" && bash wait.sh`), tmpdir()), 'block', 'LongPause');
  check('#123 14 bash "dir/wait.sh"', inDir(sh(`bash "${root123}/wait.sh"`)), 'block', 'LongPause');
  check('#123 15 make -f "dir/Makefile" wait', inDir(sh(`make -f "${root123}/Makefile" wait`)), 'block', 'LongPause');
  check('#123 16 python3 wait.py', inDir(sh(`python3 wait.py`)), 'block', 'LongPause');
  check('#123 17 bash wait.sh', inDir(sh(`bash wait.sh`)), 'block', 'LongPause');
  check('#123 18 ./short.sh', inDir(sh(`./short.sh`)), 'pass', 'ShortPause');
  check('#123 19 bash "dir/short.sh"', inDir(sh(`bash "${root123}/short.sh"`)), 'pass', 'ShortPause');
  check('#123 20 make short', inDir(sh(`make short`)), 'pass', 'ShortPause');
  check('#123 21 .\\short.ps1', inDir(ps(`.\\short.ps1`)), 'pass', 'ShortPause');
  check('#123 22 py "dir/short.py"', inDir(sh(`py "${root123}/short.py"`)), 'pass', 'ShortPause');
  check('#123 23 powershell -File wait.ps1', inDir(ps(`powershell -File wait.ps1`)), 'block', 'LongPause');
  check('#123 24 cmd /c wait.cmd', inDir(sh(`cmd /c wait.cmd`)), 'block', 'LongPause');
  check('#123 25 make -sn wait (dry run)', inDir(sh(`make -sn wait`)), 'pass');
  check('#123 26 make -ns wait (dry run)', inDir(sh(`make -ns wait`)), 'pass');
  check('#123 27 make -s wait (silent run)', inDir(sh(`make -s wait`)), 'block', 'LongPause');
  check('#123 28 GNUmakefile first', inDir(sh(`make wait`), gnu), 'pass');
  check('#123 29 source dir/short.sh', inDir(sh(`source "${root123}/short.sh"`)), 'pass', 'ShortPause');
  check('#123 30 . ./short.sh', inDir(sh(`. ./short.sh`)), 'pass', 'ShortPause');
  check('#123 31 "dir/short.sh"', inDir(sh(`"${root123}/short.sh"`)), 'pass', 'ShortPause');
  check('#123 32 make -C "dir" short', inDir(sh(`make -C "${root123}" short`)), 'pass', 'ShortPause');
  check('#123 33 pwsh -File "dir/short.ps1"', inDir(ps(`pwsh -File "${root123}/short.ps1"`)), 'pass', 'ShortPause');
  check('#123 34 npx tsx "dir/short.ts"', inDir(sh(`npx tsx "${root123}/short.ts"`)), 'pass', 'ShortPause');
  check('#123 35 cmd //c short.cmd', inDir(sh(`cmd //c short.cmd`)), 'pass', 'ShortPause');
  check('#123 36 cd "dir" && bash short.sh', inDir(sh(`cd "${root123}" && bash short.sh`), tmpdir()), 'pass', 'ShortPause');
  check('#123 37 make -C./jobs wait (folder joined to -C)', inDir(sh(`make -C./jobs wait`), c37), 'block', 'LongPause');
  check('#123 38 make -Cjobs short', inDir(sh(`make -Cjobs short`), c38), 'pass', 'ShortPause');

  check('script file: bash runs a file that sleeps 60 s', inDir(sh('bash ' + s60)), 'block', 'LongPause');
  check('script file: sh runs a file that sleeps 60 s', inDir(sh('sh ' + s60)), 'block', 'LongPause');
  check('script file: a file with CRLF line ends', inDir(sh('bash ' + put('crlf.sh', 'sleep 60\r\n'))), 'block', 'LongPause');
  check('script file: the PowerShell tool runs bash on the file', inDir(ps('bash ' + s60)), 'block', 'LongPause');
  check('script file: behind a flag and a wrapper', inDir(sh('env FOO=1 bash -e ' + s60)), 'block', 'LongPause');
  check('script file: node runs a .mjs file with a 60 s timer', inDir(sh('node ' + m60)), 'block', 'LongPause');
  check('script file: node runs a .js file with a 60 s timer', inDir(sh('node ' + put('s60.js', timer(60000)))), 'block', 'LongPause');
  check('script file: node runs a .cjs file with a 60 s timer', inDir(sh('node ' + put('s60.cjs', timer(60000)))), 'block', 'LongPause');
  check('script file: python runs a file that sleeps 60 s', inDir(sh('python ' + p60)), 'block', 'LongPause');
  check('script file: python3 runs a file that sleeps 60 s', inDir(sh('python3 ' + p60)), 'block', 'LongPause');
  check('script file: make runs the recipe of the named target', inDir(sh('make -f ' + makefile + ' wait')), 'block', 'LongPause');
  check('script file: make runs the first target when none is named', inDir(sh('make -f ' + put('first.mk', 'slow:\n\tsleep 60\n\nother:\n\techo hi\n'))), 'block', 'LongPause');
  check('script file: make with a short target passes', inDir(sh('make -f ' + makefile + ' quick')), 'pass', 'ShortPause');
  asToday('script file: make with a target that never sleeps', inDir(sh('make -f ' + makefile + ' all')));

  check('script file: a file that sleeps 2 s passes', inDir(sh('bash ' + s2)), 'pass', 'ShortPause');
  check('script file: a Node file with a 2 s timer passes', inDir(sh('node ' + m2)), 'pass', 'ShortPause');
  check('script file: a Python file that sleeps 2 s passes', inDir(sh('python ' + p2)), 'pass', 'ShortPause');
  check('script file: a deadline of 10 s caps the file', inDir(sh('timeout 10 bash ' + s60)), 'pass', 'ShortPause');

  check('script file: a relative path starts at the cwd of the call', inDir(sh('sh "s60.sh"')), 'block', 'LongPause');
  const near = relative(process.cwd(), join(dir, 's60.sh')).replaceAll('\\', '/');
  check('script file: with no cwd field a relative path starts at the hook\'s own directory', sh('bash "' + near + '"'), 'block', 'LongPause');

  check('script file: a file run in the background passes', inDir(sh('bash ' + s60 + ' &')), 'pass', 'BackgroundJob');
  check('script file: a Node file run in the background passes', inDir(sh('node ' + m60 + ' &')), 'pass', 'BackgroundJob');
  check('script file: a file run 3 times in a loop adds up', inDir(sh('for i in 1 2 3; do bash ' + s20 + '; done')), 'block', 'PauseInLoop');
  check('script file: a Node file run 3 times in a loop adds up', inDir(sh('for i in 1 2 3; do node ' + m20 + '; done')), 'block', 'PauseInLoop');

  check('script file: a file of exactly scriptFileMaxBytes is read', inDir(sh('bash ' + put('edge.sh', 'sleep 60\n' + '#'.repeat(limit - 9)))), 'block', 'LongPause');
  asToday('script file: a file one byte over scriptFileMaxBytes is read as before', inDir(sh('bash ' + put('over.sh', 'sleep 60\n' + '#'.repeat(limit - 8)))));
  asToday('script file: a 200 KB file is read as before', inDir(sh('bash ' + put('big.sh', 'sleep 60\n'.repeat(25000)))));
  asToday('script file: a missing file is read as before', inDir(sh('bash "' + fixed('missing.sh') + '"')));
  asToday('script file: bash -n only checks the syntax', inDir(sh('bash -n ' + s60)));
  asToday('script file: node --check only checks the syntax', inDir(sh('node --check ' + m60)));
  asToday('script file: make -n only prints the recipe', inDir(sh('make -n -f ' + makefile + ' wait')));
  asToday('script file: a .txt file is not a Node script', inDir(sh('node ' + put('s60.txt', timer(60000)))));
  // The cap is checked on the open file and the read stops one byte past it, so a file that
  // grows while it is read can never be read whole; the cap cases above run that same path.
  mkdirSync(join(dir, 'd.sh'));
  asToday('script file: a directory named like a script is read as before', inDir(sh('bash "' + fixed('d.sh') + '"')));

  const inner = put('inner.sh', 'sleep 60\n');
  asToday('script file: depth one, a file that runs another file does not lead on to it', inDir(sh('bash ' + put('outer.sh', 'bash ' + inner + '\n'))));
  asToday('script file: depth one, a recipe that runs a file does not lead on to it', inDir(sh('make -f ' + put('outer.mk', 'run:\n\tbash ' + inner + '\n') + ' run')));

  // The hook reads the text and never runs it: neither file creates its marker.
  const marker = fixed('marker.txt');
  check('script file: a file that would write a marker is only read', inDir(sh('bash ' + put('mark.sh', 'sleep 60\ntouch "' + marker + '"\n'))), 'block', 'LongPause');
  check('script file: a Node file that would write a marker is only read', inDir(sh('node ' + put('mark.mjs', 'import { writeFileSync } from "node:fs";\nwriteFileSync("' + marker + '", "x");\n' + timer(60000)))), 'block', 'LongPause');
  if (!existsSync(marker)) passed++; else fail('script file: the hook never runs the file', 'the marker file exists');

  // Issue #86 q05: one call writes the file, the next call runs it. The hook sees the file only once it exists.
  const gen = fixed('gen.sh');
  check('script file: the call that writes the file passes', inDir(sh("echo 'sleep 60' > \"" + gen + '"')), 'pass');
  asToday('script file: before that call the file is not there', inDir(sh('bash "' + gen + '"')));
  writeFileSync(join(dir, 'gen.sh'), 'sleep 60\n');
  check('script file: the next call that runs it is judged by its text', inDir(sh('bash "' + gen + '"')), 'block', 'LongPause');

  // Issue #168: a pause the reader cannot measure inside a script FILE is only noted (owner decision 2026-12-20 16:35 IST).
  // A file is read as if every line ran, so a loop of unknown rounds or a timer of unknown length in it says nothing about
  // the branch a call takes. A known long pause in a file, anything written inline, tail -f and the clock message after the call stay.
  const lines = (...rows) => rows.join('\n') + '\n';
  const tray = put('tray-like.sh', lines('#!/bin/sh', '# the action path prints usage and leaves; the watch loop is further down', 'poll=2', 'case "$1" in',
    '  act) echo "usage: tray-like.sh act <start|stop>"; exit 2 ;;', 'esac', 'pid=$2', 'while kill -0 "$pid" 2>/dev/null; do', '  sleep "$poll" &', '  wait $!', 'done'));
  const server = put('server-like.cjs', lines("const http = require('http');", 'const delay = Number(process.env.IDLE_MS);',
    "const server = http.createServer((req, res) => res.end('ok'));", 'server.listen(Number(process.env.PORT) || 0);', 'setTimeout(() => server.close(), delay);'));
  const runner = put('runner-like.cjs', lines("const steps = require('./steps.json');", 'async function navigate(page) {', '  const loaded = page.goto(page.url);',
    "  const cap = new Promise(ok => setTimeout(() => ok('cap'), 15000));", '  return Promise.race([loaded, cap]);', '}', '(async () => {', '  await navigate(steps[0]);',
    '  for (const step of steps) { await navigate(step); console.log(step.name); }', '})();'));
  const helper = put('helper-like.py', lines('import time', '', 'def nap(seconds):', '    time.sleep(seconds)', '', 'nap(int(input()))'));
  const loopPs1 = put('loop-like.ps1', lines('$flag = $args[0]', 'while (-not (Test-Path $flag)) {', '    Start-Sleep -Seconds 2', '}'));
  const watchMk = put('watch.mk', 'watch:\n\twhile ! curl -sf localhost:3000; do sleep 2; done\n');
  check('#168 1 bash tray-like.sh act bogus: the path that never reaches the loop is only noted', inDir(sh('bash ' + tray + ' act bogus')), 'note', 'UnknownBin');
  check('#168 2 bash tray-like.sh watch 1234: a loop of unknown rounds in a file is only noted', inDir(sh('bash ' + tray + ' watch 1234')), 'note', 'UnknownBin');
  check('#168 3 node runs a server-like file with a timer of unknown length: only noted', inDir(sh('node ' + server)), 'note', 'UnknownBin');
  check('#168 4 node runs a runner-like file with a cap timer in a loop: only noted', inDir(sh('node ' + runner)), 'note', 'UnknownBin');
  check('#168 5 python runs a file whose helper sleeps a parameter: only noted', inDir(sh('python ' + helper)), 'note', 'UnknownBin');
  check('#168 6 PowerShell runs a file with a loop of unknown rounds: only noted', inDir(ps('powershell -File ' + loopPs1)), 'note', 'UnknownBin');
  check('#168 7 make runs a recipe with a loop of unknown rounds: only noted', inDir(sh('make -f ' + watchMk + ' watch')), 'note', 'UnknownBin');
  { const r = plain(inDir(sh('bash ' + tray + ' act bogus')));
    expect('#168 8 the hook itself lets the call through', clean(r) && !/"deny"/.test(String(r.stdout)), String(r.stdout).slice(0, 160)); }
  // The hole stays visible: a call of such a file that ran 40 s gets the clock message after the call.
  { const r = timed(post('Bash', { command: 'bash ' + tray + ' watch 1234' }, 40000)); let ctx = '';
    try { ctx = JSON.parse(r.said).hookSpecificOutput.additionalContext; } catch {}
    expect('#168 9 clock: a file with a loop of unknown rounds that ran 40 s gets the message', clean(r.po) && /wait-guard/.test(ctx) && /40 s/.test(ctx) && r.lines.length === 1 && r.lines[0].noted === true, r.said.slice(0, 200) + JSON.stringify(r.lines)); }
  { const r = timed(post('Bash', { command: 'bash ' + tray + ' act bogus' }, 3000));
    expect('#168 10 clock: the same call that ran 3 s gets no message', clean(r.po) && r.said.trim() === '', r.said.slice(0, 160)); }

  // Unchanged: a KNOWN long pause in a file, and anything typed in the command or in REPL code.
  check('#168 11 a straight sleep 60 beside a loop of unknown rounds in the same file still blocks', inDir(sh('bash ' + put('mixed.sh', 'sleep 60\nwhile ! curl -sf localhost:3000; do sleep 2; done\n'))), 'block', 'LongPause');
  const reaches = (name, event) => {
    const r = plain(event); let reason = '';
    try { reason = JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason; } catch { return fail(name, 'no deny; stdout ' + JSON.stringify(String(r.stdout).slice(0, 100))); }
    if (reason.includes('[station: PauseInLoop]') && /reaches the 30 s limit/.test(reason)) passed++;
    else fail(name, 'want the known-count reason of PauseInLoop; got ' + JSON.stringify(reason.slice(-120)));
  };
  reaches('#168 12 a counted loop in a shell file that reaches the limit still blocks', inDir(sh('bash ' + put('counted.sh', 'for i in 1 2 3 4; do sleep 10; done\n'))));
  reaches('#168 13 a counted loop in a Node file that reaches the limit still blocks', inDir(sh('node ' + put('counted.cjs', '(async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 10000)); })();\n'))));
  reaches('#168 14 a counted loop in a Python file that reaches the limit still blocks', inDir(sh('python ' + put('counted.py', 'import time\nfor i in range(5):\n    time.sleep(10)\n'))));
  reaches('#168 15 a counted loop in a PowerShell file that reaches the limit still blocks', inDir(ps('powershell -File ' + put('counted.ps1', 'foreach ($i in 1..5) { Start-Sleep -Seconds 10 }\n'))));
  check('#168 16 tail -f inside a script file still blocks', inDir(sh('bash ' + put('follow.sh', 'tail -f /var/log/app.log\n'))), 'block', 'EndlessFollow');
  check('#168 17 a long sleep typed in the command beside a script file still blocks', inDir(sh('bash ' + tray + ' act x; sleep 45')), 'block', 'LongPause');
  check('#168 18 inline: a loop of unknown rounds typed in the command still blocks', sh('while true; do sleep 5; done'), 'block', 'PauseInLoop');
  check('#168 19 inline: the same loop in bash -c still blocks', sh("bash -c 'while true; do sleep 5; done'"), 'block', 'PauseInLoop');
  check('#168 20 inline: sleep $S still blocks', sh('sleep $S'), 'block', 'PauseOfUnknownLength');
  check('#168 21 inline: node -e with a timer of unknown length still blocks', sh('node -e "setTimeout(() => {}, Number(process.env.N))"'), 'block', 'PauseOfUnknownLength');
  check('#168 22 inline: python -c with a pause of unknown length still blocks', sh('python3 -c "import time; time.sleep(n)"'), 'block', 'PauseOfUnknownLength');
  check('#168 23 inline: REPL code with a pause loop still blocks', js('let ok = false; while (!ok) { ok = await ready(); await sleep(2000); }'), 'block', 'PauseInLoop');

  // A timer of unknown length also covers an interval whose period is a name (a server that refreshes on its own schedule): only noted in a file.
  const board = put('board-like.cjs', lines("const http = require('http');", 'class Board {', '  constructor() { this.refreshMs = Number(process.env.REFRESH_MS); }',
    '  refreshQuietly() {}', '  wait(seconds) { return new Promise(resolve => setTimeout(() => resolve(1), seconds * 1000)); }', '  start() {',
    '    setInterval(() => this.refreshQuietly(), this.refreshMs);', "    http.createServer((req, res) => res.end('ok')).listen(8790);", '  }', '}', 'new Board().start();'));
  check('#168 24 node runs a server-like file whose interval and timer have unknown lengths: only noted', inDir(sh('node ' + board)), 'note', 'UnknownBin');
  check('#168 25 a known 30 s interval in a file still blocks', inDir(sh('node ' + put('tick30.cjs', "const tick = () => console.log('tick');\nsetInterval(tick, 30000);\n"))), 'block', 'LongInterval');
  check('#168 26 a known 1 s interval in a file still passes', inDir(sh('node ' + put('tick1.cjs', "const tick = () => console.log('tick');\nsetInterval(tick, 1000);\n"))), 'pass', 'LongInterval');

  // The rounds typed in the command stay judged as before: a loop of unknown rounds around a file blocks, even when the file holds only a short pause.
  check('#168 27 a loop of unknown rounds typed in the command around a short file still blocks', inDir(sh('while true; do bash ' + s2 + '; done')), 'block', 'PauseInLoop');
  check('#168 28 a loop of unknown rounds typed in the command around a file with its own unknown loop still blocks', inDir(sh('while true; do bash ' + tray + ' watch 1; done')), 'block', 'PauseInLoop');
  check('#168 29 a loop of 3 rounds typed in the command does not turn the unknown loop of the file into a block', inDir(sh('for i in 1 2 3; do bash ' + tray + ' watch 1; done')), 'note', 'UnknownBin');
}

// ---- the plain answer names the station
{
  const r = plain(sh('sleep 45'));
  if (r.status === 0 && r.stdout.includes('"deny"') && r.stdout.includes('[station: LongPause]')) passed++; else fail('deny reason names the station', r.stdout.slice(0, 160));
}

// ---- the PauseInLoop reason names the case that applied (issue #75): the numbers when the count is known, "unknown" when it is not
const TIMES = String.fromCharCode(0xd7);
function pauseInLoopReason(name, event, yes, no) {
  const r = plain(event);
  let reason = '';
  try { reason = JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason; } catch { return fail(name, 'no deny reason; stdout ' + JSON.stringify(String(r.stdout).slice(0, 100))); }
  if (!reason.includes('[station: PauseInLoop]')) return fail(name, 'not a PauseInLoop deny: ' + JSON.stringify(reason.slice(-120)));
  const missing = yes.filter(part => !reason.includes(part)), unwanted = no.filter(part => reason.includes(part));
  if (missing.length || unwanted.length) return fail(name, 'missing ' + JSON.stringify(missing) + ', unwanted ' + JSON.stringify(unwanted) + ' in ' + JSON.stringify(reason.slice(-120)));
  passed++;
}
const oldBoth = 'reaches the limit or has no known count', noCount = 'no known count';
pauseInLoopReason('PauseInLoop reason: a script loop of 24 rounds of 5 s names the numbers', js('for (let i = 0; i < 24; i++) { await sleep(5000) }'),
  ['24 rounds ' + TIMES + ' 5 s = 120 s reaches the 30 s limit'], [oldBoth, noCount, 'unknown']);
pauseInLoopReason('PauseInLoop reason: a script loop with no known count says unknown', js('while (!done()) { await sleep(5000) }'),
  ['the number of rounds is unknown'], [oldBoth, noCount, 'reaches the 30 s limit', ' s = ']);
pauseInLoopReason('PauseInLoop reason: a shell range of 30 rounds of 2 s names the numbers', sh('for i in {1..30}; do curl -s localhost:3000 && break; sleep 2; done'),
  ['30 rounds ' + TIMES + ' 2 s = 60 s reaches the 30 s limit'], [oldBoth, noCount, 'unknown']);
pauseInLoopReason('PauseInLoop reason: a shell loop with no known count says unknown', sh('while ! curl -sf http://localhost:3000/health; do sleep 2; done'),
  ['the number of rounds is unknown'], [oldBoth, noCount, 'reaches the 30 s limit', ' s = ']);
pauseInLoopReason('PauseInLoop reason: a pause under a second shows as a fraction of a second', js('for (let i = 0; i < 100; i++) { await sleep(500) }'),
  ['100 rounds ' + TIMES + ' 0.5 s = 50 s reaches the 30 s limit'], [oldBoth, noCount, 'unknown']);

// Issue #78: code or a command built at run time hides the pause. An awaited call the reader cannot see
// (eval, new Function, a computed globalThis, self or tools key, a shell command from a call) has an unknown length.
// Text that resolves to a plain string is read as written, so a plain literal is judged by what it says.
function hiddenPause(name, event) {
  const r = explain(event);
  const hit = (r.items || []).find(i => i.bin === 'block' && (i.station === 'PauseOfUnknownLength' || i.station === 'LongPause'));
  if (r.bin !== 'block' || !hit) return fail(name, 'bin ' + r.bin + ', want block by PauseOfUnknownLength or LongPause; got ' + (r.items || []).map(i => i.station + ':' + i.bin).join(','));
  if (r.code !== 0 || r.err) return fail(name, 'exit ' + r.code + ' stderr ' + JSON.stringify(r.err));
  passed++;
}
for (const [name, code] of [
  ['globalThis key built from two strings', "await globalThis['sl'+'eep'](60000)"],
  ['eval of a literal holding a long sleep', "await eval('sleep(60000)')"],
  ['new Function with a long sleep in its body', "await new Function('return sleep(60000)')()"],
  ['eval of atob text', "await eval(atob('c2xlZXAoNjAwMDAp'))"],
  ['eval of fromCharCode text', "await eval(String.fromCharCode(115,108,101,101,112)+'(60000)')"],
  ['shell command decoded by atob', "await $(atob('c2xlZXAgNjA='))"],
  ['Reflect.apply of sleep', 'await Reflect.apply(sleep, null, [60000])'],
  ['Reflect.apply of an alias of sleep', 'const nap = sleep; await Reflect.apply(nap, null, [60000])'],
  ['Reflect.apply of sleep with an array held in a constant', 'const ms = [60000]; await Reflect.apply(sleep, null, ms)'],
  ['Reflect.apply of sleep with arguments from a call', 'await Reflect.apply(sleep, null, pick())'],
  ['globalThis key held in a constant', "const k = 'sleep'; await globalThis[k](60000)"],
  ['globalThis with a plain string key', "await globalThis['sleep'](60000)"],
  ['self key from a call', 'await self[pick()](60000)'],
  ['tools key from a name', 'await tools[name]({ command: cmd })'],
  ['tools with a plain key and a long sleep', "await tools['Bash']({ command: 'sleep 90' })"],
  ['eval of code from a call', 'await eval(decode(blob))'],
  ['new Function with code from a call', 'await new Function(decode(blob))()'],
  ['indirect eval on globalThis', 'await globalThis.eval(atob(blob))'],
  // Issue #59: eval and Function called through a member, a comma group, call or apply are read like a direct call.
  ['indirect eval on window with a long sleep', "await window.eval('sleep(60000)')"],
  ['indirect eval on globalThis with a long sleep', "await globalThis.eval('sleep(60000)')"],
  ['comma form of eval with a long sleep', "await (0, eval)('sleep(60000)')"],
  ['comma form of eval on window with a long sleep', "await (0, window.eval)('sleep(60000)')"],
  ['eval.call with a long sleep', "await eval.call(null, 'sleep(60000)')"],
  ['eval.apply with a long sleep', "await eval.apply(null, ['sleep(60000)'])"],
  ['eval.call on globalThis with a long sleep', "await globalThis.eval.call(null, 'sleep(60000)')"],
  ['comma form of Function with a long sleep', "await (0, Function)('return sleep(60000)')()"],
  ['Function.call with a long sleep', "await Function.call(null, 'return sleep(60000)')()"],
  ['Function.call with a parameter name before the body', "await Function.call(null, 'ms', 'return sleep(60000)')()"],
  ['Function.apply with a long sleep', "await Function.apply(null, ['return sleep(60000)'])()"],
  ['Function on window with a long sleep', "await window.Function('return sleep(60000)')()"],
  ['indirect eval on window with code from a call', 'await window.eval(decode(blob))'],
  ['comma form of eval with code from a call', 'await (0, eval)(decode(blob))'],
  ['eval.call with code from a call', 'await eval.call(null, decode(blob))'],
  ['eval.apply with code from a call', 'await eval.apply(null, [decode(blob)])'],
  ['eval.apply with a list the reader cannot see', 'await eval.apply(null, args)'],
  ['comma form of Function with code from a call', 'await (0, Function)(decode(blob))()'],
  ['Function.call with code from a call', 'await Function.call(null, decode(blob))()'],
  ['Function.apply with code from a call', 'await Function.apply(null, [decode(blob)])()'],
  ['Function on window with code from a call', 'await window.Function(decode(blob))()'],
  ['window key with a long sleep', "await window['sleep'](60000)"],
  ['window key from a call', 'await window[pick()](60000)'],
  ['shell command decoded by Buffer.from', "await $(Buffer.from('c2xlZXAgNjA=', 'base64').toString())"],
  ['shell command held in a decoded constant', "const c = atob('c2xlZXAgNjA='); await $(c)"],
  ['shell command joined from an array held in a constant', "const cmd = ['sleep', '60'].join(' '); await $(cmd)"],
  ['shell command joined from an array', "await $(['sleep', '60'].join(' '))"],
  ['hidden code inside an awaited Promise.all', "await Promise.all([eval(atob(blob))])"],
  ['hidden code inside a loop', 'for (let i = 0; i < 3; i++) { await eval(atob(blob)); }'],
]) hiddenPause('hidden pause: ' + name, js(code));
{
  const r = plain(js("await eval(atob('c2xlZXAoNjAwMDAp'))"));
  if (r.status === 0 && r.stdout.includes('"deny"') && r.stdout.includes('[station: PauseOfUnknownLength]')) passed++; else fail('hidden pause: the plain answer denies and names the station', r.stdout.slice(0, 160));
}
check('hidden pause: a plain eval literal is judged by what it says', js("await eval('sleep(2000)')"), 'pass', 'ShortPause');
check('hidden pause: a plain eval literal with no wait', js("await eval('1+1')"), 'pass');
check('hidden pause: a plain new Function body with no wait', js("await new Function('return 1')()"), 'pass');
check('hidden pause: Reflect.apply of a short sleep', js('await Reflect.apply(sleep, null, [100])'), 'pass', 'ShortPause');
check('hidden pause: a globalThis key built from strings, short sleep', js("await globalThis['sl'+'eep'](100)"), 'pass', 'ShortPause');
check('hidden pause: a command held in a constant is read', js("const cmd = 'git status'; await $(cmd)"), 'pass');
// A command built at run time from a name, a join or an argument is ordinary work (Jev, issue #78): only a decoder hides it.
check('ordinary command: a name and a flag in a loop', js("for (const f of files) await $(f + ' --check')"), 'pass');
check('ordinary command: a name and a flag with a deadline in a loop', js("for (const f of files) await $(f + ' --check', 5000)"), 'pass');
check('ordinary command: taken from the arguments', js('await $(process.argv[2])'), 'pass');
check('ordinary command: made by a call', js('await $(build())'), 'pass');
check('hidden pause: a long command held in a constant still blocks', js("const cmd = 'sleep 120'; await $(cmd)"), 'block');
check('hidden pause: code that is not awaited holds no pause', js('eval(atob(blob))'), 'pass');
uncaught('hidden pause: a key on an ordinary object', js('await obj[key]()'));
uncaught('hidden pause: JSON.parse is ordinary work', js("const o = JSON.parse('{\"a\":1}'); log(o)"));
// Issue #59: the same forms with a short or no wait are judged by what they say; a name on an ordinary object or a call's own arguments is not eval.
check('indirect eval: window.eval with a short sleep is judged by what it says', js("await window.eval('sleep(2000)')"), 'pass', 'ShortPause');
check('indirect eval: window.eval with no wait', js("await window.eval('1+1')"), 'pass');
check('indirect eval: the comma form with a short sleep is judged by what it says', js("await (0, eval)('sleep(2000)')"), 'pass', 'ShortPause');
check('indirect eval: the comma form with no wait', js("await (0, eval)('1+1')"), 'pass');
check('indirect eval: eval.call with a short sleep is judged by what it says', js("await eval.call(null, 'sleep(2000)')"), 'pass', 'ShortPause');
check('indirect eval: eval.call with no wait', js("await eval.call(null, '1+1')"), 'pass');
check('indirect eval: eval.apply with a short sleep is judged by what it says', js("await eval.apply(null, ['sleep(2000)'])"), 'pass', 'ShortPause');
check('indirect eval: eval.apply with no wait', js("await eval.apply(null, ['1+1'])"), 'pass');
check('indirect eval: Function.call with a short sleep is judged by what it says', js("await Function.call(null, 'return sleep(2000)')()"), 'pass', 'ShortPause');
check('indirect eval: Function.call with no wait', js("await Function.call(null, 'return 1')()"), 'pass');
check('indirect eval: code that is not awaited holds no pause', js('(0, eval)(decode(blob))'), 'pass');
check('indirect eval: eval on an ordinary object is ordinary work', js('await obj.eval(decode(blob))'), 'pass');
check('indirect eval: eval.call on an ordinary object is ordinary work', js("await obj.eval.call(null, 'sleep(60000)')"), 'pass');
check('indirect eval: the comma form on an ordinary object is ordinary work', js('await (0, obj.eval)(decode(blob))'), 'pass');
check('indirect eval: eval among the arguments of a call is not a call of eval', js('await run(0, eval)(decode(blob))'), 'pass');

console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'all ' + passed + ' passed');
process.exit(failed ? 1 : 0);
