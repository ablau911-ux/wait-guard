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
const max = 7200000;
const day = 86400000;
// Offset from base (2023-11-14T22:13:20Z) to the next UTC midnight. Each caller has one log per UTC day.
const midnight = Date.UTC(2023, 10, 15) - base;
const source = (tool, id, hook_event_name = 'PreToolUse', extra = {}) =>
  ({ hook_event_name, tool_name: tool, session_id: 'edge', tool_use_id: id, tool_input: {}, ...extra });
const poll = (extra = {}) => source('Poll', 'poll', 'PreToolUse', extra);
const cases = [
  // Issue #49: an early Poll must not consume a result that settles afterward.
  ...[undefined, null, {}, 'events', { eventCount: 0 }].map(response => ['undelivered result after early Poll (' + JSON.stringify(response) + ')', [
    [source('REPL', 'a'), 0, 'allow'],
    [source('Poll', 'early', 'PostToolUse', { tool_response: response }), 1000, 'allow'],
    [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'],
    [poll(), 10000, 'allow'],
    [source('Poll', 'delivered', 'PostToolUse', { tool_response: response }), 11000, 'allow'],
    [poll(), 12000, 'deny'],
  ]]),
  ['uncollected result at ten minute boundary', [[source('REPL', 'a'), 0, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 605000, 'allow'], [poll(), 605001, 'deny']]],
  ['duplicate script end cannot reopen collected result', [[source('REPL', 'a'), 0, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 10000, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), 11000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 12000, 'allow'], [poll(), 13000, 'deny']]],
  ['late early-Poll hook preserves uncollected result', [[source('REPL', 'a'), 0, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [source('Poll', 'early', 'PostToolUse'), 1000, 'allow'], [poll(), 10000, 'allow']]],
  ['late script-end hook cannot undo later collection', [[source('REPL', 'a'), 0, 'allow'], [source('Poll', 'delivered', 'PostToolUse'), 6000, 'allow'], [source('REPL', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 10000, 'deny']]],
  ['fresh caller', [[poll(), 0, 'deny']]],
  ['Serena in flight', [[source('mcp__serena__find_symbol', 'a'), 0, 'allow'], [poll(), 5000, 'allow']]],
  ['Gitea result delivery', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 10000, 'allow'], [poll(), 10100, 'allow'], [poll(), 13100, 'deny']]],
  ['failed result delivery', [[source('mcp__serena__read_file', 'a'), 0, 'allow'], [source('mcp__serena__read_file', 'a', 'PostToolUseFailure'), 10000, 'allow'], [poll(), 10100, 'allow']]],
  ['unmatched completion', [[source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 0, 'allow'], [poll(), 100, 'deny']]],
  ['duplicate completion', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 100, 'allow'], [source('mcp__gitea__get_issue', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 5100, 'deny']]],
  ['one of two calls still running', [[source('mcp__serena__find_symbol', 'a'), 0, 'allow'], [source('mcp__gitea__get_issue', 'b'), 100, 'allow'], [source('mcp__serena__find_symbol', 'a', 'PostToolUse'), 5000, 'allow'], [poll(), 6000, 'allow']]],
  ['stale running call', [[source('mcp__gitea__get_issue', 'a'), 0, 'allow'], [poll(), max + 1, 'deny']]],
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
