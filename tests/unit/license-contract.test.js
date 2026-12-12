// Tests unitaires du lot A : états de licence et modules du contrat (sans base de données).
const test = require('node:test');
const assert = require('node:assert/strict');
const { licenseState, accessProblem, isReadOnly, licenseInfo } = require('../../backend/src/utils/license');
const { MODULE_KEYS, isModuleAllowed, normalizeModules } = require('../../backend/src/utils/contract');

const NOW = '2026-12-06';

test('licenseState : statuts stockés et calculés', () => {
  assert.equal(licenseState({ status: 'active', license_end: null }, NOW), 'unlimited');
  assert.equal(licenseState({ status: 'active', license_end: '2027-12-31' }, NOW), 'ok');
  assert.equal(licenseState({ status: 'active', license_end: '2026-12-20' }, NOW), 'expiring');
  assert.equal(licenseState({ status: 'active', license_end: '2026-12-05' }, NOW), 'expired');
  assert.equal(licenseState({ status: 'trial', license_end: '2027-12-31' }, NOW), 'trial');
  assert.equal(licenseState({ status: 'trial', license_end: null }, NOW), 'trial');
  assert.equal(licenseState({ status: 'suspended', license_end: '2027-12-31' }, NOW), 'suspended');
  assert.equal(licenseState({ status: 'terminated', license_end: '2027-12-31' }, NOW), 'terminated');
});

test('licenseState : suspendu ou résilié prime sur la date de fin', () => {
  assert.equal(licenseState({ status: 'terminated', license_end: '2020-01-01' }, NOW), 'terminated');
  assert.equal(licenseState({ status: 'suspended', license_end: '2020-01-01' }, NOW), 'suspended');
});

test('accessProblem : suspendu et résilié bloquent, expiré non', () => {
  assert.equal(accessProblem({ status: 'suspended', license_end: null }, NOW).code, 'tenant_suspended');
  assert.equal(accessProblem({ status: 'terminated', license_end: null }, NOW).code, 'tenant_terminated');
  assert.equal(accessProblem({ status: 'active', license_end: '2026-01-01' }, NOW), null);
  assert.equal(accessProblem({ status: 'active', license_end: '2027-01-01' }, NOW), null);
  assert.equal(accessProblem({ status: 'trial', license_end: '2027-01-01' }, NOW), null);
});

test('isReadOnly : uniquement la licence expirée', () => {
  assert.equal(isReadOnly({ status: 'active', license_end: '2026-01-01' }, NOW), true);
  assert.equal(isReadOnly({ status: 'active', license_end: '2026-12-06' }, NOW), false); // le jour de fin inclus
  assert.equal(isReadOnly({ status: 'active', license_end: null }, NOW), false);
  assert.equal(isReadOnly({ status: 'suspended', license_end: '2026-01-01' }, NOW), false);
});

test('licenseInfo : résumé pour l’interface', () => {
  assert.deepEqual(licenseInfo({ status: 'active', license_end: '2026-01-01' }, NOW), { state: 'expired', read_only: true, end: '2026-01-01' });
  assert.deepEqual(licenseInfo({ status: 'active', license_end: null }, NOW), { state: 'unlimited', read_only: false, end: null });
});

test('isModuleAllowed : null = tous les modules', () => {
  assert.equal(isModuleAllowed(null, 'payments'), true);
  assert.equal(isModuleAllowed(undefined, 'hr'), true);
  assert.equal(isModuleAllowed(['students', 'grades'], 'grades'), true);
  assert.equal(isModuleAllowed(['students', 'grades'], 'payments'), false);
  assert.equal(isModuleAllowed([], 'students'), false);
});

test('normalizeModules : validation, dédoublonnage et ordre du catalogue', () => {
  assert.deepEqual(normalizeModules(null), { value: null });
  assert.deepEqual(normalizeModules(['grades', 'students', 'grades']), { value: ['students', 'grades'] });
  assert.deepEqual(normalizeModules([]), { value: [] });
  assert.match(normalizeModules(['students', 'inconnu']).error, /inconnu/);
  assert.ok(normalizeModules('students').error);
  assert.ok(normalizeModules([1]).error);
  assert.equal(normalizeModules(MODULE_KEYS).value.length, MODULE_KEYS.length);
});
