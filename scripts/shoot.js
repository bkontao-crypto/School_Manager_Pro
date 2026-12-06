#!/usr/bin/env node
// Captures de recette (Phase 6) — Chromium headless via l'API DevTools.
// Usage : node scripts/shoot.js [profil ...]
//   profils : admin, teacher, accountant, staff, user, parent, superadmin
// Sorties : docs/captures/<profil>-mobile.png (390x844) et -desktop.png (1440x900)
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
// Node 20 n'expose pas WebSocket en global : le paquet « ws » fournit l'API compatible.
const WebSocketImpl = global.WebSocket || require('ws');

const BASE = process.env.BASE || 'http://localhost:3000';
const PWD = process.env.RECETTE_PWD || 'Recette2026!x';
const OUT = path.join(__dirname, '..', 'docs', 'captures');
const CHROME = process.env.CHROME_BIN || '/usr/bin/chromium';
const ACCOUNTS = {
  admin: ['admin@demo.local', 'DEMO'],
  teacher: ['prof.teacher@demo.local', 'DEMO'],
  accountant: ['prof.accountant@demo.local', 'DEMO'],
  staff: ['prof.staff@demo.local', 'DEMO'],
  user: ['prof.user@demo.local', 'DEMO'],
  parent: ['parent@demo.local', 'DEMO'],
  superadmin: ['super@smp.local', '']
};
const VIEWPORTS = { mobile: [390, 844], desktop: [1440, 900] };

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function login(email, code) {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_code: code, email, password: PWD })
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
  return d.data;
}

// --- Client DevTools minimal -------------------------------------------------
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.events = new Map();
    ws.addEventListener('message', (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      } else if (msg.method && this.events.has(msg.method)) {
        this.events.get(msg.method).forEach((cb) => cb(msg.params));
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
  on(method, cb) { if (!this.events.has(method)) this.events.set(method, []); this.events.get(method).push(cb); }
}

async function shoot(port, prof, token, vp) {
  const [w, h] = VIEWPORTS[vp];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocketImpl(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  const cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: vp === 'mobile' });
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(1500);
  // Session injectée dans le stockage déjà utilisé par app.js, puis rechargement.
  await cdp.send('Runtime.evaluate', {
    expression: `localStorage.setItem('smp.token', ${JSON.stringify(token)}); 'ok';`
  });
  await cdp.send('Page.reload');
  await sleep(3500);
  const info = await cdp.send('Runtime.evaluate', {
    expression: `JSON.stringify({
      user: (window.session&&window.session.user&&window.session.user.role)||null,
      tabs: document.querySelectorAll('[data-ds-tab]').length,
      home: !!document.getElementById('ds-home'),
      homeChildren: document.getElementById('ds-home') ? document.getElementById('ds-home').children.length : 0,
      tabbarVisible: (()=>{const t=document.getElementById('ds-tabbar');return t?getComputedStyle(t).display!=='none':false})(),
      hamburger: (()=>{const b=document.getElementById('toggle-sidebar');return b?getComputedStyle(b).display!=='none':null})(),
      title: document.title,
      dash: (window.DASH ? {loading: window.DASH.state.loading, failed: window.DASH.state.failed, has: !!window.DASH.state.data} : null),
      err: window.__err || null,
      html: (document.getElementById('ds-home')||{}).innerHTML ? document.getElementById('ds-home').innerHTML.slice(0,160) : null
    })`, returnByValue: true
  });
  const d = JSON.parse(info.result.value);
  console.log(`   dash=${JSON.stringify(d.dash)} html=${(d.html||'').length} …`);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const errs = await cdp.send('Runtime.evaluate', { expression: 'JSON.stringify(window.__errs||[])', returnByValue: true });
  const file = path.join(OUT, `${prof}-${vp}.png`);
  fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
  ws.close();
  return { file, info: JSON.parse(info.result.value) };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  const profiles = only.length ? only : Object.keys(ACCOUNTS);
  const port = 9333;
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, '--no-sandbox',
    '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars',
    '--user-data-dir=/tmp/chrome-recette', 'about:blank'
  ], { stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); up = true; } catch { await sleep(250); }
  }
  if (!up) { console.error('Chromium ne répond pas'); process.exit(1); }

  const report = [];
  for (const prof of profiles) {
    try {
      const { token } = await login(...ACCOUNTS[prof]);
      for (const vp of ['mobile', 'desktop']) {
        const r = await shoot(port, prof, token, vp);
        report.push({ prof, vp, ...r.info, file: path.relative(path.join(__dirname, '..'), r.file) });
        console.log(`   ${prof}/${vp} -> role=${r.info.user} onglets=${r.info.tabs} accueil=${r.info.home} blocs=${r.info.homeChildren} barre=${r.info.tabbarVisible} hamburger=${r.info.hamburger}`);
      }
    } catch (e) {
      console.log(`${prof}: ÉCHEC ${e.message}`);
    }
  }
  fs.writeFileSync(path.join(OUT, 'recette.json'), JSON.stringify(report, null, 2));
  chrome.kill('SIGKILL');
  console.log(`\n${report.length} captures → ${path.relative(process.cwd(), OUT)}`);
})();
