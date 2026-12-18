import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { config } from './HookEvent.mjs';

export class ScriptLog {
  constructor(event) {
    this.event = event;
    this.path = event.logPath();
  }

  read() {
    const state = { open: new Map(), lastStart: -Infinity, ends: [] };
    if (!this.path) return state;
    let log;
    try {
      log = readFileSync(this.path, 'utf8');
    } catch {
      // As in round 5, a Poll needs evidence even when storage is down.
      return state;
    }

    let offset = 0;
    for (const line of log.split('\n')) {
      offset += line.length + 1;
      if (!line) continue;
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        continue;
      }
      if (!Array.isArray(row) || row.length !== config.recordFields) continue;
      const [kind, id, at] = row;
      if (typeof id !== 'string' || !Number.isFinite(at) || at > this.event.now) continue;
      if (kind === config.records.script) {
        state.open.set(id, at);
        state.lastStart = Math.max(state.lastStart, at);
      }
      if (kind === config.records['script-end'] && state.open.delete(id)) state.ends.push({ at, offset });
    }
    return state;
  }

  claim(offset) {
    // A log position identifies one matched END, even for reused ids or equal times.
    // Exclusive creation lets only one of two simultaneous Polls claim it.
    const path = this.path + '.' + offset + '.poll';
    if (this.event.explain) return !existsSync(path);
    try {
      appendFileSync(path, String(this.event.now) + '\n', { flag: 'ax' });
      return true;
    } catch (error) {
      if (error.code === 'EEXIST') return false;
      throw error;
    }
  }
}
