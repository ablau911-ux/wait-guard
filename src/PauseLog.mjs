import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { config, ScriptLog } from './HookEvent.mjs';

// The pauses a caller was allowed to start, one row per call: [PAUSE, start, ms].
// The rows share the caller's day logs with the script rows; ScriptHistory
// skips them because the second field is a time, not an id.
// Pauses split over several calls add up while each call starts within
// chainGapMs of the end of the pause before it (a gap of zero or less chains).
export class PauseLog {
  constructor(event) {
    this.event = event;
  }

  // The chain that runs into a call starting now: { ms, calls }.
  earlier() {
    let start = this.event.now;
    const chain = { ms: 0, calls: 0 };
    const rows = this.tail();
    const session = this.event.sessionEvent();
    // Scoped callers keep separate pause totals but share the session's turn boundary.
    const reset = session === this.event ? undefined :
      new PauseLog(session).tail().findLast(row => row.reset);
    for (let k = rows.length - 1; k >= 0; k--) {
      const { at, ms } = rows[k];
      if (rows[k].reset || at < reset?.at) break;
      if (start - (at + ms) > config.chainGapMs) break;
      chain.ms += ms;
      chain.calls++;
      start = at;
    }
    return chain;
  }

  append(ms) {
    ScriptLog.write(this.event, [config.records.pause, this.event.now, ms]);
  }

  // The day before first, then today, as one stream: a chain of pauses that runs across UTC midnight stays whole
  // (issue #118). Older day logs are never opened, as in ScriptHistory. The row cap applies to the two days together.
  tail() {
    const rows = [this.event.logPath(1), this.event.logPath(0)].flatMap(path => PauseLog.dayTail(path));
    return rows.slice(-config.pauseRows);
  }

  // The rows in the last pauseTailBytes of one day's log: the file grows with every call, so it is never read whole.
  static dayTail(path) {
    if (!path) return [];
    let fd;
    try {
      fd = openSync(path, 'r');
      const { size } = fstatSync(fd);
      const length = Math.min(size, config.pauseTailBytes);
      const buffer = Buffer.alloc(length);
      const read = readSync(fd, buffer, 0, length, size - length);
      const rows = [];
      // The first line may be cut in two; it fails to decode and is skipped.
      for (const line of buffer.toString('utf8', 0, read).split('\n')) {
        const row = PauseLog.decode(line);
        if (row) rows.push(row);
      }
      return rows;
    } catch {
      // A missing day is normal. As in round 5, missing or unreadable state is no evidence.
      return [];
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }

  static decode(line) {
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      return;
    }
    if (!Array.isArray(row) || row.length !== config.recordFields) return;
    const [, at, ms] = row;
    if (row[0] === config.records.reset && Number.isFinite(at) && ms === 0) return { at, reset: true };
    if (row[0] !== config.records.pause) return;
    if (Number.isFinite(at) && Number.isFinite(ms) && ms > 0) return { at, ms };
  }
}
