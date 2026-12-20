import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonId } from './JsonId.mjs';

export const config = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));

export class HookEvent {
  constructor(event, explain) {
    const { hook_event_name = 'PreToolUse', tool_name } = event;
    this.raw = event;
    this.explain = explain;
    this.tool = tool_name;
    this.hook = hook_event_name;
    this.kind = tool_name === config.scriptTool && config.endEvents.includes(this.hook) ? 'script-end' : 'other';
    this.text = '';
    this.background = false;
    this.jobKey = '';
    // Codex keeps no call log, so it cannot tell a running job from a finished one.
    this.stateless = process.argv.includes('--codex');
    if (this.hook === 'PreToolUse') this.readInput();
    const clock = process.env.WAIT_GUARD_NOW;
    this.now = clock?.trim() && Number.isFinite(Number(clock)) ? Number(clock) : Date.now();
    this.dir = process.env.WAIT_GUARD_STATE_DIR || join(tmpdir(), 'wait-guard');
  }

  readInput() {
    const { tool_name: tool, tool_input: input } = this.raw;
    if (typeof tool === 'string' && Object.hasOwn(config.doors, tool)) {
      this.door(config.doors[tool], input ?? {});
    } else if (tool === config.pollTool) {
      this.kind = 'poll';
    } else if (tool === config.scriptTool) {
      this.kind = 'script';
      if (typeof input?.code === 'string') this.text = input.code;
    } else if (config.shellTools.includes(tool)) {
      this.kind = 'shell';
      if (typeof input?.command === 'string') this.text = input.command;
      this.background = config.backgroundValues.includes(input?.run_in_background);
    }
    if (this.text.length > config.maxSourceChars) {
      // Unreadable source is refused (OversizedSource). A background run is never read.
      this.oversize = this.background ? 0 : this.text.length;
      this.text = '';
    }
  }

  door(rule, input) {
    // A status read of a named durable job is a Poll of that job. ScriptLog.job keeps the job's record.
    // A status read that names no job is no Poll.
    const { job } = rule;
    if (!this.stateless && job && input[job.operation] === job.poll && typeof input[job.id] === 'string' && input[job.id]) {
      this.kind = 'poll';
      this.jobKey = ScriptLog.jobKey(this.tool, input[job.id]);
      return;
    }
    if (Object.entries(rule.ignore ?? {}).some(([key, values]) => values.includes(input[key]))) return;
    this.background = Object.entries(rule.background ?? {}).some(([key, value]) => input[key] === value);
    let reader = rule;
    if (rule.language) {
      const language = input[rule.language];
      const known = typeof language === 'string' && Object.hasOwn(rule.readers, language);
      reader = rule.readers[known ? language : rule.defaultReader];
    }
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

  // One log per caller per UTC day, named <callerKey>.<YYYY-MM-DD>.log. The day
  // comes from the event clock, so a test clock stays deterministic. daysBack 1
  // is the day before. A clock outside the Date range has no day and no log.
  logPath(daysBack = 0) {
    const key = this.callerKey();
    const day = new Date(this.now);
    day.setUTCDate(day.getUTCDate() - daysBack);
    if (!key || Number.isNaN(day.getTime())) return '';
    return join(this.dir, key + '.' + day.toISOString().slice(0, 10) + '.log');
  }

  sessionEvent() {
    const { session_id, agent_id, transcript_path } = this.raw;
    if (agent_id === undefined && transcript_path === undefined) return this;
    return Object.assign(Object.create(HookEvent.prototype), this, { raw: { session_id } });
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
    if (event.explain) return;
    const trackedTool = typeof event.tool === 'string' &&
      config.pollSources.some(prefix => event.tool.startsWith(prefix));
    const collected = event.tool === config.pollTool && event.hook === 'PostToolUse';
    const job = ScriptLog.job(event);
    if (event.tool !== config.scriptTool && !trackedTool && !collected && !job) return;
    const phase = event.hook === 'PreToolUse' ? 'start' :
      config.endEvents.includes(event.hook) ? 'end' : undefined;
    if (!phase) return;
    if (!event.logPath()) return;
    const id = JsonId.encode(event.raw.tool_use_id);
    const { tool_response: response } = event.raw;
    const rows = [];
    if (job) {
      rows.push(...job);
    } else if (collected) {
      // A Poll delivers the scripts its result reports as settled, and nothing else.
      rows.push([config.records['poll-end'], id, event.now]);
      for (const number of ScriptLog.settled(response)) rows.push([config.records.settle, number, event.now]);
    } else if (!trackedTool && phase === 'end') {
      const number = ScriptLog.dispatched(response);
      if (number) {
        // An async REPL call returns a receipt at dispatch; its script still runs.
        rows.push([config.records.dispatch, id, event.now, number]);
      } else {
        // An end is never a delivery (issue #117). This hook fires when the script settles; the model has not seen the
        // result yet, and it reaches the model in a later Poll reply. Only that reply's COLLECT delivers it.
        rows.push([config.records['script-end'], id, event.now]);
      }
    } else {
      rows.push([config.records[trackedTool ? 'tool-' + phase : 'script'], id, event.now]);
    }
    ScriptLog.write(event, ...rows);
  }

  // One append with a leading separator survives a torn previous record.
  static write(event, ...records) {
    const path = event.logPath();
    if (!path) return;
    mkdirSync(event.dir, { recursive: true });
    appendFileSync(path, Buffer.from(records.map(record => '\n' + JSON.stringify(record)).join('')));
  }

  // The key of a durable job's record in the call log.
  static jobKey(tool, id) {
    return tool + ':' + id;
  }

  // The rows a durable shell job call leaves, or undefined. The reply that starts a job writes its start row.
  // A status reply that shows the job ended writes its end row, and that reply is its delivery. A reply that
  // says nothing about the job's end writes nothing. Only a status read of the named job sees these rows.
  static job(event) {
    const rule = Object.hasOwn(config.doors, event.tool) ? config.doors[event.tool].job : undefined;
    if (!rule || event.hook !== 'PostToolUse') return;
    const input = event.raw.tool_input;
    const operation = input?.[rule.operation] ?? rule.default;
    const starts = rule.starts.includes(operation);
    if (!starts && operation !== rule.poll) return;
    const reply = ScriptLog.record(event.raw.tool_response, operation, rule);
    const id = reply?.id ?? input[rule.id];
    if (typeof id !== 'string' || !id) return;
    const ended = rule.ended.includes(reply?.state);
    if (starts !== ended) return [[config.records[starts ? 'job-start' : 'job-end'], ScriptLog.jobKey(event.tool, id), event.now]];
  }

  // The id and state of the record a reply describes: <operation>.<record> in its JSON text.
  static record(response, operation, rule) {
    const candidates = [response];
    for (const text of ScriptLog.strings(response)) {
      if (!/^\s*\{/.test(text)) continue;
      try {
        candidates.push(JSON.parse(text));
      } catch {
        // Plain text, such as an error message, describes no job.
      }
    }
    for (const candidate of candidates) {
      const record = candidate?.[operation]?.[rule.record];
      if (record && typeof record === 'object') return { id: record[rule.id], state: record[rule.state] };
    }
  }

  // Every string inside a tool response, whatever its JSON shape.
  static *strings(value, depth = 0) {
    if (typeof value === 'string') {
      yield value;
    } else if (value && typeof value === 'object' && depth < config.maxDepth) {
      for (const item of Object.values(value)) yield* ScriptLog.strings(item, depth + 1);
    }
  }

  // The eval number in an async dispatch receipt such as "(dispatched #569)".
  static dispatched(response) {
    const receipt = new RegExp(config.replAsync.dispatched);
    for (const text of ScriptLog.strings(response)) {
      const number = receipt.exec(text)?.[1];
      if (number) return number;
    }
  }

  // The eval numbers of the settled-script events a Poll result carries.
  static settled(response) {
    const { event, settled, number: numberPattern } = config.replAsync;
    const tags = new RegExp(event, 'g');
    const conditions = settled.map(pattern => new RegExp(pattern));
    const numberOf = new RegExp(numberPattern);
    const found = new Set();
    for (const text of ScriptLog.strings(response)) {
      for (const [tag] of text.matchAll(tags)) {
        if (!conditions.every(condition => condition.test(tag))) continue;
        const number = numberOf.exec(tag)?.[1];
        if (number) found.add(number);
      }
    }
    return found;
  }

  static decode(line) {
    const row = JSON.parse(line);
    if (!Array.isArray(row)) return;
    const [kind, id, at, number] = row;
    if (typeof id !== 'string' || !Number.isFinite(at)) return;
    // A dispatch row has one more field: the eval number its settle will name.
    if (kind === config.records.dispatch) {
      return row.length === config.recordFields + 1 && typeof number === 'string' ? { dispatch: number, id, at } : undefined;
    }
    if (row.length !== config.recordFields) return;
    if (kind === config.records.settle) return { settled: true, id, at };
    if (kind === config.records['poll-end']) return { collect: true, id, at };
    if (kind === config.records.script) return { start: true, id, at };
    if (kind === config.records['script-end']) return { start: false, id, at };
    if (kind === config.records['tool-start']) return { start: true, id, at, tool: true };
    if (kind === config.records['tool-end']) return { start: false, id, at, tool: true };
    if (kind === config.records['job-start']) return { start: true, id, at, job: true };
    if (kind === config.records['job-end']) return { start: false, id, at, job: true };
  }
}
