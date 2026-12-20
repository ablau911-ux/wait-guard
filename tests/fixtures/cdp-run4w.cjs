// Copy of cdp-run4.cjs (unchanged logic) plus a 110 s watchdog, so a hung run cannot block the shell.
setTimeout(() => { require('fs').appendFileSync(process.argv[3], 'WATCHDOG: run stopped after 110 s\n'); process.exit(3); }, 110000);
// CDP runner with a per-step log. Usage: node cdp-run4.cjs steps.json log.txt
const fs = require('fs');
const steps = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const log = m => fs.appendFileSync(process.argv[3], m + '\n');
(async () => {
  const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const waiters = new Map(); let onLoad = null;
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && waiters.has(d.id)) { waiters.get(d.id)(d); waiters.delete(d.id); }
    if (d.method === 'Page.loadEventFired' && onLoad) { onLoad('loaded'); onLoad = null; }
    if (d.method === 'Runtime.exceptionThrown') log('PAGE ERROR ' + (d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description : d.params.exceptionDetails.text));
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') log('CONSOLE ERROR ' + d.params.args.map(a => a.value || a.description).join(' '));
  };
  const send = (method, params) => new Promise(ok => { const i = ++id; waiters.set(i, ok); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const nav = async url => { const loaded = new Promise(ok => { onLoad = ok; }); await send('Page.navigate', { url }); return loaded; };
  await send('Page.enable'); await send('Runtime.enable');
  const evalIn = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result && r.result.exceptionDetails ? 'EVAL ERROR ' + (r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : r.result.exceptionDetails.text) : (r.result && r.result.result ? r.result.result.value : null); };
  const doStep = async (s, n) => {
    log('> ' + n + ' ' + Object.keys(s).filter(k => k !== 'untilExpr').join(','));
    if (s.media) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: s.media }] });
    if (s.size) await send('Emulation.setDeviceMetricsOverride', { width: s.size[0], height: s.size[1], deviceScaleFactor: 1, mobile: false });
    if (s.goto) { await nav('about:blank'); await nav(s.goto); }
    if (s.eval) log('  ' + (s.label || 'eval') + ' = ' + JSON.stringify(await evalIn(s.eval)));
    if (s.until) log('  ' + (s.label || 'until') + ' = ' + JSON.stringify(await evalIn(s.untilExpr)));
    if (s.shot) { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(s.shot, Buffer.from(r.result.data, 'base64')); log('  shot ' + s.shot.split('/').pop()); }
  };
  await steps.reduce((p, s, n) => p.then(() => doStep(s, n)), Promise.resolve());
  await send('Target.closeTarget', { targetId: t.id });
  log('DONE'); ws.close(); process.exit(0);
})().catch(e => { log('FAILED ' + e.message); process.exit(1); });
