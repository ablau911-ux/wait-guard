// wait-guard stall suite. Usage: node wg-stall-suite.mjs <path to wait-guard.mjs> [catalog.json]
// Sends each case to the hook as one PreToolUse call (fresh state dir; a sequence shares one).
// Prints OK / HOLE (allowed, should deny) / WRONG-BLOCK (denied, should allow). Exit 1 if any HOLE or WRONG-BLOCK.
// Reads and reports only: makes temp state dirs under os.tmpdir() and deletes nothing.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const hook = process.argv[2]; if (!hook) { console.error('usage: node wg-stall-suite.mjs <wait-guard.mjs> [catalog.json]'); process.exit(2); }
const here = dirname(fileURLToPath(import.meta.url));
const fill = s => s.split('{FIXTURES}').join(join(here, 'fixtures').replace(/\\/g, '/')).split('{TMP}').join(tmpdir().replace(/\\/g, '/'));
const cat = JSON.parse(fill(readFileSync(process.argv[3] || join(here, 'wg-stall-catalog.json'), 'utf8')));
const call = (dir, c) => { const r = spawnSync(process.execPath, [hook], { input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'suite', tool_use_id: 't' + Math.random(), tool_name: c.tool, tool_input: c.input, cwd: process.cwd() }), encoding: 'utf8', timeout: 20000, env: { ...process.env, WAIT_GUARD_STATE_DIR: dir } });
  const out = (r.stdout || '').trim(); if (r.error) return 'error'; if (!out) return r.status ? 'error' : 'allow';
  try { return JSON.parse(out).hookSpecificOutput?.permissionDecision === 'deny' ? 'deny' : 'allow'; } catch { return 'error'; } };
let ok = 0, hole = 0, wrong = 0, skip = 0; const byIssue = {};
for (const k of cat.cases) {
  if (k.tool === 'Poll') { skip++; console.log('SKIP        ' + k.id + '  ' + k.name); continue; }
  const dir = mkdtempSync(join(tmpdir(), 'wg-suite-'));
  const got = k.sequence ? k.sequence.map(c => call(dir, c)).join(',') : call(dir, k);
  let v = 'OK';
  if (got !== k.expect) { const g = got.split(','), e = k.expect.split(','); v = g.some((x, i) => x === 'allow' && e[i] === 'deny') ? 'HOLE' : 'WRONG-BLOCK'; }
  if (v === 'OK') ok++; else if (v === 'HOLE') hole++; else wrong++;
  if (v !== 'OK' && k.issue) byIssue[k.issue] = (byIssue[k.issue] || 0) + 1;
  console.log(v.padEnd(12) + k.id.padEnd(10) + ' ' + k.name + (v !== 'OK' ? '  got ' + got + ' expected ' + k.expect + (k.issue ? '  #' + k.issue : '') : ''));
}
console.log('\nTOTAL ' + cat.cases.length + ': OK ' + ok + ', HOLE ' + hole + ', WRONG-BLOCK ' + wrong + ', SKIP ' + skip);
console.log('Still open by issue: ' + (Object.entries(byIssue).map(([i, n]) => '#' + i + ' ' + n).join(', ') || 'none'));
process.exit(hole || wrong ? 1 : 0);
