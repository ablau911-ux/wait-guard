// Synthetic hook facts only. This never executes the proposed checker or pauses.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HookEvent } from '../src/HookEvent.mjs';
import { Belt } from '../src/Belt.mjs';
import { LongPause } from '../src/stations/LongPause.mjs';
import { ScriptReader } from '../src/readers/ScriptReader.mjs';

const path = fileURLToPath(new URL('../tests/fixtures/cdp-run4w.cjs', import.meta.url)).replaceAll('\\', '/');
const command = 'node "' + path + '" run-combo.steps.json incident.log';
for (const [tool_name, tool_input] of [
  ['Bash', { command }],
  ['REPL', { code: 'await $' + String.fromCharCode(96) + command + String.fromCharCode(96) }],
]) {
  const event = new HookEvent({ hook_event_name: 'PreToolUse', tool_name, tool_input }, true);
  const belt = new Belt();
  const total = new LongPause().total(belt.read(event));
  const result = belt.sort(event, ['script file']);
  assert.equal(total, 0);
  assert.equal(result.bin, 'pass');
  assert.equal(result.items[0].station, 'TimerAsLimit');
  console.log(tool_name + ': pause=' + total + ' ms ' + JSON.stringify(result));
}
const watchdog = 'setTimeout(() => { process.exit(3); }, 110000);';
for (const code of [
  'await new Promise(resolve => setTimeout(resolve, 60000));',
  watchdog + 'await new Promise(resolve => setTimeout(resolve, 60000));',
  'setTimeout(() => { sleep(60000); process.exit(3); }, 110000);',
  'setTimeout(() => { console.log("process.exit(3)"); }, 60000);',
  'setTimeout(() => { if (false) process.exit(3); }, 60000);',
  'setTimeout(run, 60000);',
]) {
  const facts = new ScriptReader().read(code, { processTimers: true });
  assert.ok(new LongPause().total(facts) >= 60000, code);
}
assert.equal(new LongPause().check({ type: 'pause' }, 5000, { ms: 25000, calls: 3 }),
  'pauses add up to 30 s across 4 calls');
console.log('6 genuine pause controls and 1 accumulated pause control passed');
assert.ok(readFileSync(new URL('../tests/fixtures/cdp-run4w.cjs', import.meta.url), 'utf8').includes('110000'));
