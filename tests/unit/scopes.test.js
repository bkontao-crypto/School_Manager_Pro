const { test } = require('node:test');
const assert = require('node:assert/strict');
const dbPath = require.resolve('../../backend/src/utils/db');
const classA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const classB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const teacherId = '11111111-1111-4111-8111-111111111111';
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { async query(sql) {
  if (sql.includes('FROM permission_scopes')) return { rows: [] };
  if (sql.includes('FROM teachers t')) return { rows: [{ id: teacherId }] };
  if (sql.includes('SELECT DISTINCT c.id')) return { rows: [{ id: classA }] };
  throw new Error('Requête inattendue dans le test scopes: ' + sql);
} } };
const { allowedClassIds, assertClassInScope, classClause } = require('../../backend/src/utils/scopes');
test('le périmètre enseignant est limité aux classes réellement affectées', async () => {
 const req = { tenantId: 'tenant-a', user: { id: 'user-a', role: 'teacher' } };
 assert.deepEqual(await allowedClassIds(req, 'grades'), [classA]);
 await assertClassInScope(req, classA, 'grades');
 await assert.rejects(() => assertClassInScope(req, classB, 'grades'));
});
test('une liste vide de classes ne devient jamais un accès global', async () => {
 const req = { tenantId: 'tenant-a', user: { id: 'user-a', role: 'teacher' }, _classScopes: { documents: [] } };
 await assert.rejects(() => assertClassInScope(req, classA, 'documents'));
 assert.equal(classClause([], 'd.class_id', () => '$2'), 'd.class_id = ANY($2::uuid[])');
});
test('les administrateurs conservent le périmètre de leur établissement', async () => {
 const req = { tenantId: 'tenant-a', user: { id: 'admin-a', role: 'admin' } };
 assert.equal(await allowedClassIds(req, 'grades'), null);
 await assertClassInScope(req, classB, 'grades');
});
