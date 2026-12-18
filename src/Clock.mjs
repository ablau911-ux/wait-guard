import { appendFileSync, closeSync, fstatSync, mkdirSync, openSync, readSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './HookEvent.mjs';
import { JsonId } from './JsonId.mjs';

const { clock } = config;

// Read back from the last append. Usually the first block has the START.
// Split on bytes so an id or a UTF-8 character can straddle two reads.
function* newestFirst(path) {
  const fd = openSync(path, 'r');
  try {
    let end = fstatSync(fd).size;
    let parts = [];
    while (end > 0) {
      const size = Math.min(end, clock.readBytes);
      const chunk = Buffer.allocUnsafe(size);
      end -= size;
      if (readSync(fd, chunk, 0, size, end) !== size) return;
      let right = size;
      while (right > 0) {
        const newline = chunk.lastIndexOf('\n', right - 1);
        parts.push(chunk.subarray(newline + 1, right));
        if (newline < 0 && end > 0) break;
        const line = parts.length === 1 ? parts[0] : Buffer.concat(parts.reverse());
        if (line.length) yield line.toString('utf8');
        parts = [];
        right = newline;
      }
    }
  } finally {
    closeSync(fd);
  }
}

export class Clock {
  record(event, result) {
    const { dir, tool, now, hook } = event;
    if (!clock.tools.includes(tool) || event.background || result.background) return;
    if (hook !== 'PreToolUse' && !config.endEvents.includes(hook)) return;
    if (event.kind === 'shell' && !result.signs.length) {
      // The net skips ordinary work, including job launches without waits.
      const text = event.text.trim();
      if (config.backgroundTools.includes(tool) && /(?<![&|\\])&$/.test(text)) return;
      if (text.endsWith('}') && /^[^\s{]+/.exec(text)?.[0].toLowerCase() === config.shell.job) return;
    }
    // Preserve the original one-file REPL contract for callers without a transcript.
    if (tool === config.scriptTool && !event.raw.transcript_path) return;
    const id = JsonId.encode(event.raw.tool_use_id);
    if (!id) return;
    const caller = event.callerKey();
    if (!caller) return;
    const today = 'clock-' + new Date(now).toISOString().split('T')[0] + '.jsonl';
    if (hook === 'PreToolUse') {
      const row = { kind: clock.start, caller, tool_use_id: id, at: now, tool,
        noted: result.bin === 'note', signs: result.signs, text: event.text.slice(0, config.previewChars) };
      mkdirSync(dir, { recursive: true });
      appendFileSync(join(dir, today), JSON.stringify(row) + '\n');
      return;
    }

    const start = this.find(dir, today, caller, id, tool);
    if (!start) return;
    const ms = now - start.at;
    if (!Number.isFinite(ms) || ms < clock.limitMs) return;
    const { noted, signs, text } = start;
    this.slow(dir, { at: now, tool, ms, noted, signs, text: text.slice(0, config.previewChars) });
    if (!noted) return;
    const seconds = Math.floor(ms / config.shell.units.s);
    return { hookSpecificOutput: {
      hookEventName: hook,
      additionalContext: 'wait-guard: this call ran ' + seconds +
        ' s and held a wait the guard could not measure. Run long waits in the background and end the turn.',
    } };
  }

  find(dir, today, caller, id, tool) {
    // A call may cross midnight. Only the clock's own daily files qualify.
    const days = readdirSync(dir).filter(name => /^clock-\d{4}-\d\d-\d\d\.jsonl$/.test(name) && name <= today);
    for (const name of days.sort().reverse()) {
      for (const line of newestFirst(join(dir, name))) {
        let row;
        try {
          row = JSON.parse(line);
        } catch {
          continue;
        }
        if (row?.kind === clock.start && row.caller === caller && row.tool_use_id === id &&
            row.tool === tool && Number.isFinite(row.at) && typeof row.noted === 'boolean' &&
            typeof row.text === 'string' && Array.isArray(row.signs) &&
            row.signs.every(sign => typeof sign === 'string')) return row;
      }
    }
  }

  slow(dir, row) {
    try {
      const path = join(dir, 'slow.jsonl');
      const line = JSON.stringify(row) + '\n';
      const size = statSync(path, { throwIfNoEntry: false })?.size ?? 0;
      if (size + Buffer.byteLength(line) <= clock.slowBytes) appendFileSync(path, line);
    } catch {
      // A full or unavailable list must not suppress the agent's message.
    }
  }
}
