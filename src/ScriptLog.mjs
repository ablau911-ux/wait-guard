import { readFileSync } from 'node:fs';
import { ScriptLog } from './HookEvent.mjs';

export class ScriptHistory {
  constructor(event) {
    // Day before first, then today, read as one stream: a script started before
    // midnight is still open after it. Older day logs are never opened.
    this.paths = [event.logPath(1), event.logPath(0)];
    this.jobKey = event.jobKey;
  }

  static load(path) {
    try {
      return path ? readFileSync(path, 'utf8') : '';
    } catch {
      // A missing day is normal. As in round 5, a Poll needs evidence even when storage is down.
      return '';
    }
  }

  read() {
    const state = { open: new Map(), lastStart: -Infinity, lastToolEnd: -Infinity, undelivered: -Infinity, job: Boolean(this.jobKey), ended: false };
    let lastCollect = -Infinity;
    let lastSettled = -Infinity;
    // An async script is dispatched under one id and settled under its eval number.
    const dispatched = new Map();
    const settled = new Set();
    // The separator keeps a torn last record of one day from fusing with the next day.
    const log = this.paths.map(path => ScriptHistory.load(path)).join('\n');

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
      const { start, id, at, tool, collect, dispatch, job } = row;
      // A status read of a durable job judges that job's rows alone, and a Poll sees none. The job has ended
      // when its last row is an end: that status reply was its delivery.
      if (job || this.jobKey) {
        if (job && id === this.jobKey) state.ended = !start;
        continue;
      }
      if (collect) {
        lastCollect = Math.max(lastCollect, at);
        continue;
      }
      // A dispatch receipt is not an end, and a Poll result that names no settle collects nothing of it.
      if (dispatch) {
        dispatched.set(dispatch, id);
        continue;
      }
      if (row.settled) {
        settled.add(id);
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
    // The Poll that delivered a settle ends its script with no delivery window.
    for (const number of settled) state.open.delete(dispatched.get(number));
    // Compare event times, not append order: end hooks can finish out of order.
    // An end is never a delivery (issue #117): it stays undelivered until a collection at or after its time.
    if (lastCollect < lastSettled) state.undelivered = lastSettled;
    return state;
  }
}
