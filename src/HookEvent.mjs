import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonId } from './JsonId.mjs';

export const config = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));

export class HookEvent {
  constructor(event, explain) {
    const { hook_event_name = 'PreToolUse', tool_name, tool_input } = event;
    this.raw = event;
    this.explain = explain;
    this.tool = tool_name;
    this.kind = this.kindOf(hook_event_name);
    const source = this.kind === 'script' ? tool_input?.code : tool_input?.command;
    this.text = typeof source === 'string' && source.length <= config.maxSourceChars ? source : '';
    this.background = tool_input?.run_in_background === true;
    const clock = process.env.WAIT_GUARD_NOW;
    this.now = clock?.trim() && Number.isFinite(Number(clock)) ? Number(clock) : Date.now();
    this.dir = process.env.WAIT_GUARD_STATE_DIR || join(tmpdir(), 'wait-guard');
  }

  kindOf(hook) {
    if (hook === 'PreToolUse') {
      if (this.tool === 'Poll') return 'poll';
      if (this.tool === 'REPL') return 'script';
      if (config.shellTools.includes(this.tool)) return 'shell';
    }
    if (this.tool === 'REPL' && config.endEvents.includes(hook)) return 'script-end';
    return 'other';
  }

  // Persist accepted script events even on a net miss. This keeps the reader
  // for the caller's history off the path of an ordinary script start.
  appendRecord() {
    const kind = config.records[this.kind];
    if (!kind || this.explain) return;
    const path = this.logPath();
    if (!path) return;
    const record = [kind, JsonId.encode(this.raw.tool_use_id), this.now];
    mkdirSync(this.dir, { recursive: true });
    // One O_APPEND write, including the separator, even for a large id.
    // A torn previous record cannot swallow the new one.
    appendFileSync(path, Buffer.from('\n' + JSON.stringify(record)));
  }

  logPath() {
    const { session_id, agent_id, transcript_path } = this.raw;
    if (typeof session_id !== 'string' || !session_id) return '';
    const prefix = session_id.slice(0, config.prefixChars).replace(/[^a-zA-Z0-9_-]/g, '_');
    try {
      // Preserve the existing outer field order and sort only nested values.
      const caller = { session_id, agent_id, transcript_path };
      const identity = JSON.stringify(caller, (key, value) =>
        value === caller ? caller : JsonId.sorted(key, value));
      const hash = createHash('sha256').update(identity).digest('hex').slice(0, config.hashChars);
      return join(this.dir, prefix + '-' + hash + '.log');
    } catch {
      // An unserialisable caller supplies no evidence for a Poll.
      return '';
    }
  }
}
