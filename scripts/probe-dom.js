// Sonde DOM ponctuelle : exécute un script dans la page connectée et affiche le résultat.
'use strict';
const { spawn } = require('child_process');
const WebSocketImpl = global.WebSocket || require('ws');
const BASE = process.env.BASE || 'http://localhost:3000';
const PWD = process.env.RECETTE_PWD || 'Recette2026!x';
const EMAIL = process.env.EMAIL || 'admin@demo.local';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_code: 'DEMO', email: EMAIL, password: PWD })
  });
  const { data } = await r.json();
  const port = 9411;
  const chrome = spawn('/usr/bin/chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--no-sandbox',
    '--disable-gpu', '--disable-dev-shm-usage', '--user-data-dir=/tmp/chrome-probe', 'about:blank'], { stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 40 && !up; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); up = true; } catch { await sleep(250); } }
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocketImpl(page.webSocketDebuggerUrl);
  await new Promise((r2) => ws.addEventListener('open', r2, { once: true }));
  let id = 0; const pend = new Map(); const logs = [];
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pend.has(msg.id)) { const { res, rej } = pend.get(msg.id); pend.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result); }
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) logs.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    if (msg.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
  });
  const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pend.set(i, { res, rej })); };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url: BASE }); await sleep(1200);
  await send('Runtime.evaluate', { expression: `localStorage.setItem('smp.token', ${JSON.stringify(data.token)})` });
  await send('Page.reload'); await sleep(4000);
  const probe = `(async () => {
    const out = {};
    out.session = !!(window.session && window.session.user);
    out.role = window.session && window.session.user && window.session.user.role;
    out.windowApi = typeof window.api;
    out.main = !!document.getElementById('main-content');
    out.dash = !!(window.DASH);
    try { const r = await window.api('GET','/api/stats/home'); out.apiOk = !!(r && r.data); out.profile = r && r.data && r.data.profile; }
    catch(e) { out.apiErr = e.message; }
    try { await window.DASH.load(true); out.afterLoad = JSON.stringify(window.DASH.state).slice(0,120); } catch(e) { out.loadErr = e.message; }
    out.homeLen = (document.getElementById('ds-home')||{innerHTML:''}).innerHTML.length;
    return JSON.stringify(out);
  })()`;
  const res = await send('Runtime.evaluate', { expression: probe, awaitPromise: true, returnByValue: true });
  console.log('SONDE:', res.result.value);
  console.log('LOGS:', JSON.stringify(logs.slice(0, 8), null, 1));
  ws.close(); chrome.kill('SIGKILL');
})();
