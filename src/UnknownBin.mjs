import { appendFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './HookEvent.mjs';

export class UnknownBin {
  lines = [];

  note({ now, tool, hook, explain, privateInput }, signs, item) {
    const text = item.text.slice(0, config.previewChars);
    if (hook === 'PreToolUse' && !explain && !privateInput && this.lines.length < config.unknownLines) {
      this.lines.push(JSON.stringify({ at: now, tool, signs, text }));
    }
    return { station: this.constructor.name, bin: 'note', text };
  }

  flush({ dir }) {
    if (!this.lines.length) return;
    try {
      const path = join(dir, 'unknown.jsonl');
      if (statSync(path, { throwIfNoEntry: false })?.size >= config.unknownBytes) return;
      mkdirSync(dir, { recursive: true });
      appendFileSync(path, this.lines.join('\n') + '\n');
    } catch {
      // Notes are best effort. Storage failures never change a station's answer.
    }
  }
}
