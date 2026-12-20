import { config } from '../HookEvent.mjs';
import { PauseLog } from '../PauseLog.mjs';

const NOTHING_EARLIER = Object.freeze({ ms: 0, calls: 0 });

export class LongPause {
  total(facts) {
    // A branch adds its own work. A join contributes only its longest
    // branch. A shared helper contributes once to each caller, even when
    // the same caller invokes it twice. Fold leaves first without recursion.
    const nodes = new Map();
    const node = key => {
      if (!nodes.has(key)) nodes.set(key, { total: 0, pending: 0 });
      return nodes.get(key);
    };
    const root = node(undefined);
    let overlapping = 0;
    for (const item of facts) {
      if (item.type !== 'pause' || item.background || item.limit) continue;
      const elapsed = item.ms * item.count;
      if (item.unawaited) overlapping = Math.max(overlapping, Number.isFinite(elapsed) ? elapsed : 0);
      else if (Number.isFinite(elapsed)) node(item.branch).total += elapsed;
    }
    // Map iteration visits the enclosing groups added during this pass.
    for (const [key, value] of nodes) {
      if (!key) continue;
      const parents = key.group ? [key.group] : key.callers ?? [key.parent];
      value.parents = parents.map(node);
      value.parallel = Boolean(key.group);
      for (const parent of value.parents) parent.pending++;
    }
    const ready = [];
    for (const value of nodes.values()) if (!value.pending) ready.push(value);
    while (ready.length) {
      const value = ready.pop();
      for (const parent of value.parents ?? []) {
        if (value.parallel) parent.total = Math.max(parent.total, value.total);
        else parent.total += value.total;
        if (!--parent.pending) ready.push(parent);
      }
    }
    return Math.max(root.total, overlapping);
  }

  // Pauses of earlier calls of the same caller that run into this call. Read
  // only at the start of a call, and only for a pause the call can still allow.
  earlier(event, total) {
    if (event.hook !== 'PreToolUse' || !(total > 0 && total < config.waitMs)) return NOTHING_EARLIER;
    return new PauseLog(event).earlier(total);
  }

  check(item, total, earlier = NOTHING_EARLIER) {
    if (item.type !== 'pause') return;
    if (total >= config.waitMs) return 'combined pauses reach the limit';
    if (earlier.ms + total >= config.waitMs) {
      const seconds = Math.round((earlier.ms + total) / config.shell.units.s);
      return 'pauses add up to ' + seconds + ' s across ' + (earlier.calls + 1) + ' calls';
    }
  }
}
