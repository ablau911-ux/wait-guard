// Never execute the command or script supplied to this hook.

const STOP = "BLOCKED by wait-guard: active waiting burns tokens. " +
  "Background agents, builds and scripts wake you when they finish. " +
  "Write one short status line and end the turn. " +
  "If a goal or Stop hook pushes the turn on, answer it in one line with no tool call.";

async function inspect(event) {
  const { Net } = await import('./src/Net.mjs');
  const { kind } = event;
  const signs = kind === 'poll' || kind === 'pause' ? [event.tool] :
    event.text ? new Net().catch(event.text, kind === 'shell') : [];
  if (!signs.length) return { kind, signs, bin: 'pass', items: [] };
  const { Belt } = await import('./src/Belt.mjs');
  return new Belt().sort(event, signs);
}

async function run() {
  // Drain pipes through EOF, including large PostToolUse responses. The
  // source size limit applies only to code and command fields.
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) input += chunk;
  const raw = JSON.parse(input);
  const { config, HookEvent, ScriptLog } = await import('./src/HookEvent.mjs');
  const event = new HookEvent(raw, process.argv.includes('--explain'));
  if (event.hook === 'PreToolUse' || event.explain) {
    const result = await inspect(event);
    if (event.explain) return result;
    if (result.bin === 'block') {
      const { station, reason } = result.items.find(item => item.bin === 'block');
      return { hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: STOP + ' [station: ' + station + '] ' + reason,
      } };
    }
  }
  try {
    ScriptLog.append(event);
  } catch {
    // Script history and timing are independent best-effort writes.
  }
  if (config.endEvents.includes(event.hook)) {
    const { Clock } = await import('./src/Clock.mjs');
    return new Clock().record(event, inspect);
  }
}

try {
  const answer = await run();
  if (answer) process.stdout.write(JSON.stringify(answer));
} catch {
  // Fail open.
}
