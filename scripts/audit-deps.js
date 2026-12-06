#!/usr/bin/env node
// Audit des dépendances (sous-tâche « analyse des dépendances (npm audit) » du suivi).
//
// Pourquoi un script plutôt que `npm audit` seul : `npm audit` interroge le registre et échoue sans réseau,
// et son code de sortie n'est pas exploitable tel quel dans une chaîne d'intégration. Ce script :
//   1. lance `npm audit --json` et résume les vulnérabilités par gravité ;
//   2. échoue (code 1) si une vulnérabilité de gravité « high » ou « critical » subsiste ;
//   3. accepte une liste d'exceptions justifiées (audit-exceptions.json) pour ne pas bloquer sur un avis
//      non applicable, en gardant la trace de la décision.
//
// Usage : node scripts/audit-deps.js [--json] [--allow-high]

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const EXCEPTIONS_FILE = path.join(ROOT, 'audit-exceptions.json');
const BLOCKING = ['high', 'critical'];

function runAudit() {
  try {
    // --json : sortie lisible par machine. npm sort en code 1 dès qu'il trouve quelque chose.
    const out = execFileSync('npm', ['audit', '--json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(out);
  } catch (err) {
    if (err.stdout) { try { return JSON.parse(err.stdout); } catch (e) { /* sortie illisible */ } }
    return null;
  }
}

function loadExceptions() {
  try {
    const raw = JSON.parse(fs.readFileSync(EXCEPTIONS_FILE, 'utf8'));
    return Array.isArray(raw.exceptions) ? raw.exceptions : [];
  } catch (e) { return []; }
}

function main() {
  const asJson = process.argv.includes('--json');
  const allowHigh = process.argv.includes('--allow-high');
  const report = runAudit();

  if (!report) {
    console.error('Audit impossible : npm audit n’a pas renvoyé de rapport exploitable (réseau ou registre indisponible).');
    console.error('Relancez la commande sur un poste connecté : npm audit');
    process.exit(2);
  }

  const vulns = report.vulnerabilities || {};
  const bySeverity = { critical: 0, high: 0, moderate: 0, low: 0, info: 0 };
  const blocking = [];
  for (const [name, v] of Object.entries(vulns)) {
    const sev = v.severity || 'info';
    if (bySeverity[sev] !== undefined) bySeverity[sev] += 1;
    if (BLOCKING.includes(sev)) blocking.push({ name, severity: sev, via: (v.via || []).map((x) => (typeof x === 'string' ? x : x.title)).slice(0, 3) });
  }

  const exceptions = loadExceptions();
  const excepted = blocking.filter((b) => exceptions.some((e) => e.package === b.name && e.severity === b.severity));
  const remaining = blocking.filter((b) => !excepted.includes(b));

  const summary = {
    total: Object.keys(vulns).length,
    bySeverity,
    blocking: remaining.map((b) => ({ package: b.name, severity: b.severity })),
    excepted: excepted.map((b) => ({ package: b.name, severity: b.severity }))
  };

  if (asJson) console.log(JSON.stringify(summary, null, 2));
  else {
    console.log(`Dépendances analysées : ${summary.total} avis.`);
    console.log(`  critiques : ${bySeverity.critical} · élevées : ${bySeverity.high} · modérées : ${bySeverity.moderate} · faibles : ${bySeverity.low}`);
    if (excepted.length) console.log(`  ${excepted.length} exception(s) justifiée(s) dans audit-exceptions.json.`);
    if (remaining.length) {
      console.log('À corriger avant livraison :');
      remaining.forEach((b) => console.log(`  - ${b.name} (${b.severity}) : ${b.via.join(' ; ')}`));
    } else {
      console.log('Aucune vulnérabilité de gravité élevée ou critique non traitée.');
    }
  }

  if (remaining.length && !allowHigh) process.exit(1);
  process.exit(0);
}

main();
