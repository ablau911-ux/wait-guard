import { ScriptLog } from './ScriptLog.mjs';
import { ShellReader } from './readers/ShellReader.mjs';
import { ScriptReader } from './readers/ScriptReader.mjs';
import { UnknownBin } from './UnknownBin.mjs';
import { PollWithRunningScript } from './stations/PollWithRunningScript.mjs';
import { PollWithNothingRunning } from './stations/PollWithNothingRunning.mjs';
import { BackgroundJob } from './stations/BackgroundJob.mjs';
import { MentionOnly } from './stations/MentionOnly.mjs';
import { EndlessFollow } from './stations/EndlessFollow.mjs';
import { TimerAsLimit } from './stations/TimerAsLimit.mjs';
import { LongInterval } from './stations/LongInterval.mjs';
import { BusyLoop } from './stations/BusyLoop.mjs';
import { PauseInLoop } from './stations/PauseInLoop.mjs';
import { PauseOfUnknownLength } from './stations/PauseOfUnknownLength.mjs';
import { LongPause } from './stations/LongPause.mjs';
import { ShortPause } from './stations/ShortPause.mjs';

const poll = [new PollWithRunningScript(), new PollWithNothingRunning()];
const pauses = [new BusyLoop(), new PauseInLoop(), new PauseOfUnknownLength(), new LongPause(), new ShortPause()];
const shell = [new BackgroundJob(), new MentionOnly(), new EndlessFollow(), ...pauses];
const script = [new MentionOnly(), new TimerAsLimit(), new LongInterval(), ...pauses];

// Stations return 'pass', a reason to block, or undefined to leave the item on the belt.
export class Belt {
  read(event) {
    if (event.kind === 'poll') {
      return [{ ...new ScriptLog(event).read(), now: event.now, text: event.tool }];
    }
    if (event.kind === 'shell') return new ShellReader().read(event.text, { background: event.background });
    return new ScriptReader().read(event.text);
  }

  sort(event, signs) {
    const facts = this.read(event);
    let total = 0;
    for (const item of facts) {
      if (item.type === 'pause' && !item.background && !item.limit && Number.isFinite(item.ms * item.count)) {
        // Only the increase in a group's longest branch contributes to its
        // parent. Nested parallel groups feed their enclosing member first.
        let added = item.ms * item.count;
        for (let branch = item.branch; branch && added > 0; branch = branch.group.parent) {
          branch.elapsed += added;
          added = Math.max(0, branch.elapsed - branch.group.longest);
          branch.group.longest += added;
        }
        total += added;
      }
    }

    const result = { kind: event.kind, signs, bin: 'pass', items: [] };
    const unknown = new UnknownBin();
    for (const item of facts) {
      const stations = event.kind === 'poll' ? poll : item.shell ? shell : script;
      let answer;
      for (const station of stations) {
        const vote = station.check(item, total);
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
    return result;
  }
}
