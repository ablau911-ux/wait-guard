import { config } from '../HookEvent.mjs';

export class ShortPause {
  check(item, total) {
    if (item.type === 'pause' && total < config.waitMs) return 'pass';
  }
}
