import { appendFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './HookEvent.mjs';
import { UnknownBin } from './UnknownBin.mjs';

const { clock } = config;

export class Clock {
  async record(event, inspect) {
    const { dir, tool, now, hook } = event;
    const ms = event.raw.duration_ms;
    if (!clock.tools.includes(tool) || !Number.isFinite(ms) || ms < 0 || ms < clock.limitMs) return;

    // Read the original input but keep the end hook, so notes stay read-only.
    event.readInput();
    const result = await inspect(event);
    if (event.background || result.background) return;
    const noted = result.bin === 'note';
    this.slow(dir, { at: now, tool, ms, noted, signs: result.signs, text: UnknownBin.firstWord(event.text) });
    if (!noted) return;
    const seconds = Math.floor(ms / config.shell.units.s);
    return { hookSpecificOutput: {
      hookEventName: hook,
      additionalContext: 'wait-guard: this call ran ' + seconds +
        ' s and held a wait the guard could not measure. Run long waits in the background and end the turn.',
    } };
  }

  slow(dir, row) {
    try {
      const path = join(dir, 'slow.jsonl');
      const line = JSON.stringify(row) + '\n';
      const size = statSync(path, { throwIfNoEntry: false })?.size ?? 0;
      if (size + Buffer.byteLength(line) > clock.slowBytes) return;
      mkdirSync(dir, { recursive: true });
      appendFileSync(path, line);
    } catch {
      // A full or unavailable list must not suppress the agent's message.
    }
  }
}
