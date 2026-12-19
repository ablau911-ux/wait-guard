import { appendFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './HookEvent.mjs';

export class UnknownBin {
  lines = [];

  // A list on disk keeps the first word of a call and nothing after it: the rest of a command or a script can
  // hold a secret. A word with "=" is an assignment (TOKEN=abc), never a tool name, so it is skipped.
  // No such word gives ''. The slow list of Clock.mjs stores its text the same way.
  static firstWord(text) {
    let word = '', quote = '', escaped = false;
    for (const char of text) {
      if (escaped) {
        word += char;
        escaped = false;
      } else if (char === '\\' && quote !== "'" || char === '`' && quote !== "'") {
        word += char;
        escaped = true;
      } else if (quote) {
        word += char;
        if (char === quote) quote = '';
      } else if (char === '"' || char === "'") {
        quote = char;
        word += char;
      } else if (/\s/.test(char)) {
        if (word && !word.includes('=')) return word.slice(0, config.firstWordChars);
        word = '';
      } else {
        word += char;
      }
    }
    // Incomplete quoted or escaped input cannot safely identify a word.
    return !quote && !escaped && !word.includes('=') ? word.slice(0, config.firstWordChars) : '';
  }

  note({ now, tool, hook, explain, privateInput }, signs, item) {
    const text = item.text.slice(0, config.previewChars);
    if (hook === 'PreToolUse' && !explain && !privateInput && this.lines.length < config.unknownLines) {
      this.lines.push(JSON.stringify({ at: now, tool, signs, text: UnknownBin.firstWord(item.text) }));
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
