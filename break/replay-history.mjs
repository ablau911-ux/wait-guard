// replay-history.mjs: runs every real REPL / shell tool call found in the last 48 h of Claude Code transcripts through the installed
// wait-guard (PreToolUse only, private temp state) and lists what it would block. Read-only on the transcripts; writes replay-result.json next to itself.
import { spawn } from 'node:child_process';
import { readdirSync, statSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HOOK = process.env.WAIT_GUARD_HOOK || fileURLToPath(new URL('../wait-guard.mjs', import.meta.url)), ROOT = join(homedir(), '.claude', 'projects'), SINCE = Date.now() - 48 * 3600 * 1000;
const TOOLS = new Set(['REPL', 'Bash', 'PowerShell', 'mcp__serena__execute_shell_command']);
const files = []; (function walk(d, depth) { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1); } else if (e.name.endsWith('.jsonl') && statSync(p).mtimeMs >= SINCE) files.push(p); } })(ROOT, 0);
const seen = new Map(); let calls = 0;
for (const f of files) { let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
  for (const line of text.split('\n')) { if (!line.includes('"tool_use"')) continue; let j; try { j = JSON.parse(line); } catch { continue; }
    const content = j?.message?.content; if (!Array.isArray(content)) continue;
    for (const b of content) { if (b?.type !== 'tool_use' || !TOOLS.has(b.name)) continue; calls++;
      const input = b.name === 'REPL' ? { code: b.input?.code } : { command: b.input?.command, run_in_background: b.input?.run_in_background };
      const key = b.name + '\u0000' + JSON.stringify(input); const hit = seen.get(key); if (hit) hit.n++; else seen.set(key, { tool: b.name, input, n: 1, model: j?.message?.model || '' }); } } }
const dir = mkdtempSync(join(tmpdir(), 'wg-replay-')); const items = [...seen.values()]; let next = 0; const denied = []; let slow = 0, maxMs = 0, crashed = 0;
const one = it => new Promise(res => { const t = Date.now(); let out = ''; const p = spawn(process.execPath, [HOOK], { env: { ...process.env, WAIT_GUARD_STATE_DIR: dir, WAIT_GUARD_NOW: '1800000000000' } });
  p.stdout.on('data', d => out += d); p.on('close', code => { const ms = Date.now() - t; maxMs = Math.max(maxMs, ms); if (ms > 2000) slow++; if (code !== 0) crashed++;
    if (out.includes('"deny"')) denied.push({ tool: it.tool, times: it.n, model: it.model, reason: (out.match(/\[station: (\w+)\]/) || out.match(/\[([^\]]*)\]"?\}*\s*$/) || [])[1] || '', text: String(it.input.code ?? it.input.command ?? '').slice(0, 600) }); res(); });
  p.stdin.end(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: it.tool, session_id: 'replay', tool_use_id: 'r' + next, tool_input: it.input })); });
await Promise.all(Array.from({ length: 8 }, async () => { while (next < items.length) await one(items[next++]); }));
const byTool = {}; for (const it of items) byTool[it.tool] = (byTool[it.tool] || 0) + 1;
const out = { files: files.length, calls, distinct: items.length, byTool, denied: denied.length, deniedCalls: denied.reduce((a, d) => a + d.times, 0), slow, crashed, maxMs, list: denied.sort((a, b) => b.times - a.times) };
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'replay-result.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, list: undefined }));
