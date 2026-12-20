import { config } from './HookEvent.mjs';
import { ScriptHistory } from './ScriptLog.mjs';
import { ShellReader } from './readers/ShellReader.mjs';
import { ScriptReader } from './readers/ScriptReader.mjs';
import { UnknownBin } from './UnknownBin.mjs';
import { PollWithRunningScript } from './stations/PollWithRunningScript.mjs';
import { PollWithNothingRunning } from './stations/PollWithNothingRunning.mjs';
import { BackgroundJob } from './stations/BackgroundJob.mjs';
import { MentionOnly } from './stations/MentionOnly.mjs';
import { OversizedSource } from './stations/OversizedSource.mjs';
import { EndlessFollow } from './stations/EndlessFollow.mjs';
import { TimerAsLimit } from './stations/TimerAsLimit.mjs';
import { LongInterval } from './stations/LongInterval.mjs';
import { BusyLoop } from './stations/BusyLoop.mjs';
import { PauseInLoop } from './stations/PauseInLoop.mjs';
import { PauseOfUnknownLength } from './stations/PauseOfUnknownLength.mjs';
import { LongPause } from './stations/LongPause.mjs';
import { ShortPause } from './stations/ShortPause.mjs';

const poll = [new PollWithRunningScript(), new PollWithNothingRunning()];
const oversized = [new OversizedSource()];
const longPause = new LongPause();
const pauses = [new BusyLoop(), new PauseInLoop(), new PauseOfUnknownLength(), longPause, new ShortPause()];
const shell = [new BackgroundJob(), new MentionOnly(), new EndlessFollow(), ...pauses];
const script = [new MentionOnly(), new TimerAsLimit(), new LongInterval(), ...pauses];

// Stations return 'pass', a reason to block, or undefined to leave the item on the belt.
export class Belt {
  read(event) {
    if (event.kind === 'poll') {
      return [{ ...new ScriptHistory(event).read(), now: event.now, text: event.tool }];
    }
    if (event.oversize) return [{ oversize: event.oversize, text: '' }];
    if (event.background) return [{ shell: true, background: true, text: event.text }];
    if (event.kind === 'pause') {
      const type = event.ms === undefined ? 'unknown' : 'pause';
      return [{ type, ms: event.ms, count: 1, text: event.text }];
    }
    if (event.kind === 'script') {
      // Process-backed script tools wait for referenced Node timers at exit.
      // The persistent REPL returns without waiting for those callbacks.
      return new ScriptReader().read(event.text, { processTimers: event.tool !== config.scriptTool });
    }
    if (event.commands) {
      // Each command has its own quoting, variables and control flow. Only
      // the elapsed time is shared, through LongPause.total below.
      return event.commands.flatMap(text => new ShellReader().read(text, {}, event.tool));
    }
    return new ShellReader().read(event.text, {}, event.tool, event);
  }

  sort(event, signs) {
    const facts = this.read(event);
    const total = longPause.total(facts);
    const earlier = longPause.earlier(event, total);

    const result = { kind: event.kind, signs, bin: 'pass', items: [] };
    if (!event.explain && facts.length && facts.every(item => item.background)) result.background = true;
    const unknown = new UnknownBin();
    for (const item of facts) {
      const stations = event.kind === 'poll' ? poll : item.oversize ? oversized : item.shell ? shell : script;
      let answer;
      for (const station of stations) {
        const vote = station.check(item, total, earlier);
        if (!vote) continue;
        answer = { station: station.constructor.name, bin: vote === 'pass' ? 'pass' : 'block', text: item.text };
        if (answer.bin === 'block' && !event.explain) answer.reason = vote;
        break;
      }
      answer ??= unknown.note(event, signs, item);
      if (event.explain || (answer.bin === 'block' && result.bin !== 'block')) result.items.push(answer);
      if (answer.bin === 'block') {
        result.bin = 'block';
      } else if (answer.bin === 'note' && result.bin === 'pass') result.bin = 'note';
    }
    unknown.flush(event);
    // wait-guard.mjs files an allowed pause, so the next call adds it up.
    if (total > 0 && result.bin !== 'block' && !event.explain) {
      result.pause = total;
      if (earlier.used) result.used = earlier.used;
      if (event.tool === config.scriptTool) result.steps = new Set(facts.map(item => item.step).filter(Boolean));
    }
    return result;
  }
}
