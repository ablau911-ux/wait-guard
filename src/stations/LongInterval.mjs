import { config } from '../HookEvent.mjs';

export class LongInterval {
  check(item) {
    if (item.type !== 'interval') return;
    if (item.promise) return 'awaited interval has no known completion bound';
    if (!Number.isFinite(item.ms) || item.ms >= config.intervalMs) return 'long or unreadable interval';
    return 'pass';
  }
}
