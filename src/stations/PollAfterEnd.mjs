import { config } from '../HookEvent.mjs';

export class PollAfterEnd {
  check(item) {
    for (const { at, offset } of item.ends) {
      if (item.now - at <= config.afterEndMs && item.log.claim(offset)) return 'pass';
    }
  }
}
