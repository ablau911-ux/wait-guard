import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './HookEvent.mjs';

export class UnknownBin {
  note({ now, tool, dir, explain }, signs, item) {
    const text = item.text.slice(0, config.previewChars);
    if (!explain) {
      mkdirSync(dir, { recursive: true });
      const line = JSON.stringify({ at: now, tool, signs, text });
      appendFileSync(join(dir, 'unknown.jsonl'), line + '\n');
    }
    return { station: this.constructor.name, bin: 'note', text };
  }
}
