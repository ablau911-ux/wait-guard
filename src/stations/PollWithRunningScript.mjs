import { config } from '../HookEvent.mjs';

export class PollWithRunningScript {
  check(item) {
    const { lastStart, open, now } = item;
    if (Math.abs(now - lastStart) <= config.pairMs) return 'pass';
    for (const start of open.values()) {
      if (now - start <= config.scriptMaxMs) return 'pass';
    }
  }
}
