import { config } from '../HookEvent.mjs';

export class PollWithRunningScript {
  check(item) {
    // A status read of a durable job passes unless this caller already received that job's end.
    // A job this caller has no record of passes too: the guard cannot know it ended.
    if (item.job) return item.ended ? undefined : 'pass';
    const { lastStart, lastToolEnd, open, now, undelivered } = item;
    // An end is never a delivery (issue #117): a Poll passes after one until a Poll reply is collected at or after it.
    const age = now - undelivered;
    if (age >= -config.pairMs && age <= config.undeliveredMs) return 'pass';
    if (Math.abs(now - lastStart) <= config.pairMs) return 'pass';
    // MCP results may finish after the 3 s start window but still need delivery.
    if (Math.abs(now - lastToolEnd) <= config.pairMs) return 'pass';
    for (const start of open.values()) {
      if (now - start <= config.scriptMaxMs) return 'pass';
    }
  }
}
