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
      if (this.tool === config.pollTool) return 'poll';
      if (this.tool === config.scriptTool) return 'script';
      if (config.shellTools.includes(this.tool)) return 'shell';
    }
    if (this.tool === config.scriptTool && config.endEvents.includes(hook)) return 'script-end';
    return 'other';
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

// Keep the record codec beside HookEvent so an accepted script with no
// signs can append a start without loading the poll reader or the belt.
export class ScriptLog {
  static append(event) {
    const kind = config.records[event.kind];
    if (!kind || event.explain) return;
    const path = event.logPath();
    if (!path) return;
    const record = [kind, JsonId.encode(event.raw.tool_use_id), event.now];
    mkdirSync(event.dir, { recursive: true });
    // One append with a leading separator survives a torn previous record.
    appendFileSync(path, Buffer.from('\n' + JSON.stringify(record)));
  }

  static decode(line) {
    const row = JSON.parse(line);
    if (!Array.isArray(row) || row.length !== config.recordFields) return;
    const [kind, id, at] = row;
    if (typeof id !== 'string' || !Number.isFinite(at)) return;
    if (kind === config.records.script) return { start: true, id, at };
    if (kind === config.records['script-end']) return { start: false, id, at };
  }
}
