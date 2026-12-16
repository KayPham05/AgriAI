import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import test from 'node:test';
import { submitRegistration } from '../../src/features/auth/submitLogin.ts';
import { loadNotifications, updateAllNotifications } from '../../src/features/notifications/notificationApi.ts';

test('real notification inbox paging, read/dismiss and owner isolation in disposable PostgreSQL', async t => {
  assert.ok(process.env.AGRI_CATALOG_QA_STATE, 'Provide a disposable catalog_qa_environment.py state file');
  const state = JSON.parse(fs.readFileSync(process.env.AGRI_CATALOG_QA_STATE, 'utf8'));
  assert.match(state.prefix, /^agri183-catalog-qa-[a-f0-9]+$/);
  assert.equal(new URL(state.origin).hostname, '127.0.0.1');
  const database = `${state.prefix}-db`;
  const label = execFileSync('docker', ['inspect', '--format', '{{index .Config.Labels "agri183.catalog.qa"}}', database], { encoding: 'utf8' }).trim();
  assert.equal(label, state.prefix, 'Refuse seeding any database not owned by this disposable fixture');
  async function user(name) {
    let token;
    const result = await submitRegistration({ email: `notify-${randomUUID()}@example.test`, password: `Qa9${randomUUID()}`, fullName: name },
      { apiOrigin: state.origin, allowHttp: true, request: fetch, saveToken: async value => { token = value; } });
    assert.equal(result.kind, 'authenticated');
    assert.match(result.userId, /^[0-9a-f-]{36}$/i);
    return { id: result.userId, deps: { apiOrigin: state.origin, allowHttp: true, request: fetch, readToken: async () => token, clearToken: async () => {} } };
  }
  const owner = await user('Notification QA A'); const other = await user('Notification QA B');
  const ids = Array.from({ length: 12 }, () => randomUUID());
  const foreignId = randomUUID();
  const sql = [...ids.map((id, index) => `INSERT INTO user_notifications (id,user_id,message,kind,created_at) VALUES ('${id}','${owner.id}','QA notification ${index + 1}','Warning',now());`),
    `INSERT INTO user_notifications (id,user_id,message,kind,created_at) VALUES ('${foreignId}','${other.id}','Foreign QA notification','Warning',now());`];
  execFileSync('docker', ['exec', '-i', database, 'psql', '-U', 'postgres', '-d', 'agri183_catalog_qa', '-v', 'ON_ERROR_STOP=1'], { input: `BEGIN;\n${sql.join('\n')}\nCOMMIT;`, stdio: ['pipe', 'pipe', 'pipe'] });

  await t.test('anonymous and invalid Bearer requests are not an empty successful inbox', async () => {
    assert.equal((await fetch(`${state.origin}/api/users/notifications`)).status, 401);
    assert.deepEqual(await loadNotifications(1, { ...owner.deps, readToken: async () => 'invalid' }), { kind: 'expired' });
  });
  await t.test('both pages contain only the authenticated owner records', async () => {
    const first = await loadNotifications(1, owner.deps); const second = await loadNotifications(2, owner.deps);
    assert.equal(first.kind, 'loaded'); assert.equal(second.kind, 'loaded');
    assert.equal(first.items.length, 10); assert.equal(second.items.length, 2); assert.equal(first.totalPages, 2);
    assert.deepEqual(new Set([...first.items, ...second.items].map(item => item.id)), new Set(ids));
    assert.ok(first.items.every(item => item.readAt === null));
  });
  await t.test('mark-all read is server-confirmed and cannot update another owner', async () => {
    assert.deepEqual(await updateAllNotifications(false, owner.deps), { kind: 'updated' });
    const first = await loadNotifications(1, owner.deps); const foreign = await loadNotifications(1, other.deps);
    assert.equal(first.kind, 'loaded'); assert.ok(first.items.every(item => item.readAt !== null));
    assert.equal(foreign.kind, 'loaded'); assert.equal(foreign.items[0].readAt, null);
  });
  await t.test('dismiss-all empties only the authenticated owner inbox', async () => {
    assert.deepEqual(await updateAllNotifications(true, owner.deps), { kind: 'updated' });
    const empty = await loadNotifications(1, owner.deps); const foreign = await loadNotifications(1, other.deps);
    assert.equal(empty.kind, 'loaded'); assert.equal(empty.items.length, 0); assert.equal(empty.totalPages, 0);
    assert.equal(foreign.kind, 'loaded'); assert.deepEqual(foreign.items.map(item => item.id), [foreignId]);
  });
});
