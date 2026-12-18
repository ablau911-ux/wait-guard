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
    this.hook = hook_event_name;
    this.kind = this.kindOf(hook_event_name);
    this.text = '';
    this.background = false;
    if (hook_event_name === 'PreToolUse') {
      if (typeof tool_name === 'string' && Object.hasOwn(config.doors, tool_name)) {
        this.door(config.doors[tool_name], tool_input ?? {});
      } else if (this.kind === 'shell' || this.kind === 'script') {
        const source = this.kind === 'script' ? tool_input?.code : tool_input?.command;
        if (typeof source === 'string') this.text = source;
        this.background = this.kind === 'shell' && tool_input?.run_in_background === true;
      }
      if (this.text.length > config.maxSourceChars) this.text = '';
    }
    const clock = process.env.WAIT_GUARD_NOW;
    this.now = clock?.trim() && Number.isFinite(Number(clock)) ? Number(clock) : Date.now();
    this.dir = process.env.WAIT_GUARD_STATE_DIR || join(tmpdir(), 'wait-guard');
  }

  door(rule, input) {
    if (Object.entries(rule.ignore ?? {}).some(([key, values]) => values.includes(input[key]))) return;
    this.background = Object.entries(rule.background ?? {}).some(([key, value]) => input[key] === value);
    const language = input[rule.language];
    if (rule.language && (typeof language !== 'string' || !Object.hasOwn(rule.readers, language))) return;
    const reader = rule.language ? rule.readers[language] : rule;
    this.kind = reader.kind;
    this.powershell = reader.powershell;
    this.interpreter = reader.interpreter;

    const source = input[rule.field];
    if (rule.batch && Array.isArray(source)) {
      this.commands = source.filter(value => typeof value === 'string' && value.length);
      // A trailing line continuation must not fuse two commands in the net.
      this.text = this.commands.join('\n\n');
    } else if (this.kind === 'pause') {
      const condition = source?.[rule.condition];
      const limit = typeof condition === 'string' ? source[condition]?.[rule.timeout] : undefined;
      if (Number.isFinite(limit) && limit >= 0) this.ms = limit;
      this.text = [rule.field, typeof condition === 'string' ? condition : '', rule.timeout].join('.') +
        (this.ms === undefined ? '' : '=' + this.ms);
    } else if (typeof source === 'string') {
      this.text = source;
      if (rule.args && Array.isArray(input[rule.args])) {
        this.argv = [source, ...input[rule.args].filter(value => typeof value === 'string')];
        this.text = this.argv.join(' ');
      }
    }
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
    const key = this.callerKey();
    return key ? join(this.dir, key + '.log') : '';
  }

  callerKey() {
    const { session_id, agent_id, transcript_path } = this.raw;
    if (typeof session_id !== 'string' || !session_id) return '';
    const prefix = session_id.slice(0, config.prefixChars).replace(/[^a-zA-Z0-9_-]/g, '_');
    try {
      // Preserve the existing outer field order and sort only nested values.
      const caller = { session_id, agent_id, transcript_path };
      const identity = JSON.stringify(caller, (key, value) =>
        value === caller ? caller : JsonId.sorted(key, value));
      const hash = createHash('sha256').update(identity).digest('hex').slice(0, config.hashChars);
      return prefix + '-' + hash;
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
    if (event.tool !== config.scriptTool || !kind || event.explain) return;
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
