import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MARPILOT_DB_PATH = ':memory:';

import { resetBusinessDbForTests } from '../src/server/db/sqlite-store';
import {
  loginBusinessUser,
  registerOrganizationOwner,
  type AuthenticatedActor,
} from '../src/server/auth/rbac';
import {
  addOrganizationMember,
  createBusinessJob,
  createBusinessTransaction,
  getBusinessWorkspace,
  listBusinessTransactions,
  listOrganizationAuditLogs,
  syncBusinessWorkspaceSnapshot,
  withIdempotency,
} from '../src/server/services/workspace-service';
import { AppError } from '../src/shared/errors/error-codes';

function setup(tag: string) {
  resetBusinessDbForTests(':memory:');
  const reg = registerOrganizationOwner({
    email: `${tag}@example.com`,
    password: 'correct-horse-battery',
    displayName: 'Owner',
    organizationName: `Org ${tag}`,
    requestId: 'r1',
  });
  return reg;
}

function expectCode(fn: () => unknown, code: string) {
  assert.throws(fn, (e: unknown) => e instanceof AppError && e.code === code);
}

test('register, login and wrong password', () => {
  setup('a');
  const ok = loginBusinessUser({
    email: 'a@example.com',
    password: 'correct-horse-battery',
    requestId: 'r2',
  });
  assert.equal(ok.actor.role, 'owner');
  expectCode(
    () =>
      loginBusinessUser({
        email: 'a@example.com',
        password: 'wrong-password-1',
        requestId: 'r3',
      }),
    'AUTH_REQUIRED'
  );
});

test('cross-tenant isolation: another org cannot read a workspace', () => {
  const a = setup('a');
  const b = registerOrganizationOwner({
    email: 'b@example.com',
    password: 'correct-horse-battery',
    displayName: 'Owner B',
    organizationName: 'Org b',
    requestId: 'r4',
  });
  assert.throws(() => getBusinessWorkspace(b.actor, a.defaultWorkspaceId));
});

test('optimistic concurrency returns VERSION_CONFLICT on stale version', () => {
  const { actor, defaultWorkspaceId } = setup('c');
  const ws = getBusinessWorkspace(actor, defaultWorkspaceId);
  syncBusinessWorkspaceSnapshot(
    actor,
    defaultWorkspaceId,
    { expectedVersion: ws.version, snapshot: { savedSkuIds: ['x'] } },
    'r5'
  );
  expectCode(
    () =>
      syncBusinessWorkspaceSnapshot(
        actor,
        defaultWorkspaceId,
        { expectedVersion: ws.version, snapshot: { savedSkuIds: ['y'] } },
        'r6'
      ),
    'VERSION_CONFLICT'
  );
});

test('RBAC: viewer cannot write finance or sync products', () => {
  const { actor, defaultWorkspaceId } = setup('d');
  addOrganizationMember(
    actor,
    {
      email: 'v@example.com',
      displayName: 'Viewer',
      password: 'viewer-password-1',
      role: 'viewer',
    },
    'r7'
  );
  const v = loginBusinessUser({
    email: 'v@example.com',
    password: 'viewer-password-1',
    requestId: 'r8',
  });
  const viewer: AuthenticatedActor = v.actor;
  expectCode(
    () =>
      createBusinessTransaction(
        viewer,
        {
          workspaceId: defaultWorkspaceId,
          date: '2026-03-01',
          project: 'p',
          description: 'd',
          type: 'income',
          amount: 10,
        },
        'r9'
      ),
    'PERMISSION_DENIED'
  );
  expectCode(
    () =>
      syncBusinessWorkspaceSnapshot(
        viewer,
        defaultWorkspaceId,
        { expectedVersion: 1, snapshot: { savedSkuIds: [] } },
        'r10'
      ),
    'PERMISSION_DENIED'
  );
  expectCode(
    () =>
      createBusinessJob(
        viewer,
        { workspaceId: defaultWorkspaceId, type: 'analysis' },
        'r11'
      ),
    'PERMISSION_DENIED'
  );
});

test('period lock blocks transactions in locked months', () => {
  const { actor, defaultWorkspaceId } = setup('e');
  const ws = getBusinessWorkspace(actor, defaultWorkspaceId);
  syncBusinessWorkspaceSnapshot(
    actor,
    defaultWorkspaceId,
    { expectedVersion: ws.version, snapshot: {}, lockedThroughMonth: '2026-01' },
    'r12'
  );
  expectCode(
    () =>
      createBusinessTransaction(
        actor,
        {
          workspaceId: defaultWorkspaceId,
          date: '2026-01-15',
          project: 'p',
          description: 'late',
          type: 'income',
          amount: 5,
        },
        'r13'
      ),
    'PERMISSION_DENIED'
  );
  const ok = createBusinessTransaction(
    actor,
    {
      workspaceId: defaultWorkspaceId,
      date: '2026-02-15',
      project: 'p',
      description: 'open',
      type: 'income',
      amount: 5,
      currency: 'EUR',
    },
    'r14'
  );
  assert.ok(ok.amountUsdCents > 0);
  assert.equal(
    listBusinessTransactions(actor, defaultWorkspaceId).length,
    1
  );
});

test('Idempotency-Key replays instead of executing twice; audit trail exists', () => {
  const { actor, defaultWorkspaceId } = setup('f');
  let runs = 0;
  const exec = () => {
    runs += 1;
    return { statusCode: 201, data: { n: runs } };
  };
  const first = withIdempotency(actor, 'POST /x', 'key-1', exec);
  const second = withIdempotency(actor, 'POST /x', 'key-1', exec);
  assert.equal(runs, 1);
  assert.equal(second.replayed, true);
  assert.deepEqual(second.data, first.data);
  const logs = listOrganizationAuditLogs(actor, defaultWorkspaceId);
  assert.ok(logs.length >= 1);
});
