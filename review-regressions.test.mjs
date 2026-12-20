// Synthetic events only: none of the command or script text below is executed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './src/HookEvent.mjs';

const root = new URL('.', import.meta.url);
const hook = new URL('wait-guard.mjs', root);
const now = 1800000000000;
function call(dir, event, at = now, args = []) {
  const result = spawnSync(process.execPath, [fileURLToPath(hook), ...args], {
    input: JSON.stringify(event), encoding: 'utf8',
    env: { ...process.env, WAIT_GUARD_STATE_DIR: dir, WAIT_GUARD_NOW: String(at) },
  });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  return result.stdout ? JSON.parse(result.stdout) : undefined;
}
const state = () => mkdtempSync(join(tmpdir(), 'wg-review-'));
const pre = (tool_name, tool_input, extra = {}) => ({
  hook_event_name: 'PreToolUse', tool_name, tool_input, session_id: 'review', ...extra,
});

const watchdog = fileURLToPath(new URL('tests/fixtures/cdp-run4w.cjs', root)).replaceAll('\\', '/');
const checker = 'node "' + watchdog + '" run-combo.steps.json incident.log';
const shellScript = command => 'await $' + String.fromCharCode(96) + command + String.fromCharCode(96);

test('#176 real checker watchdog passes through shell hook', () => {
  assert.equal(call(state(), pre('Bash', { command: checker })), undefined);
});

test('#176 real checker passes through REPL after 25 s of real pauses', () => {
  const dir = state();
  let at = now;
  for (const ms of [5000, 8000, 12000]) {
    assert.equal(call(dir, pre('REPL', { code: 'await sleep(' + ms + ')' }), at), undefined);
    at += ms;
  }
  assert.equal(call(dir, pre('REPL', { code: shellScript(checker) }), at), undefined);
  assert.equal(call(dir, pre('Bash', { command: checker }), at), undefined);
  const reason = call(dir, pre('REPL', { code: 'await sleep(6000)' }), at).hookSpecificOutput.permissionDecisionReason;
  assert.match(reason, /LongPause.*pauses add up to 31 s across 4 calls/);
});

test('#176 real long shell and file pauses remain blocked', () => {
  const dir = state();
  const file = join(dir, 'real-sleep.mjs');
  writeFileSync(file, 'await new Promise(resolve => setTimeout(resolve, 60000));');
  for (const command of ['sleep 45', 'node "' + file.replaceAll('\\', '/') + '"']) {
    const reason = call(dir, pre('Bash', { command })).hookSpecificOutput.permissionDecisionReason;
    assert.match(reason, /LongPause.*combined pauses reach the limit/);
  }
});

test('#176 watchdog does not excuse a real pause in the same file', () => {
  const dir = state();
  const file = join(dir, 'watchdog-sleep.mjs');
  writeFileSync(file, 'setTimeout(() => { process.exit(3); }, 110000);\n' +
    'await new Promise(resolve => setTimeout(resolve, 60000));');
  const reason = call(dir, pre('Bash', { command: 'node "' + file.replaceAll('\\', '/') + '"' })).hookSpecificOutput.permissionDecisionReason;
  assert.match(reason, /LongPause/);
});

test('#176 ordinary timers, conditional exits and callback pauses remain blocked', () => {
  for (const code of [
    'setTimeout(run, 60000);',
    'setTimeout(() => { console.log("process.exit(3)"); }, 60000);',
    'setTimeout(() => { if (false) process.exit(3); }, 60000);',
    'setTimeout(() => { sleep(60000); process.exit(3); }, 110000);',
  ]) {
    const command = 'node -e ' + JSON.stringify(code);
    const reason = call(state(), pre('Bash', { command })).hookSpecificOutput.permissionDecisionReason;
    assert.match(reason, /LongPause/, code);
  }
});

test('#174 unary plus short pause passes like an unsigned pause', () => {
  for (const code of ['await sleep(2000)', 'await sleep(+2000)']) {
    assert.equal(call(state(), pre('REPL', { code })), undefined, code);
  }
});

test('#174 unary plus long pause is blocked by LongPause like an unsigned pause', () => {
  for (const code of ['await sleep(60000)', 'await sleep(+60000)']) {
    const output = call(state(), pre('REPL', { code })).hookSpecificOutput;
    assert.equal(output.permissionDecision, 'deny', code);
    assert.match(output.permissionDecisionReason, /LongPause/, code);
  }
});

test('#173 Poll explains tracking limits after REPL launches five agents', () => {
  const dir = state();
  const event = pre('REPL', { code: 'await Promise.all([1,2,3,4,5].map(i => tools.Agent({prompt: String(i), run_in_background: true})))' }, { tool_use_id: 'launch' });
  assert.equal(call(dir, event), undefined);
  call(dir, { ...event, hook_event_name: 'PostToolUse', tool_response: Array.from({ length: 5 }, () => ({ status: 'async_launched' })) }, now + 100);
  call(dir, { hook_event_name: 'PostToolUse', tool_name: 'Poll', session_id: 'review', tool_response: '(no pending events)' }, now + 200);
  const reason = call(dir, pre('Poll', {}), now + 4000).hookSpecificOutput.permissionDecisionReason;
  assert.match(reason, /PollWithNothingRunning/);
  assert.match(reason, /cannot establish/);
  assert.match(reason, /agents.*end the turn/i);
});

test('#173 direct Agent calls are untracked and receive honest Poll guidance', () => {
  const dir = state();
  call(dir, pre('Agent', { prompt: 'work', run_in_background: true }));
  const reason = call(dir, pre('Poll', {}), now + 4000).hookSpecificOutput.permissionDecisionReason;
  assert.match(reason, /cannot establish/);
});

const installation = readFileSync(new URL('docs/INSTALLATION.md', root), 'utf8');
const claude = JSON.parse(/```json\s*([\s\S]*?)```/.exec(installation)[1]).hooks;
test('#138 documented Claude matchers cover all configured doors and Poll delivery', () => {
  const names = [config.pollTool, config.scriptTool, ...config.shellTools, ...Object.keys(config.doors), ...config.pollSources.map(prefix => prefix + 'example')];
  for (const phase of ['PreToolUse', ...config.endEvents]) {
    for (const name of names) assert.ok(claude[phase].some(entry => new RegExp('^(?:' + entry.matcher + ')$').test(name)), phase + ': ' + name);
  }
  assert.ok(claude[config.promptEvent]?.length);
});

test('#105 prompt emits empty output, resets only its session; Codex stays stateless', () => {
  const dir = state();
  const pause = pre('Bash', { command: 'sleep 25' });
  assert.equal(call(dir, pause), undefined);
  assert.equal(call(dir, { ...pause, session_id: 'other' }), undefined);
  assert.equal(call(dir, { hook_event_name: config.promptEvent, session_id: 'review' }, now + 25000), undefined);
  assert.equal(call(dir, pause, now + 30000), undefined);
  assert.equal(call(dir, { ...pause, session_id: 'other' }, now + 30000).hookSpecificOutput.permissionDecision, 'deny');
  const codexDir = state();
  assert.equal(call(codexDir, pause, now, ['--codex']), undefined);
  assert.equal(call(codexDir, pause, now + 30000, ['--codex']), undefined);
  assert.equal(call(codexDir, { hook_event_name: config.promptEvent, session_id: 'review' }, now, ['--codex']), undefined);
  assert.deepEqual(readdirSync(codexDir), []);
});

test('ordinary sleep help and version queries pass without hiding a real pause', () => {
  for (const command of ['sleep --help', 'sleep --version', 'sleep 60 --help', 'busybox sleep --help', 'timeout 60 sleep --help']) {
    assert.equal(call(state(), pre('Bash', { command })), undefined, command);
  }
  for (const command of ['sleep 60; sleep --help', 'sleep --help; sleep 60']) {
    assert.equal(call(state(), pre('Bash', { command })).hookSpecificOutput.permissionDecision, 'deny', command);
  }
});
