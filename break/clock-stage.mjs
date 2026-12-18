// clock-stage.mjs: measures what a "stopwatch" second stage would have seen in the last 48 h. Read-only on transcripts; writes clock-result.json.
// For every REPL / shell call it pairs the call with its result line, takes the time between them, and asks the installed guard (private temp state) what it says about the call's text.
import { spawn } from 'node:child_process';
import { readdirSync, statSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HOOK = process.env.WAIT_GUARD_HOOK || fileURLToPath(new URL('../wait-guard.mjs', import.meta.url)), ROOT = join(homedir(), '.claude', 'projects'), SINCE = Date.now() - 48 * 3600 * 1000;
const TOOLS = new Set(['REPL', 'Bash', 'PowerShell', 'mcp__serena__execute_shell_command']);
const WORD = /\b(sleep|Start-Sleep|setTimeout|setInterval|timeout\s+\/t|ping\s+-n|--watch|watch\b|wait\b|-Wait\b|tail\s+-f|--follow)\b/i;
const files = []; (function walk(d, depth) { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1); } else if (e.name.endsWith('.jsonl') && statSync(p).mtimeMs >= SINCE) files.push(p); } })(ROOT, 0);
const long = []; let paired = 0, dispatched = 0;
for (const f of files) { let text; try { text = readFileSync(f, 'utf8'); } catch { continue; } const open = new Map();
  for (const line of text.split('\n')) { if (!line.includes('"tool_use"') && !line.includes('"tool_result"')) continue; let j; try { j = JSON.parse(line); } catch { continue; }
    const t = Date.parse(j?.timestamp || ''); const content = j?.message?.content; if (!Array.isArray(content) || !t) continue;
    for (const b of content) {
      if (b?.type === 'tool_use' && TOOLS.has(b.name)) open.set(b.id, { t, tool: b.name, input: b.name === 'REPL' ? { code: b.input?.code } : { command: b.input?.command, run_in_background: b.input?.run_in_background } });
      else if (b?.type === 'tool_result' && open.has(b.tool_use_id)) { const o = open.get(b.tool_use_id); open.delete(b.tool_use_id); const body = JSON.stringify(b.content ?? '').slice(0, 200);
        if (/\(dispatched #\d+\)/.test(body)) { dispatched++; continue; } paired++; const sec = (t - o.t) / 1000; if (sec >= 30) long.push({ ...o, sec }); } } } }
const dir = mkdtempSync(join(tmpdir(), 'wg-clock-')); let next = 0;
const one = (it, i) => new Promise(res => { let out = ''; const p = spawn(process.execPath, [HOOK], { env: { ...process.env, WAIT_GUARD_STATE_DIR: dir, WAIT_GUARD_NOW: '1800000000000' } });
  p.stdout.on('data', d => out += d); p.on('close', () => { it.guard = out.includes('"deny"') ? 'deny' : 'allow'; res(); });
  p.stdin.end(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: it.tool, session_id: 'clock', tool_use_id: 'c' + i, tool_input: it.input })); });
await Promise.all(Array.from({ length: 8 }, async () => { while (next < long.length) { const i = next++; await one(long[i], i); } }));
const txt = it => String(it.input.code ?? it.input.command ?? '');
const groups = { blockedAtDoor: [], passedWithWaitWord: [], passedNoWaitWord: [] };
for (const it of long) (it.guard === 'deny' ? groups.blockedAtDoor : WORD.test(txt(it)) ? groups.passedWithWaitWord : groups.passedNoWaitWord).push(it);
const sum = a => Math.round(a.reduce((s, x) => s + x.sec, 0) / 60);
const out = { files: files.length, paired, dispatchedSkipped: dispatched, longCalls: long.length,
  blockedAtDoor: { n: groups.blockedAtDoor.length, minutes: sum(groups.blockedAtDoor) },
  passedWithWaitWord: { n: groups.passedWithWaitWord.length, minutes: sum(groups.passedWithWaitWord) },
  passedNoWaitWord: { n: groups.passedNoWaitWord.length, minutes: sum(groups.passedNoWaitWord) },
  samplesPassedWithWaitWord: groups.passedWithWaitWord.sort((a, b) => b.sec - a.sec).slice(0, 40).map(it => ({ tool: it.tool, sec: Math.round(it.sec), text: txt(it).replace(/\s+/g, ' ').slice(0, 260) })),
  samplesNoWaitWord: groups.passedNoWaitWord.sort((a, b) => b.sec - a.sec).slice(0, 25).map(it => ({ tool: it.tool, sec: Math.round(it.sec), text: txt(it).replace(/\s+/g, ' ').slice(0, 160) })) };
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'clock-result.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, samplesPassedWithWaitWord: undefined, samplesNoWaitWord: undefined }));
