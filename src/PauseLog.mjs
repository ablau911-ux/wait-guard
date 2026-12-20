import { createHash } from 'node:crypto';
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { config, ScriptLog } from './HookEvent.mjs';

const fingerprint = command => createHash('sha256').update(command).digest('hex').slice(0, config.hashChars);

// [PAUSE, start, ms, optional announced steps]. A zero duration records one consumed step.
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
    const key = this.event.kind === 'shell' && this.event.text ? fingerprint(this.event.text) : undefined;
    let consumed = 0;
    let chained = true;
    for (let k = rows.length - 1; k >= 0; k--) {
      const { at, ms } = rows[k];
      if (rows[k].reset || at < reset?.at) break;
      // Match across queue delays, even after the running sum has expired.
      if (!ms) {
        if (key && rows[k].steps === key) consumed++;
        continue;
      }
      if (key && rows[k].steps) {
        for (const [id, count] of rows[k].steps) {
          if (id !== key) continue;
          if (count > consumed) return { ms: 0, calls: 0, used: key };
          consumed -= count;
        }
      }
      if (start - (at + ms) > config.chainGapMs) chained = false;
      if (!chained) continue;
      chain.ms += ms;
      chain.calls++;
      start = at;
    }
    return chain;
  }

  append(ms, steps, used) {
    const row = [config.records.pause, this.event.now, used ? 0 : ms];
    if (used) row.push(used);
    else if (steps?.size) row.push(Array.from(steps, step => [fingerprint(step.command), step.count ?? 1]));
    ScriptLog.write(this.event, row);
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
    if (!Array.isArray(row) || !Number.isFinite(row[1])) return;
    const [, at, ms, steps] = row;
    if (row.length === config.recordFields + 1 && row[0] === config.records.pause) {
      if (ms === 0 && typeof steps === 'string') return { at, ms, steps };
      if (Number.isFinite(ms) && ms > 0 && Array.isArray(steps) &&
          steps.every(s => Array.isArray(s) && Number.isSafeInteger(s[1]) && s[1] > 0)) return { at, ms, steps };
    }
    if (row.length !== config.recordFields) return;
    if (row[0] === config.records.reset && Number.isFinite(at) && ms === 0) return { at, reset: true };
    if (row[0] !== config.records.pause) return;
    if (Number.isFinite(at) && Number.isFinite(ms) && ms > 0) return { at, ms };
  }
}
