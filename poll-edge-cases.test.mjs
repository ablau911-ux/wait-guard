// Deterministic Poll edge cases against a real hook process.
// Usage: node poll-edge-cases.test.mjs [path/to/wait-guard.mjs]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const hook = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'wait-guard.mjs'));
const base = 1700000000000;
const max = 900000; // scriptMaxMs: 15 min, issue #34 (2026-12-20): was 7200000 (2 h).
const day = 86400000;
// Offset from base (2023-11-14T22:13:20Z) to the next UTC midnight. Each caller has one log per UTC day.
const midnight = Date.UTC(2023, 10, 15) - base;
const source = (tool, id, hook_event_name = 'PreToolUse', extra = {}) =>
  ({ hook_event_name, tool_name: tool, session_id: 'edge', tool_use_id: id, tool_input: {}, ...extra });
const poll = (extra = {}) => source('Poll', 'poll', 'PreToolUse', extra);
// Async REPL (measured live 2026-12-19): the call returns "(dispatched #N)" at dispatch; the settle arrives later inside a Poll result.
const receipt = (id, response) => source('REPL', id, 'PostToolUse', { tool_response: response });
const pollResult = (id, content) => source('Poll', id, 'PostToolUse', { tool_response: { content } });
const running = '<event nonce="n" kind="repl-status" at="2026-12-19T22:00:01.000Z" pending="1">no output yet — 1 eval pending: #7 running for 0s</event>';
const settled = number => '<event nonce="n" kind="repl-eval" at="2026-12-19T22:00:02.000Z" eval="' + number + '" ms="1400" status="settled">\n<result>{ ok: true }</result>\n</event>';
// Synapse durable jobs (issue #35). The reply shape was read from real Synapse sessions: JSON text with the job under
// <operation>.job, whose status is running, ok, exit_nonzero, cancelled or timed_out. A status read is a Poll of the job.
const synapse = 'mcp__synapse__shell';
const jobReply = (operation, id, status, tail = '') =>
  JSON.stringify({ operation, [operation]: { job: { job_id: id, status }, stdout_tail: tail } });
const jobInput = (operation, id) =>
  ({ operation, job_id: id, ...(operation === 'start' ? { command: 'sleep', args: ['300'] } : {}) });
const jobCall = (operation, id = 'j1', extra = {}) =>
  source(synapse, operation + id, 'PreToolUse', { tool_input: jobInput(operation, id), ...extra });
const jobDone = (operation, id = 'j1', status = 'running', extra = {}) =>
  source(synapse, operation + id, 'PostToolUse', { tool_input: jobInput(operation, id), tool_response: jobReply(operation, id, status), ...extra });
// A job that runs: its start call, then the reply that says it runs.
const jobRuns = (id = 'j1', extra = {}) => [[jobCall('start', id, extra), 0, 'allow'], [jobDone('start', id, 'running', extra), 200, 'allow']];
const cases = [
  // Issue #49: an early Poll must not consume a result that settles afterward. Only an async script has such a
  // result: it reaches the agent in the Poll result that names its settle, and an early Poll names none.
  ...[undefined, null, {}, 'events', { eventCount: 0 }].map(response => ['early Poll (' + JSON.stringify(response) + ') consumes nothing of a dispatched script (#49 cases, now async)', [
    [source('REPL', 'a'), 0, 'allow'],
    [receipt('a', '(dispatched #7)'), 200, 'allow'],
    [source('Poll', 'early', 'PostToolUse', { tool_response: response }), 1000, 'allow'],
    [poll(), 10000, 'allow'],
    [pollResult('delivered', settled(7)), 11000, 'allow'],
    [poll(), 12000, 'deny'],
  ]]),
  // Issue #117: a REPL END is never a delivery. The harness fires the end hook when the script settles, and the result reaches the
  // model in a later Poll reply. A Poll stays allowed after an END until this caller has a COLLECT row with a time at or after that
  // END (a Poll reply that came after the script ended). The checks below that pinned "sync END = END + delivery" say what changed.
  ['issue #117: an end after an early Poll is undelivered until a later Poll reply collects it (was deny: sync END = END + delivery)', [[source('REPL', 'a'), 0, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 10000, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), 10100, 'allow'], [poll(), 20000, 'deny'], [poll(), 605000, 'deny']]],
  // Issue #117 known answers (synthetic times, START at 0).
  ['issue #117 (a): status-only Poll reply, then the end, then a Poll: allowed once, a wait after its collection', [[source('REPL', 'a'), 0, 'allow'], [pollResult('status', running), 3500, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5500, 'allow'], [poll(), 7300, 'allow'], [pollResult('delivered', settled(7)), 7400, 'allow'], [poll(), 9000, 'deny']]],
  ['issue #117 (b): the Poll reply that carries the settle comes right after the end: the next Poll is a wait', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 3800, 'allow'], [pollResult('delivered', settled(7)), 3900, 'allow'], [poll(), 10000, 'deny']]],
  ['issue #117 (c): a script that ended after 0.3 s and no Poll since: one Poll is allowed, the next after its collection is a wait', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 300, 'allow'], [poll(), 5000, 'allow'], [pollResult('collect', 'done'), 5100, 'allow'], [poll(), 6000, 'deny']]],
  ['issue #117: a collection at the very time of the end delivers it (at or after)', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [pollResult('same', 'done'), 5000, 'allow'], [poll(), 6000, 'deny']]],
  ['issue #117: a collection 1 ms before the end does not deliver it', [[source('REPL', 'a'), 0, 'allow'], [pollResult('before', 'running'), 4999, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 6000, 'allow']]],
  ['issue #117: an undelivered end lets a Poll pass for ten minutes and no longer (undeliveredMs)', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 1000, 'allow'], [poll(), 601000, 'allow'], [poll(), 601001, 'deny']]],
  ['duplicate dispatch receipt cannot reopen a settled script (was duplicate sync end after a collected result)', [[source('REPL', 'a'), 0, 'allow'], [receipt('a', '(dispatched #7)'), 200, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [poll(), 10000, 'allow'], [pollResult('delivered', settled(7)), 11000, 'allow'], [receipt('a', '(dispatched #7)'), 12000, 'allow'], [poll(), 13000, 'deny']]],
  ['late early-Poll hook after the receipt leaves the dispatched script running (was late hook before a sync end)', [[source('REPL', 'a'), 0, 'allow'], [receipt('a', '(dispatched #7)'), 5000, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [poll(), 10000, 'allow']]],
  ['late script-end hook cannot undo later collection', [[source('REPL', 'a'), 0, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), 6000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 10000, 'deny']]],
  // Issue #4, live repro: the REPL tool call returned at dispatch. A real result ends the script and is delivered with it.
  ['issue #117: an end is no delivery, a Poll minutes later is allowed until a Poll reply collects it (was deny: sync END = END + delivery)', [[source('REPL', 'a'), 0, 'allow'], [poll(), 30000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 50000, 'allow'], [poll(), 360000, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), 361000, 'allow'], [poll(), 400000, 'deny']]],
  ['issue #117: quick script, a Poll after the 3 s start window is still allowed until a Poll reply collects its end (was deny at 3001)', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 1000, 'allow'], [poll(), 2000, 'allow'], [poll(), 3001, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), 3100, 'allow'], [poll(), 3200, 'deny']]],
  ['quick script whose end a Poll reply already collected: a Poll within 3 s of its start still pairs, a later one is a wait', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 1000, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), 1100, 'allow'], [poll(), 2000, 'allow'], [poll(), 3001, 'deny']]],
  ['collection after the end closes a result no earlier Poll touched', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 50000, 'allow'], [source('Poll', 'delivered', 'PostToolUse', { tool_response: { content: 'result' } }), 60000, 'allow'], [poll(), 70000, 'deny']]],
  ['duplicate script end after collection cannot reopen it', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 50000, 'allow'], [source('Poll', 'delivered', 'PostToolUse', { tool_response: { content: 'result' } }), 60000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 70000, 'allow'], [poll(), 80000, 'deny']]],
  ['script end with no start opens nothing', [[source('REPL', 'a', 'PostToolUse'), 0, 'allow'], [poll(), 100, 'deny']]],
  ['issue #117: the end of a later script is not delivered by an earlier collection, a Poll is allowed until one collects it (was deny: sync END = END + delivery)', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 50000, 'allow'], [source('Poll', 'first', 'PostToolUse'), 60000, 'allow'], [source('REPL', 'b'), 100000, 'allow'], [source('REPL', 'b', 'PostToolUse'), 110000, 'allow'], [poll(), 400000, 'allow'], [source('Poll', 'second', 'PostToolUse'), 401000, 'allow'], [poll(), 402000, 'deny']]],
  // Issue #4, async REPL: a dispatch receipt is not an end. The Poll result that carries the settle delivers the script.
  ...['(dispatched #7)', { content: [{ type: 'text', text: '(dispatched #7)' }] }, { result: '(dispatched #7)' }].map(response => ['async receipt is not an end (' + JSON.stringify(response) + ')', [
    [source('REPL', 'a1'), 0, 'allow'],
    [receipt('a1', response), 200, 'allow'],
    [poll(), 1000, 'allow'],
    [pollResult('status', running), 1100, 'allow'],
    [poll(), 1500, 'allow'],
    [poll(), 20000, 'allow'],
    [pollResult('settle', settled(7)), 30000, 'allow'],
    [poll(), 40000, 'deny'],
  ]]),
  ['settle of another script leaves the dispatched one running', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '(dispatched #7)'), 200, 'allow'], [pollResult('other', settled(8)), 20000, 'allow'], [poll(), 30000, 'allow'], [pollResult('own', settled(7)), 40000, 'allow'], [poll(), 50000, 'deny']]],
  ['two dispatched scripts settle one at a time', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '(dispatched #7)'), 200, 'allow'], [source('REPL', 'a2'), 1000, 'allow'], [receipt('a2', '(dispatched #8)'), 1200, 'allow'], [pollResult('first', settled(7)), 20000, 'allow'], [poll(), 30000, 'allow'], [pollResult('second', settled(8)), 40000, 'allow'], [poll(), 50000, 'deny']]],
  ['two settles in one Poll result end both scripts', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '(dispatched #7)'), 200, 'allow'], [source('REPL', 'a2'), 1000, 'allow'], [receipt('a2', '(dispatched #8)'), 1200, 'allow'], [pollResult('both', settled(7) + '\n' + running + '\n' + settled(8)), 20000, 'allow'], [poll(), 30000, 'deny']]],
  ['settle with attributes in another order ends the script', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '(dispatched #7)'), 200, 'allow'], [pollResult('settle', '<event status="settled" ms="1400" eval="7" kind="repl-eval" at="2026-12-19T22:00:02.000Z" nonce="n"></event>'), 20000, 'allow'], [poll(), 30000, 'deny']]],
  ['dispatched script that never settles is forgotten after the age limit, 15 minutes since issue #34 (was 2 hours)', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '(dispatched #7)'), 200, 'allow'], [pollResult('status', running), 1100, 'allow'], [poll(), max - 1000, 'allow'], [poll(), max + 1000, 'deny']]],
  ['issue #117: real result of a script is an end, not a delivery: a Poll is allowed until a Poll reply collects it (was deny at 4001)', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', { result: 'ok' }), 1000, 'allow'], [poll(), 4001, 'allow'], [pollResult('collect', 'done'), 5000, 'allow'], [poll(), 10000, 'deny']]],
  ['receipt text inside a real result is not a dispatch', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', { result: 'saw (dispatched #7) earlier' }), 1000, 'allow'], [pollResult('collect', 'done'), 5000, 'allow'], [poll(), 10000, 'deny']]],
  ['issue #117: receipt followed by more text is a real result, not a dispatch (anchored at both ends): its end is undelivered until a Poll reply collects it (was deny)', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '(dispatched #7) and then the real output'), 1000, 'allow'], [poll(), 10000, 'allow'], [pollResult('collect', 'done'), 11000, 'allow'], [poll(), 12000, 'deny']]],
  ['receipt with surrounding whitespace is still a dispatch', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '\n (dispatched #7)\n'), 200, 'allow'], [pollResult('status', running), 1100, 'allow'], [poll(), 20000, 'allow']]],
  ['sixty settles in one Poll result end every dispatched script (no cap on settles)', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '(dispatched #1)'), 200, 'allow'], [source('REPL', 'a2'), 1000, 'allow'], [receipt('a2', '(dispatched #60)'), 1200, 'allow'], [pollResult('status', running), 1500, 'allow'], [poll(), 10000, 'allow'], [pollResult('all', Array.from({ length: 60 }, (_, n) => settled(n + 1)).join('\n')), 20000, 'allow'], [poll(), 30000, 'deny']]],
  ['fresh caller', [[poll(), 0, 'deny']]],
  ['Serena in flight', [[source('mcp__serena__find_symbol', 'a'), 0, 'allow'], [poll(), 5000, 'allow']]],
  ['Gitea result delivery', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 10000, 'allow'], [poll(), 10100, 'allow'], [poll(), 13100, 'deny']]],
  ['failed result delivery', [[source('mcp__serena__read_file', 'a'), 0, 'allow'], [source('mcp__serena__read_file', 'a', 'PostToolUseFailure'), 10000, 'allow'], [poll(), 10100, 'allow']]],
  ['unmatched completion', [[source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 0, 'allow'], [poll(), 100, 'deny']]],
  ['duplicate completion', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 100, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 5100, 'deny']]],
  ['one of two calls still running', [[source('mcp__serena__find_symbol', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'b'), 100, 'allow'], [source('mcp__serena__find_symbol', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 6000, 'allow']]],
  ['stale running call is forgotten after 15 minutes since issue #34 (was 2 hours)', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [poll(), max + 1, 'deny']]],
  ['other agent', [[source('mcp__serena__find_symbol', 'a', 'PreToolUse', { agent_id: 'one' }), 0, 'allow'], [poll({ agent_id: 'two' }), 100, 'deny']]],
  ['other transcript', [[source('mcp__serena__find_symbol', 'a', 'PreToolUse', { transcript_path: 'one' }), 0, 'allow'], [poll({ transcript_path: 'two' }), 100, 'deny']]],
  ['lookalike tool', [[source('mcp__serena_fake__find_symbol', 'a'), 0, 'allow'], [poll(), 100, 'deny']]],
  ['untracked MCP server', [[source('mcp__github__get_issue', 'a'), 0, 'allow'], [poll(), 100, 'deny']]],
  ['no session identity', [[source('mcp__serena__find_symbol', 'a', 'PreToolUse', { session_id: '' }), 0, 'allow'], [poll(), 100, 'deny']]],
  ['delivery at 3 s boundary', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 10000, 'allow'], [poll(), 13000, 'allow']]],
  ['delivery after 3 s boundary', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 10000, 'allow'], [poll(), 13001, 'deny']]],
  ['blocked Serena shell cannot open Poll', [[source('mcp__serena__execute_shell_command', 'a', 'PreToolUse', { tool_input: { command: 'sleep 45' } }), 0, 'deny'], [poll(), 100, 'deny']]],
  ['missing tool id pairs by legacy no-id key', [[source('mcp__serena__find_symbol', undefined), 0, 'allow'], [source('mcp__serena__find_symbol', undefined, 'PostToolUse'), 10000, 'allow'], [poll(), 10100, 'allow']]],
  ['large result does not change eligibility', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse', { tool_response: 'x'.repeat(700000) }), 10000, 'allow'], [poll(), 10100, 'allow']]],
  // Issue #35: a status read of a Synapse durable job is a Poll of the job it names. The reply that starts a job writes its
  // start row; a status reply that shows it ended writes its end row, and that reply is its delivery. A status read is
  // denied only when this caller's log has the end of that job and no later start of the same id. A job this caller
  // has no record of passes (fail open). A status read that names no job is no Poll. Cancel is no Poll. A Poll never
  // sees a job.
  ['synapse job: start, then a status read is allowed', [...jobRuns(), [jobCall('status'), 10000, 'allow']]],
  ['synapse job: three status reads while the job runs are allowed', [...jobRuns(), [jobCall('status'), 10000, 'allow'], [jobDone('status', 'j1', 'running'), 10100, 'allow'], [jobCall('status'), 20000, 'allow'], [jobDone('status', 'j1', 'running'), 20100, 'allow'], [jobCall('status'), 30000, 'allow']]],
  ['synapse job: a status read after the finished reply is a wait, at once and later', [...jobRuns(), [jobCall('status'), 10000, 'allow'], [jobDone('status', 'j1', 'ok'), 10100, 'allow'], [jobCall('status'), 10600, 'deny'], [jobCall('status'), 600000, 'deny']]],
  ['synapse job: a status read of an unknown job passes (fail open)', [[jobCall('status'), 0, 'allow']]],
  ['synapse job: a status read that names no job is no Poll', [[source(synapse, 'n1', 'PreToolUse', { tool_input: { operation: 'status' } }), 0, 'allow'], ...jobRuns(), [jobDone('status', 'j1', 'ok'), 5000, 'allow'], [source(synapse, 'n2', 'PreToolUse', { tool_input: { operation: 'status' } }), 10000, 'allow']]],
  ["synapse job: another agent's job is unknown to this agent, and passes until this agent saw it end", [...jobRuns('j1', { agent_id: 'one' }), [jobCall('status', 'j1', { agent_id: 'two' }), 10000, 'allow'], [jobDone('status', 'j1', 'ok', { agent_id: 'two' }), 10100, 'allow'], [jobCall('status', 'j1', { agent_id: 'two' }), 20000, 'deny'], [jobCall('status', 'j1', { agent_id: 'one' }), 20100, 'allow']]],
  ["synapse job: another transcript's job is unknown to this transcript, and passes until this transcript saw it end", [...jobRuns('j1', { transcript_path: 'one' }), [jobCall('status', 'j1', { transcript_path: 'two' }), 10000, 'allow'], [jobDone('status', 'j1', 'ok', { transcript_path: 'two' }), 10100, 'allow'], [jobCall('status', 'j1', { transcript_path: 'two' }), 20000, 'deny'], [jobCall('status', 'j1', { transcript_path: 'one' }), 20100, 'allow']]],
  ...['ok', 'exit_nonzero', 'cancelled', 'timed_out'].map(state => ['synapse job: the status ' + state + ' ends the job', [...jobRuns(), [jobDone('status', 'j1', state), 10000, 'allow'], [jobCall('status'), 20000, 'deny']]]),
  ...[text => text, text => ({ content: [{ type: 'text', text }] }), text => JSON.parse(text)].map((shape, n) => ['synapse job: reply shape ' + n + ' (text, content blocks, object) starts and ends the job', [
    [jobCall('start'), 0, 'allow'],
    [jobDone('start', 'j1', 'running', { tool_response: shape(jobReply('start', 'j1', 'running')) }), 200, 'allow'],
    [jobCall('status'), 10000, 'allow'],
    [jobDone('status', 'j1', 'ok', { tool_response: shape(jobReply('status', 'j1', 'ok')) }), 10100, 'allow'],
    [jobCall('status'), 20000, 'deny']]]),
  ['synapse job: cancel is no Poll, with no job and after the end', [[jobCall('cancel'), 0, 'allow'], ...jobRuns(), [jobDone('status', 'j1', 'ok'), 5000, 'allow'], [jobCall('cancel'), 6000, 'allow'], [jobCall('status'), 7000, 'deny']]],
  ['synapse job: the id in the start reply names a job the call did not name', [
    [source(synapse, 's1', 'PreToolUse', { tool_input: { operation: 'start', command: 'sleep', args: ['300'] } }), 0, 'allow'],
    [source(synapse, 's1', 'PostToolUse', { tool_input: { operation: 'start', command: 'sleep', args: ['300'] }, tool_response: jobReply('start', 'gen-7', 'running') }), 200, 'allow'],
    [jobCall('status', 'gen-7'), 10000, 'allow'],
    [jobDone('status', 'gen-7', 'ok'), 10100, 'allow'],
    [jobCall('status', 'gen-7'), 20000, 'deny']]],
  ['synapse job: a durable run is a job like a start', [
    [source(synapse, 'r1', 'PreToolUse', { tool_input: { operation: 'run', command: 'sleep', args: ['300'], execution_mode: 'durable' } }), 0, 'allow'],
    [source(synapse, 'r1', 'PostToolUse', { tool_input: { operation: 'run', command: 'sleep', args: ['300'], execution_mode: 'durable' }, tool_response: jobReply('run', 'r-1', 'running') }), 200, 'allow'],
    [jobCall('status', 'r-1'), 10000, 'allow'],
    [jobDone('status', 'r-1', 'ok'), 10100, 'allow'],
    [jobCall('status', 'r-1'), 20000, 'deny']]],
  ['synapse job: a durable run with no operation named (the default run) is a job', [
    [source(synapse, 'r3', 'PreToolUse', { tool_input: { command: 'sleep', args: ['300'], execution_mode: 'durable' } }), 0, 'allow'],
    [source(synapse, 'r3', 'PostToolUse', { tool_input: { command: 'sleep', args: ['300'], execution_mode: 'durable' }, tool_response: jobReply('run', 'r-3', 'running') }), 200, 'allow'],
    [jobCall('status', 'r-3'), 10000, 'allow'],
    [jobDone('status', 'r-3', 'ok'), 10100, 'allow'],
    [jobCall('status', 'r-3'), 20000, 'deny']]],
  ['synapse job: an inline run that already ended leaves no row, so a status read of it passes', [
    [source(synapse, 'r2', 'PostToolUse', { tool_input: { operation: 'run', command: 'git', args: ['status'] }, tool_response: jobReply('run', 'r-2', 'ok') }), 0, 'allow'],
    [jobCall('status', 'r-2'), 10000, 'allow']]],
  ['synapse job: a failed start leaves no row, so a status read passes', [[jobCall('start'), 0, 'allow'], [jobDone('start', 'j1', 'running', { hook_event_name: 'PostToolUseFailure', tool_response: 'act_run_shell job_id must not be a Windows reserved device name' }), 200, 'allow'], [jobCall('status'), 10000, 'allow']]],
  ['synapse job: a start reply that already shows the job ended leaves no row, so a status read passes (its output is still to read)', [[jobCall('start'), 0, 'allow'], [jobDone('start', 'j1', 'ok'), 200, 'allow'], [jobCall('status'), 10000, 'allow']]],
  ['synapse job: the same id started again after its end runs again', [...jobRuns(), [jobDone('status', 'j1', 'ok'), 5000, 'allow'], [jobCall('status'), 6000, 'deny'], [jobCall('start'), 20000, 'allow'], [jobDone('start', 'j1', 'running'), 20200, 'allow'], [jobCall('status'), 30000, 'allow'], [jobDone('status', 'j1', 'ok'), 30100, 'allow'], [jobCall('status'), 40000, 'deny']]],
  ['synapse job: job A ended, job B running: a status read of A is a wait and of B is allowed', [...jobRuns('j1'), [jobCall('start', 'j2'), 1000, 'allow'], [jobDone('start', 'j2', 'running'), 1200, 'allow'], [jobDone('status', 'j1', 'ok'), 10000, 'allow'], [jobCall('status', 'j1'), 10100, 'deny'], [jobCall('status', 'j2'), 10200, 'allow'], [jobDone('status', 'j2', 'ok'), 10300, 'allow'], [jobCall('status', 'j2'), 20000, 'deny'], [jobCall('status', 'j1'), 20100, 'deny']]],
  ['synapse job: the end of one job does not end another running job', [...jobRuns(), [jobDone('status', 'other', 'ok'), 10000, 'allow'], [jobCall('status'), 10100, 'allow'], [jobCall('status', 'other'), 10200, 'deny']]],
  ['synapse job: a status reply in plain text leaves the job running', [...jobRuns(), [jobDone('status', 'j1', 'ok', { tool_response: 'act_run_shell job status could not be read: status open failed' }), 10000, 'allow'], [jobCall('status'), 10100, 'allow']]],
  ['synapse job: output that looks like a finished job does not end a running one', [...jobRuns(), [jobDone('status', 'j1', 'running', { tool_response: jobReply('status', 'j1', 'running', jobReply('status', 'j1', 'ok')) }), 10000, 'allow'], [jobCall('status'), 10100, 'allow']]],
  ['synapse job: a job that never ends has no age limit (fail open)', [...jobRuns(), [jobCall('status'), max - 1000, 'allow'], [jobCall('status'), max + 1000, 'allow']]],
  ['synapse job: a Poll does not see a running job', [...jobRuns(), [poll(), 10000, 'deny']]],
  ['synapse job: a running script does not hide the end of a job', [...jobRuns(), [source('REPL', 'a'), 300, 'allow'], [jobDone('status', 'j1', 'ok'), 5000, 'allow'], [jobCall('status'), 10000, 'deny']]],
  ['synapse job: a 700 KB status reply still ends the job', [...jobRuns(), [jobDone('status', 'j1', 'ok', { tool_response: jobReply('status', 'j1', 'ok', 'x'.repeat(700000)) }), 10000, 'allow'], [jobCall('status'), 20000, 'deny']]],
  ['REPL still tracked', [[source('REPL', 'a', 'PreToolUse', { tool_input: { code: 'log(1)' } }), 0, 'allow'], [poll(), 5000, 'allow']]],
  // Issue #38: a Poll reads the log of the day before and of today as one stream, and no older log.
  ['script started before midnight is still open after midnight', [[source('REPL', 'a'), midnight - 60000, 'allow'], [poll(), midnight + 30000, 'allow']]],
  ['result that settled before midnight is still undelivered after it', [[source('REPL', 'a'), midnight - 600000, 'allow'], [source('Poll', 'early', 'PostToolUse'), midnight - 590000, 'allow'], [source('REPL', 'a', 'PostToolUse'), midnight - 120000, 'allow'], [poll(), midnight + 240000, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), midnight + 250000, 'allow'], [poll(), midnight + 260000, 'deny']]],
  ['script that ends after midnight pairs with its start from the day before', [[source('REPL', 'a'), midnight - 300000, 'allow'], [source('Poll', 'early', 'PostToolUse'), midnight - 290000, 'allow'], [source('REPL', 'a', 'PostToolUse'), midnight + 30000, 'allow'], [poll(), midnight + 60000, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), midnight + 70000, 'allow'], [poll(), midnight + 80000, 'deny']]],
  ['start two days back is not read', [[source('REPL', 'a'), midnight - day, 'allow'], [poll(), midnight + day + 30000, 'deny']]],
];
let count = 0;
for (const [name, steps] of cases) {
  const dir = mkdtempSync(join(tmpdir(), 'wait-guard-edge-'));
  try {
    for (const [event, offset, want] of steps) {
      const result = spawnSync(process.execPath, [hook], {
        input: JSON.stringify(event), encoding: 'utf8',
        env: { ...process.env, WAIT_GUARD_STATE_DIR: dir, WAIT_GUARD_NOW: String(base + offset) },
      });
      assert.equal(result.status, 0, name + ': hook exit');
      const output = result.stdout.trim();
      const got = output ? JSON.parse(output).hookSpecificOutput?.permissionDecision ?? 'allow' : 'allow';
      assert.equal(got, want, name + ' at ' + offset + ' ms');
      count++;
    }
  } finally {
    if (dir.startsWith(join(tmpdir(), 'wait-guard-edge-'))) rmSync(dir, { recursive: true, force: true });
  }
}
process.stdout.write('PASS ' + cases.length + ' edge cases, ' + count + ' hook calls: ' + hook + '\n');
