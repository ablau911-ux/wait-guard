import { readFileSync } from 'node:fs';
import { ScriptLog } from './HookEvent.mjs';

export class ScriptHistory {
  constructor(event) {
    this.path = event.logPath();
  }

  read() {
    const state = { open: new Map(), lastStart: -Infinity, lastToolEnd: -Infinity, undelivered: -Infinity };
    let lastCollect = -Infinity;
    let lastSettled = -Infinity;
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
        row = ScriptLog.decode(line);
      } catch {
        continue;
      }
      if (!row) continue;
      const { start, id, at, tool, collect } = row;
      if (collect) {
        lastCollect = Math.max(lastCollect, at);
        continue;
      }
      if (!start && !tool && state.open.has(id)) lastSettled = Math.max(lastSettled, at);
      // Only a completion paired to an accepted start can open a delivery window.
      if (tool && !start && state.open.has(id)) {
        state.lastToolEnd = Math.max(state.lastToolEnd, at);
      }
      if (start) {
        // Keep the youngest open start per id, even after a clock change.
        state.open.set(id, Math.max(state.open.get(id) ?? -Infinity, at));
        state.lastStart = at;
      } else {
        state.open.delete(id);
      }
    }
    // Compare event times, not append order: end hooks can finish out of order.
    // A settled script stays undelivered until a Poll collects after its end,
    // whether or not an earlier Poll collected while it ran.
    if (lastCollect < lastSettled) state.undelivered = lastSettled;
    return state;
  }
}
