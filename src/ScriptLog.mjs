import { readFileSync } from 'node:fs';
import { config } from './HookEvent.mjs';

export class ScriptLog {
  constructor(event) {
    this.path = event.logPath();
  }

  read() {
    const state = { open: new Map(), lastStart: -Infinity };
    if (!this.path) return state;
    let log;
    try {
      log = readFileSync(this.path, 'utf8');
    } catch {
      // As in round 5, a Poll needs evidence even when storage is down.
      return state;
    }

    // Scan in file order without allocating an array of every line.
    for (let from = 0; from < log.length;) {
      const next = log.indexOf('\n', from);
      const line = log.slice(from, next < 0 ? log.length : next);
      from += line.length + 1;
      if (!line) continue;
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        continue;
      }
      if (!Array.isArray(row) || row.length !== config.recordFields) continue;
      const [kind, id, at] = row;
      if (typeof id !== 'string' || !Number.isFinite(at)) continue;
      if (kind === config.records.script) {
        // Keep the youngest open start per id, even after a clock change.
        state.open.set(id, Math.max(state.open.get(id) ?? -Infinity, at));
        state.lastStart = at;
      } else if (kind === config.records['script-end']) {
        state.open.delete(id);
      }
    }
    return state;
  }
}
