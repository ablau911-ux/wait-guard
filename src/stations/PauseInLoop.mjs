import { config } from '../HookEvent.mjs';

const second = config.shell.units.s;
const inSeconds = ms => Number((ms / second).toFixed(3));

// The reason names the case that applied, so the agent knows what to change.
// Its words, with {rounds} {pause} {total} {limit} holes, live in config.reasons.
export class PauseInLoop {
  check(item) {
    if (item.type !== 'pause' || !item.loop) return;
    const words = config.reasons.PauseInLoop;
    if (!Number.isFinite(item.count)) return words.unknown;
    const total = item.count * item.ms;
    if (total >= config.waitMs) {
      const values = { rounds: item.count, pause: inSeconds(item.ms), total: inSeconds(total), limit: inSeconds(config.waitMs) };
      return words.known.replace(/\{(\w+)\}/g, (hole, name) => values[name]);
    }
  }
}
