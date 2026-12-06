// Tests unitaires du lot B : droits par action (règles pures, sans base de données).
const test = require('node:test');
const assert = require('node:assert/strict');
const { ACTIONS, ACTION_KEYS, defaultActionAllowed, isActionAllowed } = require('../../backend/src/utils/actionRules');

test('registre : l’annulation de paiement est une action sensible du module paiements', () => {
  assert.ok(ACTION_KEYS.includes('payments.cancel'));
  assert.equal(ACTIONS['payments.cancel'].module, 'payments');
});

test('défaut : administrateur seulement', () => {
  assert.equal(defaultActionAllowed('admin', 'payments.cancel'), true);
  for (const role of ['gerant', 'teacher', 'accountant', 'staff', 'user', 'parent']) {
    assert.equal(defaultActionAllowed(role, 'payments.cancel'), false, role);
  }
  assert.equal(defaultActionAllowed('admin', 'action.inconnue'), false);
});

test('dérogation : accorder l’action au comptable', () => {
  const ov = { accountant: { 'payments.cancel': true } };
  assert.equal(isActionAllowed(ov, 'accountant', 'payments.cancel'), true);
  assert.equal(isActionAllowed(ov, 'staff', 'payments.cancel'), false);
});

test('dérogation : retirer l’action à un rôle qui l’aurait par défaut', () => {
  const ov = { gerant: { 'payments.cancel': false } };
  assert.equal(isActionAllowed(ov, 'gerant', 'payments.cancel'), false);
});

test('l’administrateur ne perd jamais le droit, même avec une dérogation négative stockée', () => {
  assert.equal(isActionAllowed({ admin: { 'payments.cancel': false } }, 'admin', 'payments.cancel'), true);
});

test('parent et superadmin n’ont jamais ce droit, quelle que soit la dérogation', () => {
  assert.equal(isActionAllowed({ parent: { 'payments.cancel': true } }, 'parent', 'payments.cancel'), false);
  assert.equal(isActionAllowed({ superadmin: { 'payments.cancel': true } }, 'superadmin', 'payments.cancel'), false);
});

test('action inconnue : refusée', () => {
  assert.equal(isActionAllowed({}, 'admin', 'payments.delete'), false);
});
