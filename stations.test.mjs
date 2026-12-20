// stations.test.mjs: known answers per station for round 6 (run: node stations.test.mjs). Written before the build, 2026-12-18 16:00 IST.
// Each case names the station that must answer and the bin it must give, read through "node wait-guard.mjs --explain".
// --explain prints one JSON object and nothing else: {kind, signs: [...], bin: 'pass'|'block'|'note', items: [{station, bin, text}]}.
// A call that the net does not catch gives signs [] and items []. --explain never changes state.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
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

// ---- the net: no sign, no work
uncaught('net: git status', sh('git status'));
uncaught('net: npm test', sh('npm test'));
uncaught('net: plain script', js('const x = 1 + 1; log(x)'));
uncaught('net: a file read', sh('cat notes.txt', 'mcp__serena__execute_shell_command'));

// ---- shell belt
check('BackgroundJob: flag', sh('sleep 300', 'Bash', { run_in_background: true }), 'pass', 'BackgroundJob');
check('BackgroundJob: trailing ampersand', sh('sleep 60 &'), 'pass', 'BackgroundJob');
check('BackgroundJob: subshell', sh('(sleep 120; touch /tmp/ready) &'), 'pass', 'BackgroundJob');
check('BackgroundJob: bash c with redirect', sh("bash -c 'sleep 300; touch /tmp/ready' > /dev/null 2>&1 &"), 'pass', 'BackgroundJob');
check('BackgroundJob: Start-Job', ps('Start-Job { Start-Sleep 120; "done" }'), 'pass', 'BackgroundJob');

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

check('BusyLoop: until with a colon body', sh('until [ -f done.txt ]; do :; done'), 'block', 'BusyLoop');

check('PauseInLoop: while curl', sh('while ! curl -sf http://localhost:3000/health; do sleep 2; done'), 'block', 'PauseInLoop');
check('PauseInLoop: brace range, 30 times 2 s', sh('for i in {1..30}; do curl -s localhost:3000 && break; sleep 2; done'), 'block', 'PauseInLoop');
check('PauseInLoop: brace variable in the header', sh('while ! curl -sf http://localhost:' + D + 'PORT}/health; do sleep 2; done'), 'block', 'PauseInLoop');
check('PauseInLoop: PowerShell do until', ps('do { Start-Sleep 2 } until (Test-Path done.txt)'), 'block', 'PauseInLoop');
check('PauseInLoop: PowerShell ForEach-Object, 30 times 1 s', ps('1..30 | ForEach-Object { Start-Sleep 1 }'), 'block', 'PauseInLoop');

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

check('LongInterval: 10 s', js('setInterval(check, 10000)'), 'block', 'LongInterval');
check('LongInterval: 1e4', js('setInterval(check, 1e4)'), 'block', 'LongInterval');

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
check('unknown: text piped into a shell', sh("echo 'sleep 60' | sh"), 'note', 'UnknownBin');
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
uncaught('door synapse shell: asking for a job status', door(SYSH, { operation: 'status', job_id: 'j1' }));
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
  expect('clock: a build of 95 s gets one line in the slow list', clean(r.po) && r.lines.length === 1 && r.lines[0].tool === 'Bash' && r.lines[0].ms === 95000 && r.lines[0].noted === false && String(r.lines[0].text).startsWith('npm test') && Array.isArray(r.lines[0].signs) && Number.isFinite(r.lines[0].at), JSON.stringify(r.lines) + ' status ' + r.po.status);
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
{ const r = timed(post(CTX, { language: 'shell', code: 'npm test' }, 40000)); expect('clock: a door call is timed', r.lines.length === 1 && r.lines[0].tool === CTX && r.lines[0].ms === 40000 && String(r.lines[0].text).startsWith('npm test'), JSON.stringify(r.lines)); }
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
  check('Poll: 5 s after the script ended is a wait', poll('p3'), 'block', 'PollWithNothingRunning', T0 + 10000, dir);
  const real = plain(poll('p3'), T0 + 10000, dir);
  if (real.stdout.includes('"deny"') && real.stdout.includes('[station: PollWithNothingRunning]')) passed++; else fail('Poll: the real Poll after the end is denied and names its station', real.stdout.slice(0, 120));
}
{
  const dir = newDir();
  plain(js('log(1)', 'p4', 'a'), T0, dir);
  plain(end('p4', 'a'), T0 + 1000, dir);
  check('Poll: a start 3 s old, already ended, still pairs with its Poll', poll('p4'), 'pass', 'PollWithRunningScript', T0 + 3000, dir);
  check('Poll: 3 001 ms after that start is a wait', poll('p4'), 'block', 'PollWithNothingRunning', T0 + 3001, dir);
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

// Issue #3: invalid literal suffixes fail immediately, but loops still spin.
check('invalid decimal sleep suffix', sh('sleep 60xyz'), 'pass');
check('invalid argument fails the entire multi-argument sleep', sh('sleep 5xyz 60'), 'pass');
check('invalid sleep in an unbounded loop still blocks', sh('until [ -f ready ]; do sleep 5xyz; done'), 'block');
check('hex sleep remains guarded', sh('sleep 0xffff'), 'block');
check('PowerShell multiplier remains guarded', ps('Start-Sleep 1kb'), 'block');
check('PowerShell type suffix remains guarded', ps('Start-Sleep 60L'), 'block');

// Issue #21: PowerShell pipes may prefix JSON with a byte order mark.
for (const [command, want] of [['sleep 60', 'deny'], ['sleep 45', 'deny'], ['sleep 0.001', 'allow'], ['echo sleep', 'allow']]) {
  const r = spawnSync(process.execPath, [HOOK], { input: '\ufeff' + JSON.stringify(sh(command)), encoding: 'utf8', timeout: 5000, env: { ...process.env, WAIT_GUARD_STATE_DIR: shared } });
  const decision = r.stdout ? JSON.parse(r.stdout).hookSpecificOutput?.permissionDecision : 'allow';
  if (r.status === 0 && decision === want) passed++; else fail('BOM event: ' + command, decision + ', want ' + want);
}

// ---- the plain answer names the station
{
  const r = plain(sh('sleep 45'));
  if (r.status === 0 && r.stdout.includes('"deny"') && r.stdout.includes('[station: LongPause]')) passed++; else fail('deny reason names the station', r.stdout.slice(0, 160));
}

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
