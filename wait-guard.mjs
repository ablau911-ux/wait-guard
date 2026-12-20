// Never execute the command or script supplied to this hook.

const codex = process.argv.includes('--codex');
const STOP = "BLOCKED by wait-guard: active waiting burns tokens. " +
  "Background agents, builds and scripts wake you when they finish. " +
  "Write one short status line and end the turn. " +
  "If a goal or Stop hook pushes the turn on, answer it in one line with no tool call.";

async function inspect(event) {
  const { Net } = await import('./src/Net.mjs');
  const { kind } = event;
  const signs = kind === 'poll' || kind === 'pause' || event.oversize ? [event.tool] :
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
  const raw = JSON.parse(input.replace(/^\ufeff/, ''));
  const { config, HookEvent, ScriptLog } = await import('./src/HookEvent.mjs');
  if (codex) {
    if (raw.hook_event_name !== 'PreToolUse') return;
    // Codex normalizes MCP server names and uses Bash for unified exec.
    const name = raw.tool_name;
    if (name === 'mcp__node_repl__js') raw.tool_name = config.scriptTool;
    if (typeof name === 'string' && name.startsWith('mcp__context_mode__')) {
      raw.tool_name = name.replace('mcp__context_mode__', 'mcp__context-mode__');
    }
  }
  const event = new HookEvent(raw, process.argv.includes('--explain'));
  if (codex) {
    event.privateInput = true;
    if (event.tool === 'Bash' && process.argv.includes('--powershell')) event.powershell = true;
  }
  let result;
  if (event.hook === config.promptEvent) {
    ScriptLog.write(event.sessionEvent(), [config.records.reset, event.now, 0]);
    return;
  }
  if (event.hook === 'PreToolUse' || event.explain) {
    result = await inspect(event);
    if (event.explain) return result;
    if (result.bin === 'block') {
      const { station, reason } = result.items.find(item => item.bin === 'block');
      const message = codex
        ? 'Wait-guard blocked active waiting. Use a completion event or the board listener.'
        : STOP;
      return { hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: message + ' [station: ' + station + '] ' + reason,
      } };
    }
  }
  // Codex has no matching Poll delivery event. Keep its check stateless.
  if (codex) return;
  try {
    ScriptLog.append(event);
  } catch {
    // Script history and timing are independent best-effort writes.
  }
  if (result?.pause) {
    try {
      // An allowed pause joins the running sum of this caller's pauses.
      const { PauseLog } = await import('./src/PauseLog.mjs');
      new PauseLog(event).append(result.pause, result.steps, result.used);
    } catch {
      // Without the row the next call starts a new sum.
    }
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
