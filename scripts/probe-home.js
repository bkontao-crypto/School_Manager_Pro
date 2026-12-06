#!/usr/bin/env node
// Sonde de recette : interroge /api/stats/home pour chaque profil et affiche
// un résumé. À lancer avec BASE=http://localhost:3000 (par défaut).
'use strict';
const BASE = process.env.BASE || 'http://localhost:3000';
const PWD = process.env.RECETTE_PWD || 'Recette2026!x';
const USERS = [
  ['admin', 'admin@demo.local', 'DEMO'],
  ['gerant', null, null],
  ['teacher', 'prof.teacher@demo.local', 'DEMO'],
  ['accountant', 'prof.accountant@demo.local', 'DEMO'],
  ['staff', 'prof.staff@demo.local', 'DEMO'],
  ['user', 'prof.user@demo.local', 'DEMO'],
  ['parent', 'parent@demo.local', 'DEMO'],
  ['superadmin', 'super@smp.local', '']
];

async function login(email, code) {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_code: code, email, password: PWD })
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`login ${email}: ${d.error || r.status}`);
  return d.data.token;
}

(async () => {
  for (const [role, email, code] of USERS) {
    if (!email) { console.log(`### ${role}: (aucun compte de démonstration)`); continue; }
    try {
      const tk = await login(email, code);
      const r = await fetch(`${BASE}${role === 'superadmin' ? '/api/platform/stats/home' : '/api/stats/home'}`, { headers: { Authorization: `Bearer ${tk}` } });
      const d = await r.json();
      if (!r.ok) { console.log(`### ${role}: HTTP ${r.status} ${JSON.stringify(d)}`); continue; }
      const x = d.data;
      const tiles = (x.tiles || []).map((t) => `${t.label}=${t.value}`).join(' | ');
      const secs = (x.sections || []).map((s) => `${s.key}:${s.items.length}`).join(', ');
      console.log(`### ${role} -> profil « ${x.profile} »`);
      console.log(`    tuiles : ${tiles || '—'}`);
      console.log(`    sections : ${secs || '—'}${x.children ? ` · enfants : ${x.children.length}` : ''}`);
    } catch (e) {
      console.log(`### ${role}: ÉCHEC ${e.message}`);
    }
  }
})();
