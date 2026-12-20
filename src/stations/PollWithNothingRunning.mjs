import { config } from '../HookEvent.mjs';

export class PollWithNothingRunning {
  check(item) {
    if (item.job) return 'this caller already received the end of that job';
    return config.reasons.PollWithNothingRunning;
  }
}
