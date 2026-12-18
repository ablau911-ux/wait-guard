// harness.mjs: shared helpers for the wait-guard break tests (2026-12-18). Tests run the hook as a child process with a private
// temp state folder and a fake clock; they never touch the real state or settings. The hook under test is ../wait-guard.mjs, or the file named in WAIT_GUARD_HOOK.
// Use in a test file:
//   import { pre, post, call, callMany, newDir, T0, expect, question, done } from './harness.mjs';
//   expect('name', 'silent_lie', 'high', call(pre('Bash', {command: 'sleep 60'})).decision, 'deny', 'why deny is right');
//   done('area-name');   // prints the summary and a RESULT json line; exit code 1 when a break was found
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
export const HOOK = process.env.WAIT_GUARD_HOOK || fileURLToPath(new URL('../wait-guard.mjs', import.meta.url));
export const T0 = 1800000000000;
export const newDir = () => mkdtempSync(join(tmpdir(), 'wg-break-'));
const shared = newDir();
let seq = 0;
/** A hook input. extra: session_id, agent_id, transcript_path, tool_use_id, tool_response, anything else. */
export const pre = (tool, tool_input = {}, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: tool, session_id: 's' + (++seq), tool_input, ...extra });
export const post = (tool, extra = {}, event = 'PostToolUse') => ({ hook_event_name: event, tool_name: tool, tool_input: {}, tool_response: { result: 'ok' }, ...extra });
function read(r, started) {
  let decision = 'allow', reason = '', validJson = true; const out = (r.stdout || '').trim();
  if (out) { try { const j = JSON.parse(out); decision = j?.hookSpecificOutput?.permissionDecision || 'allow'; reason = j?.hookSpecificOutput?.permissionDecisionReason || ''; } catch { validJson = false; decision = 'bad-json'; } }
  return { decision, reason, code: r.status, signal: r.signal || null, stdout: out, stderr: (r.stderr || '').trim(), validJson, ms: Date.now() - started, timedOut: !!(r.error && r.error.code === 'ETIMEDOUT') };
}
/** Runs the hook once. input: an object (sent as JSON) or a raw string/Buffer (sent as is). opts: { now, dir, timeoutMs, env }. */
export function call(input, opts = {}) {
  const started = Date.now();
  const r = spawnSync(process.execPath, [HOOK], { input: typeof input === 'string' || Buffer.isBuffer(input) ? input : JSON.stringify(input), encoding: 'utf8', timeout: opts.timeoutMs || 15000, maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, WAIT_GUARD_STATE_DIR: opts.dir || shared, WAIT_GUARD_NOW: String(opts.now ?? T0), ...(opts.env || {}) } });
  return read(r, started);
}
/** Runs several hook processes at the same instant; resolves to their results in order. */
export function callMany(inputs, opts = {}) {
  return Promise.all(inputs.map(input => new Promise(resolve => { const started = Date.now(); let stdout = '', stderr = '';
    const p = spawn(process.execPath, [HOOK], { env: { ...process.env, WAIT_GUARD_STATE_DIR: opts.dir || shared, WAIT_GUARD_NOW: String(opts.now ?? T0), ...(opts.env || {}) } });
    p.stdout.on('data', d => stdout += d); p.stderr.on('data', d => stderr += d); p.on('close', status => resolve(read({ stdout, stderr, status }, started))); p.stdin.end(typeof input === 'string' ? input : JSON.stringify(input)); })));
}
const breaks = [], questions = []; let holds = 0;
/** One attack. kind: crash | hang | silent_lie | runaway | state_poison | resource. severity: high | medium | low. A mismatch is a BREAK. */
export function expect(name, kind, severity, observed, expected, why, input) {
  if (observed === expected) { holds++; console.log('HOLD  ' + name); return true; }
  breaks.push({ name, kind, severity, observed: String(observed), expected: String(expected), why, input: input === undefined ? undefined : String(typeof input === 'string' ? input : JSON.stringify(input)).slice(0, 400) });
  console.log('BREAK ' + name + ' :: ' + kind + '/' + severity + ' :: got ' + observed + ', want ' + expected + ' :: ' + why); return false;
}
/** A case whose right answer is a rule decision for the owner, not a bug: recorded, never counted as a break. */
export function question(name, observed, text) { questions.push({ name, observed: String(observed), text }); console.log('ASK   ' + name + ' :: now ' + observed + ' :: ' + text); }
export function done(area) {
  console.log('RESULT ' + JSON.stringify({ area, holds, breaks, questions }));
  console.log(breaks.length ? breaks.length + ' BREAKS, ' + holds + ' held, ' + questions.length + ' questions' : 'no break: ' + holds + ' held, ' + questions.length + ' questions');
  process.exit(breaks.length ? 1 : 0);
}
