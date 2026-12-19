import { config } from '../HookEvent.mjs';

export class LongInterval {
  check(item) {
    if (item.type !== 'interval') return;
    if (item.promise) return 'awaited interval has no known completion bound';
    // A heartbeat reports progress while the script awaits real work. It is not a poll.
    if (item.heartbeat) return 'pass';
    if (!Number.isFinite(item.ms) || item.ms >= config.intervalMs) return 'long or unreadable interval';
    return 'pass';
  }
}
