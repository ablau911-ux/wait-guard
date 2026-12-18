import { config } from '../HookEvent.mjs';

export class PauseInLoop {
  check(item) {
    if (item.type !== 'pause' || !item.loop) return;
    if (!Number.isFinite(item.count) || item.count * item.ms >= config.waitMs) {
      return 'repeated pause reaches the limit or has no known count';
    }
  }
}
