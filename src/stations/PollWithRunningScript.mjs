import { config } from '../HookEvent.mjs';

export class PollWithRunningScript {
  check(item) {
    const { lastStart, lastToolEnd, open, now } = item;
    if (Math.abs(now - lastStart) <= config.pairMs) return 'pass';
    // MCP results may finish after the 3 s start window but still need delivery.
    if (Math.abs(now - lastToolEnd) <= config.pairMs) return 'pass';
    for (const start of open.values()) {
      if (now - start <= config.scriptMaxMs) return 'pass';
    }
  }
}
