// replay-history.test.mjs: known answers for break/replay-history.mjs (issue #42). Run: node break/replay-history.test.mjs
// Builds a tiny SYNTHETIC transcripts root in a private temp folder (never the real ~/.claude/projects), replays it into a scratch result file and checks:
// every guarded tool (the script tool, the shell tools and every door of src/config.json) was replayed, counted per tool; a long wait through each door
// is denied and shown with its real tool_input unchanged; a quiet call is not denied; short pauses from different sessions that add up past the limit are not denied
// (each replayed call is its own caller, #114); a call of any other tool is not replayed.
// The replay child also gets the scratch folder as its home, so even a replay that ignores the root setting reads only the synthetic data.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPLAY = fileURLToPath(new URL('./replay-history.mjs', import.meta.url));
const config = JSON.parse(readFileSync(new URL('../src/config.json', import.meta.url), 'utf8'));

let passed = 0, failed = 0;
const ok = (name, good, detail = '') => { if (good) passed++; else { failed++; console.log('FAIL  ' + name + (detail ? ' :: ' + detail : '')); } };

// One synthetic quiet call and one synthetic long wait per door, with the input shape each door takes (known answers: stations.test.mjs, round 7).
const DOORS = {
  'mcp__context-mode__ctx_execute': { quiet: { language: 'shell', code: 'git log --oneline -5' }, wait: { language: 'shell', code: 'sleep 45' } },
  'mcp__context-mode__ctx_batch': { quiet: { commands: ['git status', 'git log -3'], queries: ['what changed'] }, wait: { commands: ['sleep 20', 'sleep 20'], queries: ['x'] } },
  'mcp__synapse__shell': { quiet: { operation: 'status', job_id: 'j1' }, wait: { operation: 'run', command: 'sleep', args: ['45'] } },
  'mcp__ide__executeCode': { quiet: { code: 'df.describe()' }, wait: { code: 'import time\ntime.sleep(60)' } },
  'mcp__synapse__browser_wait': {
    quiet: { operation: 'for_condition', wait: { condition: 'selector', selector: { selector: '#save', timeout_ms: 5000 } } },
    wait: { operation: 'for_condition', wait: { condition: 'text', text: { text: 'Saved', timeout_ms: 60000 } } },
  },
};

const calls = []; // { tool, input, wait, session }: wait = the guard must deny this call; session = the transcript file it is written to
const add = (tool, input, wait = false, session = 'session') => calls.push({ tool, input, wait, session });
add(config.scriptTool, { code: 'log(1 + 1)' });
add(config.scriptTool, { code: 'log(1 + 1)' }); // the same call again: counted twice, replayed once
for (const tool of config.shellTools) add(tool, { command: 'git status', description: 'synthetic quiet call' });
add('Bash', { command: 'sleep 60', description: 'synthetic long wait' }, true);
for (const tool of Object.keys(config.doors)) {
  const door = DOORS[tool];
  if (!door) { ok('synthetic call for door ' + tool, false, 'config.doors has a door that this test has no synthetic call for: add one to DOORS'); continue; }
  add(tool, door.quiet);
  add(tool, door.wait, true);
}
// Short pauses, each from its own synthetic session: each passes alone, any two add up past the limit. A replay that lets calls share one caller
// denies the later ones, which never happens live. Ten of them, because the replay runs 8 at once: from the ninth on, an earlier one has ended and left its pause.
const SHORT = Array.from({ length: 10 }, (_, i) => Math.floor(config.waitMs / 1000) - 10 + i);
ok('short pauses each pass alone and any two add up past the limit', SHORT.every(s => s * 1000 < config.waitMs) && 2 * Math.min(...SHORT) * 1000 >= config.waitMs, 'short pauses ' + SHORT.join(',') + ' s, limit ' + config.waitMs + ' ms');
const shortCommands = SHORT.map(s => 'sleep ' + s);
for (const [i, command] of shortCommands.entries()) add('Bash', { command, description: 'synthetic short pause' }, false, 'short-' + i);
const OTHER = 'Read';
add(OTHER, { file_path: 'C:/synthetic/none.txt' }); // not a guarded tool: must not be replayed

const guarded = calls.filter(c => c.tool !== OTHER);
const distinct = new Set(guarded.map(c => c.tool + '\u0000' + JSON.stringify(c.input)));
const perTool = {};
for (const key of distinct) { const tool = key.split('\u0000')[0]; perTool[tool] = (perTool[tool] || 0) + 1; }
const waits = guarded.filter(c => c.wait);

const base = mkdtempSync(join(tmpdir(), 'wg-replay-test-'));
const home = join(base, 'home'), root = join(home, '.claude', 'projects'), resultFile = join(base, 'replay-result.json');
mkdirSync(join(root, 'synthetic-project'), { recursive: true });
const record = (c, i) => JSON.stringify({ type: 'assistant', message: { model: 'synthetic-model', role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_synthetic_' + i, name: c.tool, input: c.input }] } });
const sessions = new Map(); // one transcript file per synthetic session
calls.forEach((c, i) => sessions.set(c.session, [...(sessions.get(c.session) || []), record(c, i)]));
for (const [name, lines] of sessions) writeFileSync(join(root, 'synthetic-project', name + '.jsonl'), lines.join('\n') + '\n');

const env = { ...process.env };
for (const key of Object.keys(env)) if (/^(home|userprofile|wait_guard_hook)$/i.test(key)) delete env[key];
Object.assign(env, { HOME: home, USERPROFILE: home, WAIT_GUARD_REPLAY_ROOT: root, WAIT_GUARD_REPLAY_OUT: resultFile });
const run = spawnSync(process.execPath, [REPLAY], { encoding: 'utf8', env, timeout: 120000 });

let summary = null;
try { summary = JSON.parse(run.stdout.trim().split('\n').pop()); } catch { /* reported below */ }
ok('replay exits 0 and prints its summary', run.status === 0 && summary !== null, 'exit ' + run.status + ', stderr ' + String(run.stderr).slice(0, 300) + ', stdout ' + String(run.stdout).slice(0, 200));
if (summary) {
  ok('replay read only the synthetic transcripts', summary.files === sessions.size, 'files ' + summary.files + ', want ' + sessions.size);
  for (const [tool, n] of Object.entries(perTool)) ok('replayed ' + tool + ' (' + n + ' distinct)', summary.byTool?.[tool] === n, 'got ' + summary.byTool?.[tool]);
  const extra = Object.keys(summary.byTool || {}).filter(tool => !(tool in perTool));
  ok('no tool outside the guarded set is replayed', extra.length === 0, 'extra ' + extra.join(','));
  ok('all guarded calls counted', summary.calls === guarded.length, 'calls ' + summary.calls + ', want ' + guarded.length);
  ok('identical calls collapse to one replay', summary.distinct === distinct.size, 'distinct ' + summary.distinct + ', want ' + distinct.size);
  ok('exactly the long waits are denied', summary.denied === waits.length && summary.deniedCalls === waits.length, 'denied ' + summary.denied + ' (' + summary.deniedCalls + ' calls), want ' + waits.length);
  ok('no hook process crashed', summary.crashed === 0, 'crashed ' + summary.crashed);
}

const written = existsSync(resultFile);
ok('result is written to WAIT_GUARD_REPLAY_OUT', written, 'no file at ' + resultFile);
const result = written ? JSON.parse(readFileSync(resultFile, 'utf8')) : { list: [] };
for (const c of waits) {
  const hit = result.list.find(d => d.tool === c.tool);
  ok('long wait is denied: ' + c.tool, !!hit, 'not in the deny list');
  if (!hit) continue;
  ok('deny of ' + c.tool + ' comes from LongPause', hit.reason === 'LongPause', 'reason ' + hit.reason);
  const shown = Object.hasOwn(config.doors, c.tool) ? JSON.stringify(c.input) : c.input.command;
  ok('deny of ' + c.tool + ' shows the real input unchanged', hit.text === shown, 'text ' + hit.text);
}
for (const command of shortCommands) ok('short pause from its own session is not denied: ' + command, !result.list.some(d => d.tool === 'Bash' && d.text === command), 'in the deny list: calls of different callers must not add up');
ok('no quiet call is in the deny list', result.list.length === waits.length, 'list has ' + result.list.length + ', want ' + waits.length);

console.log('replay-history: ' + passed + ' passed, ' + failed + ' failed (scratch folder ' + base + ')');
process.exitCode = failed ? 1 : 0;
