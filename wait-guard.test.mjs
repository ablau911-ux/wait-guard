// wait-guard.test.mjs: known-answer tests for wait-guard.mjs (run: node wait-guard.test.mjs). Private temp state dir and a fake clock.
// Round 5 (2026-12-18 13:00 IST): script start/end pairing by tool_use_id replaces Poll-reply parsing; review cases added.
// Sources: first 22 cases (2026-12-18 11:27 IST), Codex Astra known answers (12:00), coordinator scope cases (12:05), Poll pending model (12:10).
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'wait-guard.mjs');
const DIR = mkdtempSync(join(tmpdir(), 'wait-guard-test-'));
const B = String.fromCharCode(96);
const T0 = 1700000000000;
const run = (input, at) => { const r = spawnSync(process.execPath, [HOOK], {input: JSON.stringify(input), encoding: 'utf8', env: Object.assign({}, process.env, {WAIT_GUARD_STATE_DIR: DIR, WAIT_GUARD_NOW: String(at || T0)})}); let d = 'allow', reason = ''; if (r.stdout.trim()) { try { const j = JSON.parse(r.stdout); d = (j.hookSpecificOutput && j.hookSpecificOutput.permissionDecision) || 'allow'; reason = (j.hookSpecificOutput && j.hookSpecificOutput.permissionDecisionReason) || ''; } catch { d = 'bad-json'; } } return {d, code: r.status, err: r.stderr, out: r.stdout, reason}; };
const R = (code, sid, id) => Object.assign({hook_event_name: 'PreToolUse', tool_name: 'REPL', session_id: sid || 't', tool_input: {code}}, id ? {tool_use_id: id} : {});
// The end of a script: PostToolUse REPL (also for a script that throws), same tool_use_id as its PreToolUse. Measured live 2026-12-18 12:53.
const RP = (sid, id, ev) => Object.assign({hook_event_name: ev || 'PostToolUse', tool_name: 'REPL', session_id: sid, tool_input: {code: 'log(1)'}, tool_response: {code: 'log(1)', result: 'ok', stdout: '', stderr: ''}}, id ? {tool_use_id: id} : {});
const MAX = 900000; // scriptMaxMs: 15 min = the REPL limit (600 s) plus margin. Issue #34, 2026-12-20: was 7200000 (2 h).
const S = (tool, command, bg) => ({hook_event_name: 'PreToolUse', tool_name: tool, session_id: 't', tool_input: Object.assign({command}, bg ? {run_in_background: true} : {})});
const sh = (cmd) => '$' + B + cmd + B;
const P = (sid) => ({hook_event_name: 'PreToolUse', tool_name: 'Poll', session_id: sid, tool_input: {}});
const M = (tool, sid, id, hook = 'PreToolUse') => ({hook_event_name: hook, tool_name: tool, session_id: sid, tool_use_id: id, tool_input: {}});
const PP = (sid, response) => ({hook_event_name: 'PostToolUse', tool_name: 'Poll', session_id: sid, tool_input: {}, tool_response: response});
// Async REPL (measured live 2026-12-19): the call returns "(dispatched #N)" at dispatch; the settle arrives later inside a Poll result.
const RD = (sid, id, number) => ({hook_event_name: 'PostToolUse', tool_name: 'REPL', session_id: sid, tool_use_id: id, tool_input: {code: 'log(1)'}, tool_response: '(dispatched #' + number + ')'});
const EV = (number) => '<event nonce="XyZ" kind="repl-eval" at="2026-12-19T22:00:02.000Z" eval="' + number + '" ms="1400" status="settled">\n<result>{ ok: true }</result>\n</event>';
// Real Poll result texts (shape copied from this session's Poll results).
const SETTLED = '<system>authentic event nonces for this delivery: AbC</system>\n<event nonce="AbC" kind="repl-eval" at="2026-12-18T09:52:05.272Z" eval="1016" ms="16669" status="settled">\n<result>{ ok: true }</result>\n</event>';
const PENDING = '<event nonce="XyZ" kind="task-notification" at="2026-12-18T09:51:20.105Z">agent finished</event>\n<event nonce="XyZ" kind="repl-status" at="2026-12-18T09:51:49.446Z" pending="1">no output yet — 1 eval pending: #1016 running for 0s. Poll again to keep waiting.</event>';
const NOTHING = '(no pending events)';
const SETTLED2 = '<event nonce="AbC" kind="repl-eval" at="2026-12-18T09:52:06.000Z" eval="1017" ms="900" status="settled">\n<result>{ ok: true }</result>\n</event>';
const LATE = '<event nonce="AbC" kind="repl-eval" at="2026-12-18T09:52:07.000Z" eval="1016" status="late">\n<log>late line</log>\n</event>';
const cases = [
  // #139 — literal MCP calls share the direct tool readers.
  ['REPL ctx_execute computed timeout', R("await tools['mcp__context-mode__ctx_execute']({language: 'shell', code: 'sleep 60', timeout: 120 * 1000});"), 'deny'],
  ['REPL ctx_execute variable timeout', R("const ms = 5000; await tools['mcp__context-mode__ctx_execute']({language: 'shell', code: 'sleep 60', timeout: ms});"), 'deny'],
  ['REPL ctx_execute git computed timeout', R("await tools['mcp__context-mode__ctx_execute']({language: 'shell', code: 'git status', timeout: 120 * 1000});"), 'allow'],
  ['REPL ctx_execute unknown command', R("await tools['mcp__context-mode__ctx_execute']({language: 'shell', code: cmd});"), 'allow'],
  ['REPL ctx_execute 60s', R("await tools['mcp__context-mode__ctx_execute']({language: 'shell', code: 'sleep 60'})"), 'deny'],
  ['REPL shell 60s', R("await tools.mcp__synapse__shell({command: 'powershell', args: ['-Command', 'Start-Sleep 60']})"), 'deny'],
  ['REPL browser_wait 60s', R("await tools.mcp__synapse__browser_wait({operation: 'for_condition', wait: {condition: 'selector', selector: {selector: '#x', timeout_ms: 60000}}})"), 'deny'],
  ['REPL execute_shell_command 60s', R("await tools['mcp__serena__execute_shell_command']({command: 'sleep 60'})"), 'deny'],
  ['Direct ctx_execute 60s', {...M('mcp__context-mode__ctx_execute', 't'), tool_input: {language: 'shell', code: 'sleep 60'}}, 'deny'],
  ['Direct shell 60s', {...M('mcp__synapse__shell', 't'), tool_input: {command: 'powershell', args: ['-Command', 'Start-Sleep 60']}}, 'deny'],
  ['Direct browser_wait 60s', {...M('mcp__synapse__browser_wait', 't'), tool_input: {operation: 'for_condition', wait: {condition: 'selector', selector: {selector: '#x', timeout_ms: 60000}}}}, 'deny'],
  ['REPL ctx_execute git status', R("await tools['mcp__context-mode__ctx_execute']({language: 'shell', code: 'git status'})"), 'allow'],
  ['REPL browser_wait 5s', R("await tools.mcp__synapse__browser_wait({operation: 'for_condition', wait: {condition: 'selector', selector: {selector: '#x', timeout_ms: 5000}}})"), 'allow'],
  ['REPL short sleep for a server start', R('await sleep(6000); log(2)'), 'allow'],
  ['REPL switch break inside block', R('switch (x) { case 1: { await sleep(20000); break; } case 2: { await sleep(20000); break; } }'), 'allow'],
  ['REPL switch break after block', R('switch (x) { case 1: { await sleep(20000); } break; case 2: { await sleep(20000); } break; }'), 'allow'],
  ['REPL switch block return before default', R('switch (x) { case 1: { const a = 1; await sleep(20000); return; } default: { await sleep(25000); } }'), 'allow'],
  ['REPL switch block fall-through', R('switch (x) { case 1: { await sleep(20000); } case 2: { await sleep(20000); } }'), 'deny'],
  ['REPL switch block then sequential pause', R('switch (x) { case 1: { await sleep(20000); break; } } await sleep(20000)'), 'deny'],
  ['REPL switch breaks', R('switch (x) { case 1: await sleep(20000); break; case 2: await sleep(20000); break; }'), 'allow'],
  ['REPL ternary arms', R('x ? await sleep(20000) : await sleep(25000)'), 'allow'],
  ['REPL switch return before default', R('switch (x) { case 1: await sleep(20000); return; default: await sleep(25000); }'), 'allow'],
  ['REPL switch fall-through', R('switch (x) { case 1: await sleep(20000); case 2: await sleep(20000); break; }'), 'deny'],
  ['REPL sequential pause before ternary', R('await sleep(20000); x ? await sleep(20000) : 0'), 'deny'],
  ['REPL exclusive if branches', R('if (x) { await sleep(20000) } else { await sleep(25000) }'), 'allow'],
  ['REPL single long sleep', R('await sleep(60000); log(1)'), 'deny'],
  ['REPL polling loop', R('while (!done) { await sleep(10000); done = check(); }'), 'deny'],
  ['REPL for-loop with sleep 20 s', R('for (let i = 0; i < 30; i++) { if (ok()) break; await sleep(20000); }'), 'deny'],
  ['REPL wait words inside a string are not a wait', R("await write('a.sh', 'while true; do sleep 99; done')"), 'allow'],
  ['REPL shell sleep 120 in a $ template', R('await ' + sh('sleep 120')), 'deny'],
  ['REPL setInterval poll', R('setInterval(() => check(), 15000)'), 'deny'],
  ['REPL Promise + setTimeout 60 s', R('await new Promise(r => setTimeout(r, 60000))'), 'deny'],
  ['REPL Promise + setTimeout 1 s', R('await new Promise(r => setTimeout(r, 1000))'), 'allow'],
  ['REPL sleep(60*1000)', R('await sleep(60*1000)'), 'deny'],
  ['REPL sleep(n) of unknown length', R('await sleep(n)'), 'deny'],
  ['REPL loop with a short sleep', R('while (!done) await sleep(500)'), 'deny'],
  ['REPL self-calling poll function', R('async function poll(){ await sleep(1000); return poll() }'), 'deny'],
  ['REPL loop over a short shell sleep', R('while (!done) await ' + sh('sleep 1')), 'deny'],
  ['REPL $(cmd, ms) form with sleep 60', R("await $('sleep 60', 90000)"), 'deny'],
  ['REPL Atomics.wait 60 s', R('Atomics.wait(a, 0, 0, 60000)'), 'deny'],
  ['REPL Atomics.wait without a limit', R('Atomics.wait(a, 0, 0)'), 'deny'],
  ['REPL Atomics.wait 1 s', R('Atomics.wait(a, 0, 0, 1000)'), 'allow'],
  ['REPL shell sleep moved to background by .timeout, not awaited', R(sh('sleep 120') + '.timeout(1000)'), 'allow'],
  ['REPL shell sleep not awaited, .then', R(sh('sleep 120') + '.then(log)'), 'allow'],
  ['REPL shell sleep awaited through .then', R('await ' + sh('sleep 120') + '.then(log)'), 'deny'],
  ['REPL long sleep only in a line comment', R('// await sleep(60000)\nlog(1)'), 'allow'],
  ['REPL shell sleep only in a block comment', R('/* await ' + sh('sleep 120') + ' */ log(1)'), 'allow'],
  ['REPL setTimeout not awaited', R('setTimeout(check, 60000)'), 'allow'],
  ['REPL awaited shell sleep capped by .timeout(3000) (moves to background)', R('await ' + sh('sleep 120') + '.timeout(3000)'), 'allow'],
  ['REPL awaited shell sleep with a long .timeout still waits', R('await ' + sh('sleep 120') + '.timeout(600000)'), 'deny'],
  ['REPL loop elsewhere, short sleep after it (one-line loop)', R('for (const x of xs) log(x);\nawait sleep(3000);'), 'allow'],
  ['REPL loop elsewhere, short sleep after it (braced loop)', R('for (const x of xs) { log(x); }\nawait sleep(3000);'), 'allow'],
  ['REPL .then on an agent call, short sleep after it', R('tools.Agent(a).then(r => log(r));\nawait sleep(3000);'), 'allow'],
  ['REPL loop of curl calls, then a short shell sleep after it', R('for (const u of urls) { await ' + sh('curl -s x') + '; }\nawait ' + sh('sleep 3') + ';'), 'allow'],
  ['REPL for-in const object totals 6 s', R('const o = {a:1,b:2,c:3}; for (const k in o) { await sleep(2000); }'), 'allow'],
  ['REPL for-in inline object totals 10 s', R('for (const k in {a:1, b:2}) { await sleep(5000); }'), 'allow'],
  ['REPL for-in const array totals 4 s', R('const arr = [1,2,3,4]; for (const i in arr) { await sleep(1000); }'), 'allow'],
  ['REPL for-in const object totals 60 s', R('const o = {a:1,b:2,c:3}; for (const k in o) { await sleep(20000); }'), 'deny'],
  ['REPL for-in unknown object', R('for (const k in obj) { await sleep(2000); }'), 'deny'],
  ['REPL for-in added keys', R('const o = {a:1}; o.b = 2; o.c = 3; for (const k in o) { await sleep(20000); }'), 'deny'],
  ['REPL for-in object spread', R('const o = {...x, a:1}; for (const k in o) { await sleep(2000); }'), 'deny'],
  ['REPL for-of literal array totals 6 s', R('for (const x of [1,2,3]) { await sleep(2000); }'), 'allow'],
  ['REPL bounded short shell sleeps total 18 s', R('for (let i = 0; i < 9; i++) { if (ok()) break; await ' + sh('sleep 2') + '; }'), 'allow'],
  ['REPL short sleep after a nested block inside the loop', R('while (!ok) { if (a) { log(1); } await sleep(2000); ok = check(); }'), 'deny'],
  ['Bash sleep 120', S('Bash', 'sleep 120'), 'deny'],
  ['Bash short sleep then ls', S('Bash', 'sleep 2 && ls'), 'allow'],
  ['Bash wait loop', S('Bash', 'while ! curl -s x; do sleep 5; done'), 'deny'],
  ['Bash ping -n 60', S('Bash', 'ping -n 60 127.0.0.1'), 'deny'],
  ['Bash ping -t', S('Bash', 'ping -t 127.0.0.1'), 'deny'],
  ['Bash ping -n 4 (a quick check)', S('Bash', 'ping -n 4 127.0.0.1'), 'allow'],
  ['Bash bare timeout 60 (Windows wait)', S('Bash', 'timeout 60'), 'deny'],
  ['Bash timeout /t -1', S('Bash', 'timeout /t -1'), 'deny'],
  ['Bash timeout 60 node build.js (a deadline, not a wait)', S('Bash', 'timeout 60 node build.js'), 'allow'],
  ['Bash sleep infinity', S('Bash', 'sleep infinity'), 'deny'],
  ['Bash tail -f', S('Bash', 'tail -f build.log'), 'deny'],
  ['Bash watch', S('Bash', 'watch git status'), 'deny'],
  ['Bash background until-loop', S('Bash', 'until ready; do sleep 1; done', true), 'allow'],
  ['Bash echo of the word sleep', S('Bash', 'echo "sleep 99"'), 'allow'],
  ['Bash git log --grep sleep', S('Bash', 'git log --grep sleep'), 'allow'],
  ['Bash rg sleep', S('Bash', 'rg sleep'), 'allow'],
  ['Bash heredoc body with sleep', S('Bash', "cat <<'EOF'\nsleep 99\nEOF"), 'allow'],
  ['Bash a # inside a URL does not hide a later sleep', S('Bash', 'curl http://x/#a; sleep 60'), 'deny'],
  ['PowerShell Start-Sleep -Seconds 60', S('PowerShell', 'Start-Sleep -Seconds 60'), 'deny'],
  ['PowerShell Start-Sleep 60 (positional)', S('PowerShell', 'Start-Sleep 60'), 'deny'],
  ['PowerShell Wait-Process', S('PowerShell', 'Wait-Process -Name cargo'), 'deny'],
  ['PowerShell Wait-Job', S('PowerShell', 'Wait-Job -Id 1'), 'deny'],
  ['PowerShell Get-Content -Wait', S('PowerShell', 'Get-Content build.log -Wait'), 'deny'],
  ['PowerShell Wait-Job in the background', S('PowerShell', 'Wait-Job -Id 1', true), 'allow'],
  ['Serena shell rtk sleep 45', S('mcp__serena__execute_shell_command', 'rtk sleep 45'), 'deny'],
  ['Serena shell rtk proxy sleep 60', S('mcp__serena__execute_shell_command', 'rtk proxy sleep 60'), 'deny'],
  ['Serena shell rtk tail -f', S('mcp__serena__execute_shell_command', 'rtk tail -f build.log'), 'deny'],
  ['Serena shell rtk git status', S('mcp__serena__execute_shell_command', 'rtk git status'), 'allow'],
  ['Read is never touched', {tool_name: 'Read', tool_input: {file_path: 'x'}}, 'allow'],
  // Review 2026-12-18 (Codex Astra xhigh, each verified on the round-4 hook): wrong blocks.
  ['REPL finished Promise, then an un-awaited setTimeout', R('await new Promise(r => r()); setTimeout(check, 60000)'), 'allow'],
  ['REPL un-awaited setTimeout inside a loop', R('for (const x of xs) setTimeout(() => go(x), 100)'), 'allow'],
  ['REPL do-while that ended, short sleep after it', R('do { log(1) } while (false)\nawait sleep(1000)'), 'allow'],
  ['REPL sleep inside a do-while', R('do { await sleep(1000) } while (!ok())'), 'deny'],
  ['REPL class method named sleep is a declaration', R('class Clock { sleep(ms) {} } log(1)'), 'allow'],
  ['REPL function named sleep is a declaration', R('function sleep(ms) { return 1 } log(1)'), 'allow'],
  ['REPL sleep(2 * 1000) is 2 s', R('await sleep(2 * 1000)'), 'allow'],
  ['PowerShell foreach that ended, short Start-Sleep after it', S('PowerShell', 'foreach ($x in $xs) { Write-Output $x }; Start-Sleep 2'), 'allow'],
  ['PowerShell Start-Sleep inside a foreach', S('PowerShell', 'foreach ($x in $xs) { Start-Sleep 2 }'), 'deny'],
  ['Bash heredoc with a redirection after the delimiter', S('Bash', "cat <<'EOF' > example.sh\nsleep 60\nEOF"), 'allow'],
  ['Bash heredoc with a redirection before the delimiter', S('Bash', "cat > example.sh <<EOF\nsleep 60\nEOF"), 'allow'],
  // Review: real waits that passed.
  ['Bash bash -lc with a long sleep', S('Bash', "bash -lc 'sleep 60'"), 'deny'],
  ['Bash bash -c with a short sleep', S('Bash', 'bash -c "sleep 2"'), 'allow'],
  ['Serena shell pwsh -Command Start-Sleep 60', S('mcp__serena__execute_shell_command', 'rtk proxy pwsh -NoProfile -Command "Start-Sleep 60"'), 'deny'],
  ['PowerShell powershell -Command Start-Sleep -Seconds 45', S('PowerShell', 'powershell -Command "Start-Sleep -Seconds 45"'), 'deny'],
  ['Bash timeout 90 sleep 60 (a deadline around a wait)', S('Bash', 'timeout 90 sleep 60'), 'deny'],
  ['Bash timeout 10 sleep 60 (the deadline ends it after 10 s)', S('Bash', 'timeout 10 sleep 60'), 'allow'],
  ['REPL awaited Promise.all around a shell sleep, $(cmd, ms) form', R("await Promise.all([$('sleep 60', 90000)])"), 'deny'],
  ['REPL awaited Promise.all around a shell sleep, template form', R('await Promise.all([' + sh('sleep 120') + ', ' + sh('ls') + '])'), 'deny'],
  ['REPL Promise.all around a shell sleep, not awaited', R('const p = Promise.all([' + sh('sleep 120') + ']); log(1)'), 'allow'],
  ['PowerShell ping.exe with a full Windows path', S('PowerShell', 'C:\\Windows\\System32\\ping.exe -n 60 127.0.0.1'), 'deny'],
  ['PowerShell ping.exe -n 60', S('PowerShell', 'ping.exe -n 60 127.0.0.1'), 'deny'],
  ['Bash sleep.exe 60', S('Bash', 'sleep.exe 60'), 'deny'],
  ['Bash /usr/bin/sleep 60', S('Bash', '/usr/bin/sleep 60'), 'deny'],
  ['Bash timeout.exe /t 60', S('Bash', 'timeout.exe /t 60'), 'deny'],
  ['REPL setInterval 15 * 1000', R('setInterval(check, 15 * 1000)'), 'deny'],
  ['REPL setInterval 2 * 1000', R('setInterval(tick, 2 * 1000)'), 'allow'],
];

const A = (o, agent_id) => Object.assign(o, {agent_id});
const SS = (tool, command, sid, bg) => Object.assign(S(tool, command, bg), {session_id: sid});
// Synapse durable jobs (issue #35): a status read is a Poll of the job it names. Reply shape read from real Synapse sessions.
const JC = (op, sid, hook, extra, id) => Object.assign({hook_event_name: hook || 'PreToolUse', tool_name: 'mcp__synapse__shell', session_id: sid, tool_use_id: op + sid, tool_input: Object.assign({operation: op, job_id: id || 'j1'}, op === 'start' ? {command: 'sleep', args: ['300']} : {})}, extra);
const JR = (op, sid, status, id) => JC(op, sid, 'PostToolUse', {tool_response: JSON.stringify({operation: op, [op]: {job: {job_id: id || 'j1', status}}})}, id);
// Issue #118: the logs are one per UTC day (#38), and a chain of pauses (#83) runs across midnight as it does within a day.
const MIDNIGHT = Date.parse('2027-01-16T00:00:00Z');
const prompt = session_id => ({ hook_event_name: 'UserPromptSubmit', session_id });
// Issue #164 (2026-12-20): a REPL script with one awaited shell step (sleep sec). Its inner Bash step repeats the same command.
const RSH = (name, sec, sid, id) => R('const ' + name + ' = await ' + sh('git rev-parse --short HEAD; sleep ' + sec) + '.nothrow(); ' + name + '.stdout', sid, id);
// Issue #164 round 2 (2026-12-20 15:31 IST, live check of r19 failed): the REPL code interpolates ${R18}, a variable of an earlier call. The
// reader cannot resolve it, so the announced text differs from the command the Bash step receives (the real path). The pause is the same.
const GIT_I = 'git -C ${R18} rev-parse --short gitea/main; sleep ';
const RSI = (name, sec, sid, id, tail = '.nothrow()') => R('const ' + name + ' = await ' + sh(GIT_I + sec) + tail + '; ' + name + '.stdout', sid, id);
const BSI = (sec, sid, tool = 'Bash') => SS(tool, 'git -C C:/Users/Adam/wait-guard rev-parse --short gitea/main; sleep ' + sec, sid);
// A shell tool called by name from a REPL script, with an interpolated command; the step gets the resolved text.
const RTI = (tool, command, sid, id) => R('await tools.' + tool + '({command: ' + B + command + B + '});', sid, id);
// Issue #164 round 3 (2026-12-20 15:55 IST, live check of r20): a consumed shell step stored 0 ms and lost the real time of its pause. A reply with
// three REPL calls checks the three REPL steps at its start but runs the shell steps one after another. The clock below is the real log of that check.
const LIVE3 = sid => [[RSI('r1', 9, sid, 'a'), T0, 'allow'], [BSI(9, sid), T0 + 184, 'allow'], [RSI('r2', 9, sid, 'b'), T0 + 1021, 'allow'], [RSI('r3', 9, sid, 'c'), T0 + 2095, 'allow'], [BSI(9, sid), T0 + 10502, 'allow'], [BSI(9, sid), T0 + 20801, 'allow']];
const LIVE3_END = T0 + 20801 + 9000; // the last shell pause ends 9 s after it starts
// n REPL steps with an announced pause of sec s, each followed at once by its shell step; the next one starts step ms after the previous one started.
const PAIRS = (sec, n, step, sid) => Array.from({length: n}, (_, k) => [[RSI('p' + k, sec, sid, 'p' + k), T0 + k * step, 'allow'], [BSI(sec, sid), T0 + k * step, 'allow']]).flat();
const sequences = [
  ['#105 five seconds still chains', [[SS('Bash', 'sleep 25', '105a'), T0, 'allow'], [SS('Bash', 'sleep 25', '105a'), T0 + 30000, 'deny']]],
  ['#105 prompt starts a fresh chain', [[SS('Bash', 'sleep 25', '105b'), T0, 'allow'], [prompt('105b'), T0 + 25000, 'allow'], [SS('Bash', 'sleep 25', '105b'), T0 + 30000, 'allow']]],
  ['#105 another session stays chained', [[SS('Bash', 'sleep 25', '105c'), T0, 'allow'], [prompt('105b'), T0 + 25000, 'allow'], [SS('Bash', 'sleep 25', '105c'), T0 + 30000, 'deny']]],
  ['Poll with nothing before it', [[P('q1'), T0, 'deny']]],
  ['REPL then the Poll that waits for it', [[R('log(1)', 'q2', 'a'), T0, 'allow'], [P('q2'), T0 + 500, 'allow']]],
  // Issue #117: a script END is never a delivery. The hook fires when the script settles and the result reaches the model in a later Poll reply,
  // so a Poll after an END is allowed until a Poll reply (COLLECT) is recorded at or after it, and a wait after that.
  ['issue #117: script ended, nothing collected it: a later Poll is allowed, a wait once a Poll reply collected it (was deny: sync END = END + delivery)', [[R('log(1)', 'q3', 'a'), T0, 'allow'], [P('q3'), T0 + 500, 'allow'], [RP('q3', 'a'), T0 + 9000, 'allow'], [P('q3'), T0 + 15000, 'allow'], [PP('q3', {content: SETTLED}), T0 + 15100, 'allow'], [P('q3'), T0 + 16000, 'deny']]],
  // Issue #117 known answers (synthetic times, START at T0).
  ['issue #117 (a): status-only Poll reply, then the end, then a Poll: allowed once, a wait after its collection', [[R('log(1)', 'i117a', 'a'), T0, 'allow'], [PP('i117a', {content: PENDING}), T0 + 3500, 'allow'], [RP('i117a', 'a'), T0 + 5500, 'allow'], [P('i117a'), T0 + 7300, 'allow'], [PP('i117a', {content: SETTLED}), T0 + 7400, 'allow'], [P('i117a'), T0 + 9000, 'deny']]],
  ['issue #117 (b): the Poll reply that carries the settle comes right after the end: the next Poll is a wait', [[R('log(1)', 'i117b', 'a'), T0, 'allow'], [RP('i117b', 'a'), T0 + 3800, 'allow'], [PP('i117b', {content: SETTLED}), T0 + 3900, 'allow'], [P('i117b'), T0 + 10000, 'deny']]],
  ['issue #117 (c): a script that ended after 0.3 s and no Poll since: one Poll is allowed, the next after its collection is a wait', [[R('log(1)', 'i117c', 'a'), T0, 'allow'], [RP('i117c', 'a'), T0 + 300, 'allow'], [P('i117c'), T0 + 5000, 'allow'], [PP('i117c', {content: SETTLED}), T0 + 5100, 'allow'], [P('i117c'), T0 + 6000, 'deny']]],
  ['a script that reports failure also ends (PostToolUseFailure); issue #117: its Poll is allowed until a Poll reply collects it (was deny)', [[R('log(1)', 'q4', 'a'), T0, 'allow'], [RP('q4', 'a', 'PostToolUseFailure'), T0 + 100, 'allow'], [P('q4'), T0 + 5000, 'allow'], [PP('q4', {content: SETTLED}), T0 + 5100, 'allow'], [P('q4'), T0 + 6000, 'deny']]],
  ['script still running after 11 minutes: the Poll keeps waiting', [[R('log(1)', 'q5', 'a'), T0, 'allow'], [P('q5'), T0 + 660000, 'allow']]],
  ['a start with no end is forgotten after 15 minutes (issue #34: was 2 hours, the REPL stops a script at 10 minutes)', [[R('log(1)', 'q6', 'a'), T0, 'allow'], [P('q6'), T0 + MAX - 1000, 'allow'], [P('q6'), T0 + MAX + 1000, 'deny']]],
  ['issue #34: a start with no end counts as running at 14 minutes and is forgotten at 16 minutes (was allowed until 2 hours)', [[R('log(1)', 'i34a', 'a'), T0, 'allow'], [P('i34a'), T0 + 14 * 60000, 'allow'], [P('i34a'), T0 + 16 * 60000, 'deny']]],
  ['issue #34: a dispatched script with no settle counts as running at 14 minutes and is forgotten at 16 minutes (was allowed until 2 hours)', [[R('log(1)', 'i34b', 'a'), T0, 'allow'], [RD('i34b', 'a', 7), T0 + 200, 'allow'], [P('i34b'), T0 + 14 * 60000, 'allow'], [P('i34b'), T0 + 16 * 60000, 'deny']]],
  ['a forgotten start does not come back with a new script (issue #117: the end of the new script is collected first)', [[R('log(1)', 'q7', 'a'), T0, 'allow'], [R('log(2)', 'q7', 'b'), T0 + MAX + 5000, 'allow'], [P('q7'), T0 + MAX + 5500, 'allow'], [RP('q7', 'b'), T0 + MAX + 6000, 'allow'], [PP('q7', {content: SETTLED}), T0 + MAX + 7000, 'allow'], [P('q7'), T0 + MAX + 9000, 'deny']]],
  ['two scripts: the first ends, the second still runs; issue #117: after both ends a Poll is allowed until a Poll reply collects them (was deny)', [[R('log(1)', 'q8', 'a'), T0, 'allow'], [R('log(2)', 'q8', 'b'), T0 + 100, 'allow'], [RP('q8', 'a'), T0 + 2000, 'allow'], [P('q8'), T0 + 2500, 'allow'], [RP('q8', 'b'), T0 + 3000, 'allow'], [P('q8'), T0 + 3500, 'allow'], [PP('q8', {content: SETTLED}), T0 + 3600, 'allow'], [P('q8'), T0 + 4000, 'deny']]],
  ['two scripts ending in the other order; issue #117: after both ends a Poll is allowed until a Poll reply collects them (was deny)', [[R('log(1)', 'q9', 'a'), T0, 'allow'], [R('log(2)', 'q9', 'b'), T0 + 100, 'allow'], [RP('q9', 'b'), T0 + 2000, 'allow'], [P('q9'), T0 + 2500, 'allow'], [RP('q9', 'a'), T0 + 3000, 'allow'], [P('q9'), T0 + 3500, 'allow'], [PP('q9', {content: SETTLED}), T0 + 3600, 'allow'], [P('q9'), T0 + 4000, 'deny']]],
  ['the same end seen twice counts once', [[R('log(1)', 'q10', 'a'), T0, 'allow'], [R('log(2)', 'q10', 'b'), T0 + 100, 'allow'], [RP('q10', 'a'), T0 + 2000, 'allow'], [RP('q10', 'a'), T0 + 2100, 'allow'], [P('q10'), T0 + 2500, 'allow']]],
  ['an end for an unknown script changes nothing', [[R('log(1)', 'q11', 'a'), T0, 'allow'], [RP('q11', 'zzz'), T0 + 2000, 'allow'], [P('q11'), T0 + 2500, 'allow']]],
  ['a blocked REPL does not open a Poll', [[R('await sleep(60000)', 'q12', 'a'), T0, 'deny'], [P('q12'), T0 + 500, 'deny']]],
  ['sessions are separate', [[R('log(1)', 'q13', 'a'), T0, 'allow'], [P('q14'), T0 + 500, 'deny'], [P('q13'), T0 + 700, 'allow']]],
  ['a new REPL after an ended one opens Poll again', [[R('log(1)', 'q15', 'a'), T0, 'allow'], [RP('q15', 'a'), T0 + 1000, 'allow'], [R('log(2)', 'q15', 'b'), T0 + 5000, 'allow'], [P('q15'), T0 + 5500, 'allow']]],
  ['two agents in one session are separate callers (agent_id); issue #117: a collection of one agent does not deliver the end of the other', [[A(R('log(1)', 'q20', 'a'), 'agA'), T0, 'allow'], [A(R('log(2)', 'q20', 'b'), 'agB'), T0 + 100, 'allow'], [A(RP('q20', 'b'), 'agB'), T0 + 3000, 'allow'], [A(P('q20'), 'agA'), T0 + 3500, 'allow'], [A(PP('q20', {content: SETTLED}), 'agA'), T0 + 3600, 'allow'], [A(P('q20'), 'agB'), T0 + 3650, 'allow'], [A(PP('q20', {content: SETTLED}), 'agB'), T0 + 3700, 'allow'], [A(P('q20'), 'agB'), T0 + 4000, 'deny']]],
  ['the end of an agent script does not end a main-session script with the same id', [[R('log(1)', 'q22', 'a'), T0, 'allow'], [A(RP('q22', 'a'), 'agC'), T0 + 1000, 'allow'], [P('q22'), T0 + 1500, 'allow']]],
  ['the main session does not ride on an agent script', [[A(R('log(1)', 'q23', 'a'), 'agD'), T0, 'allow'], [P('q23'), T0 + 500, 'deny']]],
  ['Poll replies change nothing: a "settled" event text does not end a script', [[R('log(1)', 'q30', 'a'), T0, 'allow'], [PP('q30', {content: SETTLED}), T0 + 1000, 'allow'], [P('q30'), T0 + 1500, 'allow']]],
  ['Poll replies change nothing: a status line with pending 0 does not end a script', [[R('log(1)', 'q31', 'a'), T0, 'allow'], [PP('q31', {content: PENDING.replace('pending="1"', 'pending="0"')}), T0 + 1000, 'allow'], [P('q31'), T0 + 1500, 'allow']]],
  ['Poll replies change nothing: a status line with pending 1 does not open a Poll', [[PP('q32', {content: PENDING}), T0, 'allow'], [P('q32'), T0 + 500, 'deny']]],
  ['old-style calls without tool_use_id still pair; issue #117: the end is undelivered until a Poll reply collects it (was deny)', [[R('log(1)', 'q33'), T0, 'allow'], [P('q33'), T0 + 500, 'allow'], [RP('q33'), T0 + 1000, 'allow'], [P('q33'), T0 + 5000, 'allow'], [PP('q33', {content: SETTLED}), T0 + 5100, 'allow'], [P('q33'), T0 + 6000, 'deny']]],
  // Measured live 13:13: a 6 ms script ended 48 ms before the hook saw the Poll sent in the same reply.
  ['a fast script that ended before its own Poll: the Poll still delivers the result', [[R('log(1)', 'q35', 'a'), T0, 'allow'], [RP('q35', 'a'), T0 + 100, 'allow'], [P('q35'), T0 + 150, 'allow']]],
  ['the same-reply allowance lasts 3 s from the script start (end already collected; issue #117)', [[R('log(1)', 'q36', 'a'), T0, 'allow'], [RP('q36', 'a'), T0 + 100, 'allow'], [PP('q36', {content: SETTLED}), T0 + 150, 'allow'], [P('q36'), T0 + 2900, 'allow'], [P('q36'), T0 + 3100, 'deny']]],
  ['issue #117: a script end is no delivery: a Poll after 3 s is still allowed until a Poll reply collects it (was deny: sync END = END + delivery)', [[R('log(1)', 'q37', 'a'), T0, 'allow'], [RP('q37', 'a'), T0 + 100, 'allow'], [P('q37'), T0 + 2900, 'allow'], [P('q37'), T0 + 3100, 'allow'], [P('q37'), T0 + 360000, 'allow'], [PP('q37', {content: SETTLED}), T0 + 361000, 'allow'], [P('q37'), T0 + 362000, 'deny']]],
  ['async: a dispatch receipt does not end the script', [[R('log(1)', 'q40', 'a'), T0, 'allow'], [RD('q40', 'a', 7), T0 + 200, 'allow'], [P('q40'), T0 + 20000, 'allow']]],
  ['async: a Poll result that only says running delivers nothing', [[R('log(1)', 'q41', 'a'), T0, 'allow'], [RD('q41', 'a', 7), T0 + 200, 'allow'], [PP('q41', {content: PENDING}), T0 + 1100, 'allow'], [P('q41'), T0 + 20000, 'allow']]],
  ['async: the Poll result that carries the settle delivers the script', [[R('log(1)', 'q42', 'a'), T0, 'allow'], [RD('q42', 'a', 7), T0 + 200, 'allow'], [PP('q42', {content: EV(7)}), T0 + 20000, 'allow'], [P('q42'), T0 + 30000, 'deny']]],
  ['async: the settle of another script leaves it running', [[R('log(1)', 'q43', 'a'), T0, 'allow'], [RD('q43', 'a', 7), T0 + 200, 'allow'], [PP('q43', {content: EV(8)}), T0 + 20000, 'allow'], [P('q43'), T0 + 30000, 'allow']]],
  ['async: a script that never settles is forgotten after 15 minutes (issue #34: was 2 hours)', [[R('log(1)', 'q44', 'a'), T0, 'allow'], [RD('q44', 'a', 7), T0 + 200, 'allow'], [P('q44'), T0 + MAX - 1000, 'allow'], [P('q44'), T0 + MAX + 1000, 'deny']]],
  ['Serena call can deliver through Poll while running', [[M('mcp__serena__find_symbol', 'm1', 'a'), T0, 'allow'], [P('m1'), T0 + 5000, 'allow']]],
  ['Gitea result can be collected after a slow call ends', [[M('mcp__gitea__get_issue', 'm2', 'a'), T0, 'allow'], [M('mcp__gitea__get_issue', 'm2', 'a', 'PostToolUse'), T0 + 10000, 'allow'], [P('m2'), T0 + 10100, 'allow'], [P('m2'), T0 + 13100, 'deny']]],
  ['failed MCP result also gets a delivery window', [[M('mcp__serena__search_for_pattern', 'm3', 'a'), T0, 'allow'], [M('mcp__serena__search_for_pattern', 'm3', 'a', 'PostToolUseFailure'), T0 + 10000, 'allow'], [P('m3'), T0 + 10100, 'allow']]],
  ['parallel MCP calls keep Poll open until all finish', [[M('mcp__serena__find_symbol', 'm4', 'a'), T0, 'allow'], [M('mcp__gitea__get_issue', 'm4', 'b'), T0 + 100, 'allow'], [M('mcp__serena__find_symbol', 'm4', 'a', 'PostToolUse'), T0 + 5000, 'allow'], [P('m4'), T0 + 6000, 'allow'], [M('mcp__gitea__get_issue', 'm4', 'b', 'PostToolUse'), T0 + 10000, 'allow'], [P('m4'), T0 + 14000, 'deny']]],
  ['another caller cannot collect MCP results', [[M('mcp__serena__find_symbol', 'm5', 'a'), T0, 'allow'], [P('m5-other'), T0 + 100, 'deny']]],
  ['an unmatched MCP end cannot open Poll', [[M('mcp__gitea__get_issue', 'edge1', 'a', 'PostToolUse'), T0, 'allow'], [P('edge1'), T0 + 100, 'deny']]],
  ['a duplicate MCP end cannot renew Poll delivery', [[M('mcp__gitea__get_issue', 'edge2', 'a'), T0, 'allow'], [M('mcp__gitea__get_issue', 'edge2', 'a', 'PostToolUse'), T0 + 100, 'allow'], [M('mcp__gitea__get_issue', 'edge2', 'a', 'PostToolUse'), T0 + 5000, 'allow'], [P('edge2'), T0 + 5100, 'deny']]],
  ['lookalike MCP prefix cannot open Poll', [[M('mcp__serena_fake__find_symbol', 'edge3', 'a'), T0, 'allow'], [P('edge3'), T0 + 100, 'deny']]],
  ['untracked MCP server cannot open Poll', [[M('mcp__github__get_issue', 'edge4', 'a'), T0, 'allow'], [P('edge4'), T0 + 100, 'deny']]],
  ['MCP result cannot cross agent identity', [[A(M('mcp__serena__find_symbol', 'edge5', 'a'), 'agentA'), T0, 'allow'], [A(P('edge5'), 'agentB'), T0 + 100, 'deny']]],
  ['MCP result cannot cross transcript identity', [[Object.assign(M('mcp__serena__find_symbol', 'edge6', 'a'), {transcript_path: 'first'}), T0, 'allow'], [Object.assign(P('edge6'), {transcript_path: 'second'}), T0 + 100, 'deny']]],
  ['a stale MCP start cannot hold Poll open beyond 15 minutes (issue #34: was 2 hours)', [[M('mcp__gitea__get_issue', 'edge7', 'a'), T0, 'allow'], [P('edge7'), T0 + MAX + 1, 'deny']]],
  ['an MCP call without a session ID cannot open Poll', [[M('mcp__serena__find_symbol', '', 'a'), T0, 'allow'], [P('edge8'), T0 + 100, 'deny']]],
  // Issue #35: a status read of a Synapse durable job is a Poll of the job it names. It is a wait only after this caller received
  // that job's end. A job this caller has no record of passes (fail open).
  ['synapse job: start, then status', [[JC('start', 'sj1'), T0, 'allow'], [JR('start', 'sj1', 'running'), T0 + 200, 'allow'], [JC('status', 'sj1'), T0 + 10000, 'allow']]],
  ['synapse job: three status reads while it runs', [[JC('start', 'sj2'), T0, 'allow'], [JR('start', 'sj2', 'running'), T0 + 200, 'allow'], [JC('status', 'sj2'), T0 + 10000, 'allow'], [JR('status', 'sj2', 'running'), T0 + 10100, 'allow'], [JC('status', 'sj2'), T0 + 20000, 'allow'], [JR('status', 'sj2', 'running'), T0 + 20100, 'allow'], [JC('status', 'sj2'), T0 + 30000, 'allow']]],
  ['synapse job: a status read after the finished reply is a wait', [[JC('start', 'sj3'), T0, 'allow'], [JR('start', 'sj3', 'running'), T0 + 200, 'allow'], [JC('status', 'sj3'), T0 + 10000, 'allow'], [JR('status', 'sj3', 'ok'), T0 + 10100, 'allow'], [JC('status', 'sj3'), T0 + 20000, 'deny']]],
  ['synapse job: a status read of an unknown job passes (fail open)', [[JC('status', 'sj4'), T0, 'allow']]],
  ["synapse job: another caller's job is unknown to it, and passes until that caller saw it end", [[JC('start', 'sj5'), T0, 'allow'], [JR('start', 'sj5', 'running'), T0 + 200, 'allow'], [JC('status', 'sj5-other'), T0 + 10000, 'allow'], [JR('status', 'sj5-other', 'ok'), T0 + 10100, 'allow'], [JC('status', 'sj5-other'), T0 + 20000, 'deny'], [JC('status', 'sj5'), T0 + 20100, 'allow']]],
  ['synapse job: job A ended, job B running: a status read of A is a wait and of B is allowed', [[JC('start', 'sj6', 0, 0, 'jA'), T0, 'allow'], [JR('start', 'sj6', 'running', 'jA'), T0 + 200, 'allow'], [JC('start', 'sj6', 0, 0, 'jB'), T0 + 300, 'allow'], [JR('start', 'sj6', 'running', 'jB'), T0 + 400, 'allow'], [JR('status', 'sj6', 'ok', 'jA'), T0 + 10000, 'allow'], [JC('status', 'sj6', 0, 0, 'jA'), T0 + 10100, 'deny'], [JC('status', 'sj6', 0, 0, 'jB'), T0 + 10200, 'allow']]],
  ['PostToolUse of another tool changes nothing', [[{hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: 'q34', tool_input: {command: 'ls'}, tool_response: 'x'}, T0, 'allow'], [P('q34'), T0 + 500, 'deny']]],
  // Issue 83 (2026-12-19): pauses split over several calls of one caller add up while the calls follow each other (15 s at most between one pause's end and the next call).
  ['3 REPL sleep(25000) calls back to back: the second already reaches 30 s', [[R('await sleep(25000)', 'p1', 'a'), T0, 'allow'], [R('await sleep(25000)', 'p1', 'b'), T0, 'deny'], [R('await sleep(25000)', 'p1', 'c'), T0, 'deny']]],
  ['3 Bash sleep 25 calls back to back: the second already reaches 30 s', [[SS('Bash', 'sleep 25', 'p2'), T0, 'allow'], [SS('Bash', 'sleep 25', 'p2'), T0, 'deny'], [SS('Bash', 'sleep 25', 'p2'), T0, 'deny']]],
  ['sleep 25 / git status / sleep 25 / git status / sleep 25: every later sleep is denied (calls spaced like real ones)', [[SS('Bash', 'sleep 25', 'p3'), T0, 'allow'], [SS('Bash', 'git status', 'p3'), T0 + 26000, 'allow'], [SS('Bash', 'sleep 25', 'p3'), T0 + 27000, 'deny'], [SS('Bash', 'git status', 'p3'), T0 + 28000, 'allow'], [SS('Bash', 'sleep 25', 'p3'), T0 + 29000, 'deny']]],
  ['5 sleeps of 10 s across REPL, Bash and PowerShell back to back: the third reaches 30 s', [[R('await sleep(10000)', 'p4', 'a'), T0, 'allow'], [SS('Bash', 'sleep 10', 'p4'), T0, 'allow'], [SS('PowerShell', 'Start-Sleep 10', 'p4'), T0, 'deny'], [R('await sleep(10000)', 'p4', 'b'), T0, 'deny'], [SS('Bash', 'sleep 10', 'p4'), T0, 'deny']]],
  ['3 sleeps of 10 s, each starting 1 s after the one before ended: the third reaches 30 s', [[R('await sleep(10000)', 'p5', 'a'), T0, 'allow'], [SS('Bash', 'sleep 10', 'p5'), T0 + 11000, 'allow'], [SS('PowerShell', 'Start-Sleep 10', 'p5'), T0 + 22000, 'deny']]],
  ['two sleeps of 10 s with 60 s between the end of the first and the start of the second do not add up', [[R('await sleep(10000)', 'p6', 'a'), T0, 'allow'], [SS('Bash', 'sleep 10', 'p6'), T0 + 70000, 'allow']]],
  ['the chain holds when the next call starts exactly 15 s after the pause ended', [[SS('Bash', 'sleep 20', 'p7'), T0, 'allow'], [SS('Bash', 'sleep 20', 'p7'), T0 + 35000, 'deny']]],
  ['the chain is broken when the next call starts 15.001 s after the pause ended', [[SS('Bash', 'sleep 20', 'p8'), T0, 'allow'], [SS('Bash', 'sleep 20', 'p8'), T0 + 35001, 'allow']]],
  ['the sum stops at the limit: 25 s then 4 s is 29 s, then 1 s more is 30 s', [[SS('Bash', 'sleep 25', 'p9'), T0, 'allow'], [SS('Bash', 'sleep 4', 'p9'), T0, 'allow'], [SS('Bash', 'sleep 1', 'p9'), T0, 'deny']]],
  ['another session does not add', [[R('await sleep(25000)', 'p10', 'a'), T0, 'allow'], [R('await sleep(25000)', 'p10other', 'a'), T0, 'allow']]],
  ['another agent in the same session does not add', [[R('await sleep(25000)', 'p11', 'a'), T0, 'allow'], [A(R('await sleep(25000)', 'p11', 'b'), 'agP'), T0, 'allow']]],
  ['two sleeps of 5 s are 10 s', [[SS('Bash', 'sleep 5', 'p12'), T0, 'allow'], [SS('Bash', 'sleep 5', 'p12'), T0, 'allow']]],
  ['pauses of background jobs do not add up', [[SS('Bash', 'sleep 25', 'p13', true), T0, 'allow'], [SS('Bash', 'sleep 25', 'p13', true), T0, 'allow'], [SS('Bash', 'sleep 25', 'p13'), T0, 'allow']]],
  ['a denied pause is not filed', [[SS('Bash', 'sleep 60', 'p14'), T0, 'deny'], [SS('Bash', 'sleep 25', 'p14'), T0, 'allow']]],
  ['a pause that ended long ago does not count: 25 s, then 25 s two minutes later', [[R('await sleep(25000)', 'p15', 'a'), T0, 'allow'], [R('await sleep(25000)', 'p15', 'b'), T0 + 145000, 'allow']]],
  ['filed pauses do not change a Poll: the script ended and a Poll reply collected its end, a later Poll is a wait (issue #117)', [[R('await sleep(5000)', 'p16', 'a'), T0, 'allow'], [P('p16'), T0 + 500, 'allow'], [RP('p16', 'a'), T0 + 9000, 'allow'], [PP('p16', {content: SETTLED}), T0 + 9500, 'allow'], [P('p16'), T0 + 15000, 'deny']]],
  // Issue #118 (2026-12-20): the pauses of the day before count. Every case files its first pause in the last seconds of 2027-01-15 (UTC).
  ['pause chain across UTC midnight: 20 s that ends at 00:00:00, then 25 s with no gap, is 45 s', [[SS('Bash', 'sleep 20', 'pm1'), MIDNIGHT - 20000, 'allow'], [SS('Bash', 'sleep 25', 'pm1'), MIDNIGHT, 'deny']]],
  ['pause chain across UTC midnight: the next call starting exactly 15 s after the pause ended still chains', [[SS('Bash', 'sleep 20', 'pm2'), MIDNIGHT - 20000, 'allow'], [SS('Bash', 'sleep 25', 'pm2'), MIDNIGHT + 15000, 'deny']]],
  ['pause chain across UTC midnight: a gap of 20 s breaks the chain', [[SS('Bash', 'sleep 20', 'pm3'), MIDNIGHT - 20000, 'allow'], [SS('Bash', 'sleep 25', 'pm3'), MIDNIGHT + 20000, 'allow']]],
  ['pause chain across UTC midnight: three pauses of 10 s, one before midnight and two after it, reach 30 s', [[SS('Bash', 'sleep 10', 'pm4'), MIDNIGHT - 10000, 'allow'], [SS('Bash', 'sleep 10', 'pm4'), MIDNIGHT, 'allow'], [SS('Bash', 'sleep 10', 'pm4'), MIDNIGHT + 10000, 'deny']]],
  // Issue #164 (2026-12-20): a shell pause inside a REPL script is counted at the REPL step and again at its inner shell step
  // when REPL calls are checked back to back. All steps of one chain are at T0 (back to back).
  ['#164 3 REPL calls of a 9 s shell pause, checked back to back, then their 3 Bash steps: all allowed (27 s)', [[RSH('r1', 9, 'h1', 'a'), T0, 'allow'], [RSH('r2', 9, 'h1', 'b'), T0, 'allow'], [RSH('r3', 9, 'h1', 'c'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'h1'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'h1'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'h1'), T0, 'allow']]],
  ['#164 2 REPL calls of a 12 s shell pause, then their 2 Bash steps: all allowed (24 s)', [[RSH('r1', 12, 'h2', 'a'), T0, 'allow'], [RSH('r2', 12, 'h2', 'b'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 12', 'h2'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 12', 'h2'), T0, 'allow']]],
  ['#164 4 REPL calls of a 9 s shell pause: the fourth REPL is denied (36 s)', [[RSH('r1', 9, 'h3', 'a'), T0, 'allow'], [RSH('r2', 9, 'h3', 'b'), T0, 'allow'], [RSH('r3', 9, 'h3', 'c'), T0, 'allow'], [RSH('r4', 9, 'h3', 'd'), T0, 'deny']]],
  ['#164 a REPL with a 9 s shell pause, its Bash step, then a separate Bash sleep 25 in the same chain: the sleep 25 is denied (34 s)', [[RSH('r1', 9, 'h4', 'a'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'h4'), T0, 'allow'], [SS('Bash', 'sleep 25', 'h4'), T0, 'deny']]],
  ['#164 one REPL with a 30 s shell pause: denied at the REPL step', [[RSH('r1', 30, 'h5', 'a'), T0, 'deny']]],
  // Issue #164 round 2 (2026-12-20): the same rule when the REPL command interpolates a value the reader cannot resolve (${R18}).
  ['#164 r2 live order, 9 s with ${R18}: REPL a, Bash a, REPL b, REPL c, Bash b, Bash c: all allowed (27 s)', [[RSI('r1', 9, 'i1', 'a'), T0, 'allow'], [BSI(9, 'i1'), T0, 'allow'], [RSI('r2', 9, 'i1', 'b'), T0, 'allow'], [RSI('r3', 9, 'i1', 'c'), T0, 'allow'], [BSI(9, 'i1'), T0, 'allow'], [BSI(9, 'i1'), T0, 'allow']]],
  ['#164 r2 3 REPL steps with ${R18} first, then their 3 Bash steps: all allowed (27 s)', [[RSI('r1', 9, 'i2', 'a'), T0, 'allow'], [RSI('r2', 9, 'i2', 'b'), T0, 'allow'], [RSI('r3', 9, 'i2', 'c'), T0, 'allow'], [BSI(9, 'i2'), T0, 'allow'], [BSI(9, 'i2'), T0, 'allow'], [BSI(9, 'i2'), T0, 'allow']]],
  ['#164 r2 2 REPL calls of a 12 s pause with ${R18}, then their 2 Bash steps: all allowed (24 s)', [[RSI('r1', 12, 'i3', 'a'), T0, 'allow'], [RSI('r2', 12, 'i3', 'b'), T0, 'allow'], [BSI(12, 'i3'), T0, 'allow'], [BSI(12, 'i3'), T0, 'allow']]],
  ['#164 r2 .cwd().timeout(60000).nothrow() chain with ${R18}: 3 REPL calls, 3 Bash steps: all allowed (27 s)', [[RSI('r1', 9, 'i4', 'a', '.cwd(R18).timeout(60000).nothrow()'), T0, 'allow'], [RSI('r2', 9, 'i4', 'b', '.cwd(R18).timeout(60000).nothrow()'), T0, 'allow'], [RSI('r3', 9, 'i4', 'c', '.cwd(R18).timeout(60000).nothrow()'), T0, 'allow'], [BSI(9, 'i4'), T0, 'allow'], [BSI(9, 'i4'), T0, 'allow'], [BSI(9, 'i4'), T0, 'allow']]],
  ['#164 r2 .timeout(5000) caps the REPL pause at 5 s, the Bash step still runs sleep 9: 3 REPL calls, 3 Bash steps: all allowed (15 s)', [[RSI('r1', 9, 'i5', 'a', '.timeout(5000)'), T0, 'allow'], [RSI('r2', 9, 'i5', 'b', '.timeout(5000)'), T0, 'allow'], [RSI('r3', 9, 'i5', 'c', '.timeout(5000)'), T0, 'allow'], [BSI(9, 'i5'), T0, 'allow'], [BSI(9, 'i5'), T0, 'allow'], [BSI(9, 'i5'), T0, 'allow']]],
  ['#164 r2 $(command, ms) string form: 3 REPL calls, 3 Bash steps: all allowed (27 s)', [[R('const r1 = await $(' + B + GIT_I + '9' + B + ', 20000); r1.stdout', 'i6', 'a'), T0, 'allow'], [R('const r2 = await $(' + B + GIT_I + '9' + B + ', 20000); r2.stdout', 'i6', 'b'), T0, 'allow'], [R('const r3 = await $(' + B + GIT_I + '9' + B + ', 20000); r3.stdout', 'i6', 'c'), T0, 'allow'], [BSI(9, 'i6'), T0, 'allow'], [BSI(9, 'i6'), T0, 'allow'], [BSI(9, 'i6'), T0, 'allow']]],
  ['#164 r2 $(command, ms) with a literal string, no interpolation: 3 REPL calls, 3 Bash steps: all allowed (27 s)', [[R("const r1 = await $('git rev-parse --short HEAD; sleep 9', 20000); r1.stdout", 'i7', 'a'), T0, 'allow'], [R("const r2 = await $('git rev-parse --short HEAD; sleep 9', 20000); r2.stdout", 'i7', 'b'), T0, 'allow'], [R("const r3 = await $('git rev-parse --short HEAD; sleep 9', 20000); r3.stdout", 'i7', 'c'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'i7'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'i7'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'i7'), T0, 'allow']]],
  ['#164 r2 PowerShell tool called from a REPL script with an interpolated path: 3 REPL calls, 3 PowerShell steps: all allowed (27 s)', [[RTI('PowerShell', 'Get-Item ${P}; Start-Sleep 9', 'i8', 'a'), T0, 'allow'], [RTI('PowerShell', 'Get-Item ${P}; Start-Sleep 9', 'i8', 'b'), T0, 'allow'], [RTI('PowerShell', 'Get-Item ${P}; Start-Sleep 9', 'i8', 'c'), T0, 'allow'], [SS('PowerShell', 'Get-Item C:/Users/Adam/wait-guard; Start-Sleep 9', 'i8'), T0, 'allow'], [SS('PowerShell', 'Get-Item C:/Users/Adam/wait-guard; Start-Sleep 9', 'i8'), T0, 'allow'], [SS('PowerShell', 'Get-Item C:/Users/Adam/wait-guard; Start-Sleep 9', 'i8'), T0, 'allow']]],
  ['#164 r2 Serena shell tool called from a REPL script with an interpolated path: 3 REPL calls, 3 Serena steps: all allowed (27 s)', [[RTI('mcp__serena__execute_shell_command', 'git -C ${R18} status; sleep 9', 'i9', 'a'), T0, 'allow'], [RTI('mcp__serena__execute_shell_command', 'git -C ${R18} status; sleep 9', 'i9', 'b'), T0, 'allow'], [RTI('mcp__serena__execute_shell_command', 'git -C ${R18} status; sleep 9', 'i9', 'c'), T0, 'allow'], [SS('mcp__serena__execute_shell_command', 'git -C C:/Users/Adam/wait-guard status; sleep 9', 'i9'), T0, 'allow'], [SS('mcp__serena__execute_shell_command', 'git -C C:/Users/Adam/wait-guard status; sleep 9', 'i9'), T0, 'allow'], [SS('mcp__serena__execute_shell_command', 'git -C C:/Users/Adam/wait-guard status; sleep 9', 'i9'), T0, 'allow']]],
  ['#164 r2 4 REPL calls of a 9 s pause with ${R18}: the fourth REPL is denied (36 s)', [[RSI('r1', 9, 'i10', 'a'), T0, 'allow'], [RSI('r2', 9, 'i10', 'b'), T0, 'allow'], [RSI('r3', 9, 'i10', 'c'), T0, 'allow'], [RSI('r4', 9, 'i10', 'd'), T0, 'deny']]],
  ['#164 r2 a REPL with a 9 s pause with ${R18}, its Bash step, then a separate Bash sleep 25: the sleep 25 is denied (34 s)', [[RSI('r1', 9, 'i11', 'a'), T0, 'allow'], [BSI(9, 'i11'), T0, 'allow'], [SS('Bash', 'sleep 25', 'i11'), T0, 'deny']]],
  ['#164 r2 the separate Bash sleep 25 comes before the announced Bash step: the sleep 25 is denied (34 s)', [[RSI('r1', 9, 'i12', 'a'), T0, 'allow'], [SS('Bash', 'sleep 25', 'i12'), T0, 'deny']]],
  ['#164 r2 one REPL with a 30 s pause with ${R18}: denied at the REPL step', [[RSI('r1', 30, 'i13', 'a'), T0, 'deny']]],
  ['#164 r2 one announcement is used by one Bash step only: REPL 9 s, then four Bash steps of 9 s: the fourth is denied (36 s)', [[RSI('r1', 9, 'i14', 'a'), T0, 'allow'], [BSI(9, 'i14'), T0, 'allow'], [BSI(9, 'i14'), T0, 'allow'], [BSI(9, 'i14'), T0, 'allow'], [BSI(9, 'i14'), T0, 'deny']]],
  ['#164 r2 one announcement is used by one Bash step only, no interpolation: REPL 9 s, then four Bash steps of 9 s: the fourth is denied (36 s)', [[RSH('r1', 9, 'i14b', 'a'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'i14b'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'i14b'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'i14b'), T0, 'allow'], [SS('Bash', 'git rev-parse --short HEAD; sleep 9', 'i14b'), T0, 'deny']]],
  ['#164 r2 a Bash step of another length is not the announced step: REPL 9 s, Bash sleep 12 counts in full (21 s), a second one is denied (33 s)', [[RSI('r1', 9, 'i15', 'a'), T0, 'allow'], [BSI(12, 'i15'), T0, 'allow'], [BSI(12, 'i15'), T0, 'deny']]],
  ['#164 r2 a Bash step with no REPL before it counts in full: two of 20 s are 40 s', [[BSI(20, 'i16'), T0, 'allow'], [BSI(20, 'i16'), T0, 'deny']]],
  ['#164 r2 the announced step of another caller is not used: REPL 25 s in one session, a Bash sleep 25 in another and one more in the first', [[RSI('r1', 25, 'i17', 'a'), T0, 'allow'], [BSI(25, 'i17b'), T0, 'allow'], [BSI(25, 'i17b'), T0, 'deny']]],
  // Issue #164 round 3 (2026-12-20): consumed shell steps keep the real end of their pause, so the chain does not break while the pauses still run back to back.
  ['#164 r3 live clock: 3 REPL steps checked in one reply, shell steps one after another, a 4th REPL step 8.9 s after the last pause ended: denied (36 s)', [...LIVE3('k1'), [RSI('r4', 9, 'k1', 'd'), T0 + 38837, 'deny']]],
  ['#164 r3 live clock: the 4th call is a direct unannounced sleep 9: denied (36 s)', [...LIVE3('k2'), [SS('Bash', 'sleep 9', 'k2'), T0 + 38837, 'deny']]],
  ['#164 r3 live clock: the 4th call starts exactly 15 s after the last pause ended: still chained, denied', [...LIVE3('k3'), [RSI('r4', 9, 'k3', 'd'), LIVE3_END + 15000, 'deny']]],
  ['#164 r3 live clock: the 4th call starts 15.001 s after the last pause ended: a new chain, allowed', [...LIVE3('k4'), [RSI('r4', 9, 'k4', 'd'), LIVE3_END + 15001, 'allow']]],
  ['#164 r3 realistic clock, next REPL step 11 s after the previous started: 3 x 9 s all allowed (27 s)', PAIRS(9, 3, 11000, 'k5')],
  ['#164 r3 realistic clock, next REPL step 11 s after the previous started: the fourth 9 s REPL step is denied (36 s)', [...PAIRS(9, 3, 11000, 'k6'), [RSI('r4', 9, 'k6', 'd'), T0 + 33000, 'deny']]],
  ['#164 r3 realistic clock, next REPL step 17 s after the previous started: the fourth 9 s REPL step is denied (36 s)', [...PAIRS(9, 3, 17000, 'k7'), [RSI('r4', 9, 'k7', 'd'), T0 + 51000, 'deny']]],
  ['#164 r3 realistic clock: 2 x 25 s, the second REPL step 27 s after the first started: denied (50 s)', [...PAIRS(25, 1, 0, 'k8'), [RSI('r2', 25, 'k8', 'b'), T0 + 27000, 'deny']]],
  ['#164 r3 realistic clock: 2 x 25 s, the second REPL step 33 s after the first started: denied (50 s)', [...PAIRS(25, 1, 0, 'k9'), [RSI('r2', 25, 'k9', 'b'), T0 + 33000, 'deny']]],
  ['#164 r3 realistic clock: 9 s x 3 then a direct unannounced sleep 9: denied (36 s)', [...PAIRS(9, 3, 11000, 'k10'), [SS('Bash', 'sleep 9', 'k10'), T0 + 33000, 'deny']]],
  ['#164 r3 realistic clock: 20 s, then a REPL step 16 s after its pause ended: a new chain, allowed', [...PAIRS(20, 1, 0, 'k11'), [RSI('r2', 20, 'k11', 'b'), T0 + 36000, 'allow']]],
  ['#164 r3 realistic clock: 20 s, then a REPL step 15 s after its pause ended: still chained, denied (40 s)', [...PAIRS(20, 1, 0, 'k12'), [RSI('r2', 20, 'k12', 'b'), T0 + 35000, 'deny']]],
];
// Speed: none of these may take the hook near its 10 s limit (round 4: 27.7 s, 7.5 s).
const timed = [
  ['a 100,000-digit sleep argument answers within 3 s', S('Bash', 'sleep ' + '9'.repeat(100000) + 'x'), 3000],
  ['a 700 KB Poll reply answers within 3 s', PP('q90', {content: '<event '.repeat(100000)}), 3000],
  ['a 700 KB Poll reply of settled events answers within 3 s', PP('q92', {content: '<event kind="repl-eval" eval="1" status="settled">'.repeat(14000)}), 3000],
  ['a 400 KB script answers within 3 s', R('log(1);\n'.repeat(50000), 'q91', 'big'), 3000],
  ['a 300 KB shell command answers within 3 s', S('Bash', 'echo a; '.repeat(40000)), 3000],
];
let fail = 0, n = 0;
{
  const g = run(prompt('105d'), T0);
  const ok = g.code === 0 && g.out === '' && g.err === '';
  n++;
  if (!ok) fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + '#105 prompt exits silently');
}
// Pauses of one caller add up across calls (issue 83), so every single case is a caller of its own.
const alone = (input, k) => input.session_id === 't' ? Object.assign({}, input, {session_id: 'single' + k}) : input;
for (const [name, input, want] of cases) { n++; const g = run(alone(input, n)); const ok = g.d === want && g.code === 0; if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + ' -> ' + g.d + (ok ? '' : ' (want ' + want + ')' + (g.err ? ' ' + g.err.slice(0, 160) : ''))); }
for (const [name, steps] of sequences) { n++; const got = steps.map(([inp, at]) => run(inp, at)); const ok = got.every((g, k) => g.d === steps[k][2] && g.code === 0); if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + ' -> ' + got.map(g => g.d).join(',') + (ok ? '' : ' (want ' + steps.map(s => s[2]).join(',') + ')')); }
// #121: REPL globals and destructured shell tools follow the same policy as tools.Bash.
for (const [code, want] of [
  ["await Bash({command: 'sleep 60'})", 'deny'],
  ["await PowerShell({command: 'Start-Sleep 60'})", 'deny'],
  ["const { Bash: b } = tools; await b({command: 'sleep 60'})", 'deny'],
  ["const { Bash } = tools; await Bash({command: 'sleep 60'})", 'deny'],
  ["await Bash({command: 'git status'})", 'allow'],
  ["function Bash(x){return x}; Bash({command:'sleep 60'})", 'allow'],
  ["const Bash = x => x; await Bash({command:'sleep 60'})", 'allow'],
]) {
  const g = run(alone(R(code), ++n));
  const ok = g.code === 0 && g.d === want && (want === 'allow' || g.reason.includes('[station: LongPause]'));
  if (!ok) fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + code + ' -> ' + g.d + (ok ? '' : ' ' + g.reason));
}

// The reason of a deny by the sum names the station, the running total and the number of calls.
for (const [name, sid, commands, want] of [
  ['sum deny reason: two pauses of 25 s', 'why1', ['sleep 25', 'sleep 25'], '[station: LongPause] pauses add up to 50 s across 2 calls'],
  ['sum deny reason: three pauses of 10 s', 'why2', ['sleep 10', 'sleep 10', 'sleep 10'], '[station: LongPause] pauses add up to 30 s across 3 calls'],
]) { n++; const got = commands.map(c => run(SS('Bash', c, sid), T0)); const last = got[got.length - 1]; const ok = got.slice(0, -1).every(g => g.d === 'allow') && last.d === 'deny' && last.reason.includes(want) && last.code === 0; if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + ' -> ' + last.d + (ok ? '' : ' (want "' + want + '", got "' + last.reason.slice(-90) + '")')); }
for (const [name, input, limit, want = 'allow'] of timed) { n++; const t = Date.now(); const g = run(input); const ms = Date.now() - t; const ok = g.d === want && g.code === 0 && ms < limit; if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + ' -> ' + g.d + ' in ' + ms + ' ms'); }
// Several hook processes at the same instant (an agent sends several REPL calls in one reply): no start and no end may be lost.
const par = (inputs, at) => Promise.all(inputs.map(inp => new Promise(res => { const p = spawn(process.execPath, [HOOK], {env: Object.assign({}, process.env, {WAIT_GUARD_STATE_DIR: DIR, WAIT_GUARD_NOW: String(at)})}); p.on('close', res); p.stdin.end(JSON.stringify(inp)); })));
let wrong = 0;
for (let k = 0; k < 10; k++) {
  const sid = 'par' + k; const ids = [1, 2, 3, 4, 5, 6, 7, 8].map(i => 'c' + i);
  await par(ids.map(id => R('log(1)', sid, id)), T0);
  await par(ids.slice(0, 7).map(id => RP(sid, id)), T0 + 1000);
  const a = run(P(sid), T0 + 2000).d; run(RP(sid, 'c8'), T0 + 3000); run(PP(sid, {content: SETTLED}), T0 + 3500); const b = run(P(sid), T0 + 4000).d;
  if (a !== 'allow' || b !== 'deny') wrong++;
}
n++; if (wrong) fail++; console.log((wrong ? 'FAIL ' : 'PASS ') + 'eight scripts start at the same instant, seven end at the same instant: nothing lost (10 rounds)' + (wrong ? ' -> ' + wrong + ' rounds wrong' : ''));
console.log(fail ? fail + ' FAILED of ' + n : 'all ' + n + ' passed');
process.exit(fail ? 1 : 0);
