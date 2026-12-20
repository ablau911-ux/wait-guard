// locate.mjs: for replay denials whose first 600 characters show no wait word, finds the full script in the transcripts and prints where a wait word sits. Read-only.
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)); const R = JSON.parse(readFileSync(join(here, 'replay-result.json'), 'utf8'));
const want = R.list.map((d, i) => ({ i, d })).filter(x => x.d.tool === 'REPL' && !/\b(sleep|setInterval|setTimeout|Atomics\.wait)\b/.test(x.d.text)).map(x => ({ i: x.i, prefix: x.d.text.slice(0, 200), found: null }));
const ROOT = join(homedir(), '.claude', 'projects'), SINCE = Date.now() - 49 * 3600 * 1000; const files = [];
(function walk(d, depth) { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1); } else if (e.name.endsWith('.jsonl') && statSync(p).mtimeMs >= SINCE) files.push(p); } })(ROOT, 0);
for (const f of files) { if (want.every(w => w.found)) break; let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
  for (const line of text.split('\n')) { if (!line.includes('"tool_use"')) continue; let j; try { j = JSON.parse(line); } catch { continue; }
    for (const b of (Array.isArray(j?.message?.content) ? j.message.content : [])) { if (b?.type !== 'tool_use' || b.name !== 'REPL') continue; const code = String(b.input?.code ?? '');
      for (const w of want) if (!w.found && code.startsWith(w.prefix)) w.found = code; } } }
for (const w of want) { const c = w.found || ''; const hits = [...c.matchAll(/\b(sleep|setInterval|setTimeout|Atomics\.wait)\s*\(/g)].slice(0, 3).map(m => '@' + m.index + ' ' + c.slice(Math.max(0, m.index - 90), m.index + 50).replace(/\s+/g, ' '));
  console.log(w.i + ' len=' + c.length + ' :: ' + (hits.join(' ‖ ') || 'no call-shaped wait word found')); }
