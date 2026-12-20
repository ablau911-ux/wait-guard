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
  // A synchronous script returns its result in the same tool result, so its end is its delivery. The #49 and first #4
  // checks below expected allow after such an end with no later collection; each name says what changed.
  ['synchronous end after an early Poll opens no delivery window (was allow until ten minutes: sync result is delivered with its tool result)', [[source('REPL', 'a'), 0, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 10000, 'deny'], [poll(), 605000, 'deny']]],
  ['duplicate dispatch receipt cannot reopen a settled script (was duplicate sync end after a collected result)', [[source('REPL', 'a'), 0, 'allow'], [receipt('a', '(dispatched #7)'), 200, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [poll(), 10000, 'allow'], [pollResult('delivered', settled(7)), 11000, 'allow'], [receipt('a', '(dispatched #7)'), 12000, 'allow'], [poll(), 13000, 'deny']]],
  ['late early-Poll hook after the receipt leaves the dispatched script running (was late hook before a sync end)', [[source('REPL', 'a'), 0, 'allow'], [receipt('a', '(dispatched #7)'), 5000, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [poll(), 10000, 'allow']]],
  ['late script-end hook cannot undo later collection', [[source('REPL', 'a'), 0, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), 6000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 10000, 'deny']]],
  // Issue #4, live repro: the REPL tool call returned at dispatch. A real result ends the script and is delivered with it.
  ['synchronous end is delivered with its tool result: a Poll minutes later is a wait (was allow: ten minute window)', [[source('REPL', 'a'), 0, 'allow'], [poll(), 30000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 50000, 'allow'], [poll(), 360000, 'deny']]],
  ['quick synchronous script: a Poll within 3 s of its start still pairs, a later one is a wait (was allow until ten minutes)', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 1000, 'allow'], [poll(), 2000, 'allow'], [poll(), 3001, 'deny']]],
  ['collection after the end closes a result no earlier Poll touched', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 50000, 'allow'], [source('Poll', 'delivered', 'PostToolUse', { tool_response: { content: 'result' } }), 60000, 'allow'], [poll(), 70000, 'deny']]],
  ['duplicate script end after collection cannot reopen it', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 50000, 'allow'], [source('Poll', 'delivered', 'PostToolUse', { tool_response: { content: 'result' } }), 60000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 70000, 'allow'], [poll(), 80000, 'deny']]],
  ['script end with no start opens nothing', [[source('REPL', 'a', 'PostToolUse'), 0, 'allow'], [poll(), 100, 'deny']]],
  ['a later synchronous script is delivered by its own end (was allow: an earlier collection did not deliver it)', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 50000, 'allow'], [source('Poll', 'first', 'PostToolUse'), 60000, 'allow'], [source('REPL', 'b'), 100000, 'allow'], [source('REPL', 'b', 'PostToolUse'), 110000, 'allow'], [poll(), 400000, 'deny']]],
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
  ['real result of a synchronous script is an end', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', { result: 'ok' }), 1000, 'allow'], [poll(), 4001, 'deny'], [pollResult('collect', 'done'), 5000, 'allow'], [poll(), 10000, 'deny']]],
  ['receipt text inside a real result is not a dispatch', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', { result: 'saw (dispatched #7) earlier' }), 1000, 'allow'], [pollResult('collect', 'done'), 5000, 'allow'], [poll(), 10000, 'deny']]],
  ['receipt followed by more text is a real result, not a dispatch (anchored at both ends)', [[source('REPL', 'a1'), 0, 'allow'], [receipt('a1', '(dispatched #7) and then the real output'), 1000, 'allow'], [poll(), 10000, 'deny']]],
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
