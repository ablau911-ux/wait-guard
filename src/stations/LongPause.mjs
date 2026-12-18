import { config } from '../HookEvent.mjs';

export class LongPause {
  check(item, total) {
    if (item.type === 'pause' && total >= config.waitMs) return 'combined pauses reach the limit';
  }
}
