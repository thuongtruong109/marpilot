import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MARPILOT_DB_PATH = ':memory:';

import {
  getAppliedSchemaVersion,
  resetBusinessDbForTests,
} from '../src/server/db/sqlite-store';
import {
  beginTotpSetup,
  changeBusinessPassword,
  confirmPasswordResetAsync,
  confirmTotpSetup,
  disableTotpAsync,
  getTotpStatus,
  isSignupAllowed,
  loginBusinessUser,
  loginBusinessUserAsync,
  registerOrganizationOwner,
  requestPasswordReset,
  revokeAllUserSessions,
} from '../src/server/auth/rbac';
import { computeTotpCode } from '../src/server/auth/totp';
import {
  assertAuthRateLimit,
  clearAuthRateLimit,
  clearEmailAuthRateLimit,
  enforceAuthRateLimit,
  recordAuthFailure,
} from '../src/server/auth/rate-limit';
import {
  acceptOrganizationInviteAsync,
  addOrganizationMember,
  createBusinessJob,
  createBusinessTransaction,
  createOrganizationInvite,
  getBusinessWorkspace,
  listBusinessTransactions,
  listOrganizationAuditLogs,
  listOrganizationInvites,
  listOrganizationMembers,
  processQueuedBusinessJobs,
  reconcileWorkspaceLedger,
  removeOrganizationMember,
  setWorkspacePeriodLock,
  syncBusinessWorkspaceSnapshot,
} from '../src/server/services/workspace-service';
import { resolveConnectorEncryptionKey } from '../src/server/connectors/crypto';
import { buildNonceCsp } from '../src/proxy';
import { sendTransactionalEmail } from '../src/server/notifications/email-delivery';
import { buildRoleKpis } from '../src/features/command-center/buildRoleKpis';
import { AppError } from '../src/shared/errors/error-codes';
import {
  detectSuggestedLocale,
  parseLocalizedNumber,
} from '../src/lib/number-parse';
import { parseCSV } from '../src/lib/csv';
import {
  importAds,
  isFutureObservedDate,
  normalizeImportRows,
} from '../src/lib/data-import';
import { previewImportWizard } from '../src/domain/products/import-wizard';
import {
  buildTwelveMonthForecast,
  getEffectiveSkuMetrics,
} from '../src/lib/calculations';
import { BASE_SKUS, DEFAULT_FX_RATES } from '../src/lib/market-data';
import { DEFAULT_FORECAST } from '../src/lib/simulation-settings';

function setupOrg(tag: string) {
  resetBusinessDbForTests(':memory:');
  return registerOrganizationOwner({
    email: `owner-${tag}@example.com`,
    password: 'owner-password-1234',
    displayName: 'Owner',
    organizationName: `Org ${tag}`,
    requestId: `req_${tag}`,
  });
}

function expectAppError(fn: () => unknown, status: number, code?: string) {
  assert.throws(
    fn,
    (err: unknown) =>
      err instanceof AppError &&
      err.status === status &&
      (code === undefined || err.code === code)
  );
}

test('Schema migrations apply cleanly and report version >= 2', () => {
  resetBusinessDbForTests(':memory:');
  assert.ok(getAppliedSchemaVersion() >= 2);
});

test('SEC-1 & SEC-4: per-IP and per-email SQLite rate limiter blocks 6th attempt without locking out other users', async () => {
  resetBusinessDbForTests(':memory:');
  const now = Date.now();
  for (let i = 0; i < 5; i++) {
    await enforceAuthRateLimit({
      ip: '198.51.100.10',
      email: 'victim@example.com',
      action: 'login',
      now,
    });
  }
  await assert.rejects(
    () =>
      enforceAuthRateLimit({
        ip: '198.51.100.10',
        email: 'victim@example.com',
        action: 'login',
        now,
      }),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 429 &&
      err.code === 'RATE_LIMIT_EXCEEDED' &&
      typeof err.details?.retryAfterSeconds === 'number' &&
      err.details.retryAfterSeconds >= 60
  );

  // Another user on a different IP and email is NOT affected (SEC-4)
  await enforceAuthRateLimit({
    ip: '198.51.100.20',
    email: 'other@example.com',
    action: 'login',
    now,
  });

  // Clearing email limit after success resets email counter
  clearEmailAuthRateLimit('victim@example.com');
  await enforceAuthRateLimit({
    ip: '198.51.100.30',
    email: 'victim@example.com',
    action: 'login',
    now,
  });
});

test('SEC-1: async login uses non-blocking scrypt and rejects unknown email safely', async () => {
  const { actor } = setupOrg('async');
  const ok = await loginBusinessUserAsync({
    email: actor.email,
    password: 'owner-password-1234',
    requestId: 'r_async_ok',
  });
  assert.equal(ok.actor.email, actor.email);

  await assert.rejects(
    () =>
      loginBusinessUserAsync({
        email: 'nonexistent@example.com',
        password: 'wrong-password-1234',
        requestId: 'r_async_fail',
      }),
    (err: unknown) => err instanceof AppError && err.status === 401
  );
});

test('SEC-3: ALLOW_SIGNUP=false blocks registration unless DB is empty with matching bootstrap token', () => {
  resetBusinessDbForTests(':memory:');
  const prevAllow = process.env.ALLOW_SIGNUP;
  const prevToken = process.env.BOOTSTRAP_SIGNUP_TOKEN;
  try {
    process.env.ALLOW_SIGNUP = 'false';
    process.env.BOOTSTRAP_SIGNUP_TOKEN = 'bootstrap-secret-token-12345';
    assert.equal(isSignupAllowed(), false);
    assert.equal(isSignupAllowed('wrong-token'), false);
    assert.equal(isSignupAllowed('bootstrap-secret-token-12345'), true);

    // Once a user exists, even bootstrap token cannot register
    registerOrganizationOwner({
      email: 'first@example.com',
      password: 'first-password-1234',
      displayName: 'First',
      organizationName: 'First Org',
      requestId: 'r_boot',
    });
    assert.equal(isSignupAllowed('bootstrap-secret-token-12345'), false);
  } finally {
    if (prevAllow === undefined) delete process.env.ALLOW_SIGNUP;
    else process.env.ALLOW_SIGNUP = prevAllow;
    if (prevToken === undefined) delete process.env.BOOTSTRAP_SIGNUP_TOKEN;
    else process.env.BOOTSTRAP_SIGNUP_TOKEN = prevToken;
  }
});

test('SEC-2 & SEC-5: Admin cannot demote Owner, sole Owner protected, no self-role edit, no cross-org hijack', () => {
  const orgA = setupOrg('rbacA');
  addOrganizationMember(
    orgA.actor,
    {
      email: 'admin@example.com',
      displayName: 'Admin A',
      password: 'admin-password-1234',
      role: 'admin',
    },
    'r1'
  );
  const admin = loginBusinessUser({
    email: 'admin@example.com',
    password: 'admin-password-1234',
    requestId: 'r2',
  }).actor;

  // Admin CANNOT demote Owner to viewer (SEC-2)
  expectAppError(
    () =>
      addOrganizationMember(
        admin,
        {
          email: orgA.actor.email,
          displayName: 'Owner',
          password: 'unused-password-123',
          role: 'viewer',
        },
        'r3'
      ),
    403,
    'PERMISSION_DENIED'
  );

  // Admin CANNOT remove Owner
  expectAppError(
    () => removeOrganizationMember(admin, orgA.actor.userId, 'r3b'),
    403,
    'PERMISSION_DENIED'
  );

  // Nobody can change their own role
  expectAppError(
    () =>
      addOrganizationMember(
        admin,
        {
          email: admin.email,
          displayName: 'Admin A',
          password: 'unused-password-123',
          role: 'viewer',
        },
        'r4'
      ),
    403,
    'PERMISSION_DENIED'
  );

  // Cross-org user CANNOT be silently hijacked (SEC-5)
  const orgB = registerOrganizationOwner({
    email: 'owner-b@example.com',
    password: 'ownerb-password-1234',
    displayName: 'Owner B',
    organizationName: 'Org B',
    requestId: 'r5',
  });
  expectAppError(
    () =>
      addOrganizationMember(
        orgA.actor,
        {
          email: orgB.actor.email,
          displayName: 'Owner B',
          password: 'unused-password-123',
          role: 'viewer',
        },
        'r6'
      ),
    409,
    'PERMISSION_DENIED'
  );

  // Owner CAN remove Admin
  const removed = removeOrganizationMember(orgA.actor, admin.userId, 'r7');
  assert.equal(removed.removedUserId, admin.userId);
});

test('SEC-5: changePassword and revokeAllUserSessions work cleanly', async () => {
  const { actor } = setupOrg('pwd');
  const changed = await changeBusinessPassword(
    actor,
    'owner-password-1234',
    'new-strong-password-5678',
    'r_pwd'
  );
  assert.equal(typeof changed.revokedOtherSessions, 'number');

  const logged = await loginBusinessUserAsync({
    email: actor.email,
    password: 'new-strong-password-5678',
    requestId: 'r_pwd2',
  });
  assert.equal(logged.actor.email, actor.email);

  const revoked = revokeAllUserSessions(logged.actor, 'r_rev');
  assert.ok(revoked.revokedCount >= 1);
});

test('SEC-6: Viewer cannot read transactions, members list, or audit logs', () => {
  const { actor, defaultWorkspaceId } = setupOrg('sec6');
  addOrganizationMember(
    actor,
    {
      email: 'viewer@example.com',
      displayName: 'Viewer',
      password: 'viewer-password-1234',
      role: 'viewer',
    },
    'r1'
  );
  const viewer = loginBusinessUser({
    email: 'viewer@example.com',
    password: 'viewer-password-1234',
    requestId: 'r2',
  }).actor;

  expectAppError(
    () => listBusinessTransactions(viewer, defaultWorkspaceId),
    403,
    'PERMISSION_DENIED'
  );
  expectAppError(
    () => listOrganizationMembers(viewer),
    403,
    'PERMISSION_DENIED'
  );
  expectAppError(
    () => listOrganizationAuditLogs(viewer, defaultWorkspaceId),
    403,
    'PERMISSION_DENIED'
  );
});

test('FIN-1, FIN-2, FIN-3, FIN-4, FIN-5: Period lock, openingBalance, two-ledger sync, reversal & FX bounds', () => {
  const { actor, defaultWorkspaceId } = setupOrg('fin');
  addOrganizationMember(
    actor,
    {
      email: 'fin@example.com',
      displayName: 'Finance',
      password: 'finance-password-1234',
      role: 'finance',
    },
    'r1'
  );
  const finance = loginBusinessUser({
    email: 'fin@example.com',
    password: 'finance-password-1234',
    requestId: 'r2',
  }).actor;

  // Create a transaction in open month 2026-02
  const tx = createBusinessTransaction(
    finance,
    {
      workspaceId: defaultWorkspaceId,
      date: '2026-02-10',
      project: 'Proj A',
      description: 'Order payout',
      type: 'income',
      amount: 250,
    },
    'r3'
  );

  // FIN-2: Snapshot sync trying to delete the server transaction returns 409
  const wsBefore = getBusinessWorkspace(finance, defaultWorkspaceId);
  expectAppError(
    () =>
      syncBusinessWorkspaceSnapshot(
        finance,
        defaultWorkspaceId,
        {
          expectedVersion: wsBefore.version,
          snapshot: { ledger: { openingBalance: 0, entries: [] } },
        },
        'r4'
      ),
    409,
    'VERSION_CONFLICT'
  );

  // FIN-4: Invalid reversalOfId rejected; valid reversal succeeds; duplicate reversal returns 409
  expectAppError(
    () =>
      createBusinessTransaction(
        finance,
        {
          workspaceId: defaultWorkspaceId,
          date: '2026-02-11',
          project: 'Proj A',
          description: 'Bad reversal',
          type: 'adjustment',
          amount: 250,
          reversalOfId: 'txn_nonexistent',
        },
        'r5'
      ),
    400,
    'VALIDATION_ERROR'
  );

  const rev = createBusinessTransaction(
    finance,
    {
      workspaceId: defaultWorkspaceId,
      date: '2026-02-11',
      project: 'Proj A',
      description: 'Valid reversal',
      type: 'adjustment',
      amount: 250,
      reversalOfId: tx.id,
    },
    'r6'
  );
  assert.ok(rev.id);

  expectAppError(
    () =>
      createBusinessTransaction(
        finance,
        {
          workspaceId: defaultWorkspaceId,
          date: '2026-02-12',
          project: 'Proj A',
          description: 'Duplicate reversal',
          type: 'adjustment',
          amount: 250,
          reversalOfId: tx.id,
        },
        'r7'
      ),
    409,
    'VERSION_CONFLICT'
  );

  // FIN-5: Out-of-bounds FX override rejected
  expectAppError(
    () =>
      createBusinessTransaction(
        finance,
        {
          workspaceId: defaultWorkspaceId,
          date: '2026-02-15',
          project: 'Proj A',
          description: 'Bad FX',
          type: 'income',
          amount: 100,
          currency: 'EUR',
          fxRatePerUsd: 99,
        },
        'r8'
      ),
    400,
    'VALIDATION_ERROR'
  );

  // FIN-1 & FIN-3: Finance can lock with reason, CANNOT unlock (Owner-only), and openingBalance is frozen while locked
  expectAppError(
    () =>
      setWorkspacePeriodLock(
        finance,
        defaultWorkspaceId,
        { lockedThroughMonth: '2026-02', reason: '' },
        'r9'
      ),
    400,
    'VALIDATION_ERROR'
  );

  const locked = setWorkspacePeriodLock(
    finance,
    defaultWorkspaceId,
    { lockedThroughMonth: '2026-02', reason: 'Đóng sổ tháng 02/2026' },
    'r10'
  );
  assert.equal(locked.lockedThroughMonth, '2026-02');

  // Finance CANNOT unlock
  expectAppError(
    () =>
      setWorkspacePeriodLock(
        finance,
        defaultWorkspaceId,
        { lockedThroughMonth: null, reason: 'Mở lại sổ' },
        'r11'
      ),
    403,
    'PERMISSION_DENIED'
  );

  // Opening balance cannot be changed while locked (FIN-3)
  const lockedLedger = locked.snapshot.ledger as {
    openingBalance: number;
    entries: unknown[];
  };
  expectAppError(
    () =>
      syncBusinessWorkspaceSnapshot(
        finance,
        defaultWorkspaceId,
        {
          expectedVersion: locked.version,
          snapshot: {
            ledger: {
              ...lockedLedger,
              openingBalance: 9999,
            },
          },
        },
        'r12'
      ),
    403,
    'PERMISSION_DENIED'
  );

  // Owner CAN unlock with reason
  const unlocked = setWorkspacePeriodLock(
    actor,
    defaultWorkspaceId,
    { lockedThroughMonth: null, reason: 'Owner duyệt mở sổ điều chỉnh kiểm toán' },
    'r13'
  );
  assert.equal(unlocked.lockedThroughMonth, null);
});

test('SYN-1: Analyst and Finance can each sync their permitted sections without 403', () => {
  const { actor, defaultWorkspaceId } = setupOrg('syn1');
  addOrganizationMember(
    actor,
    {
      email: 'analyst@example.com',
      displayName: 'Analyst',
      password: 'analyst-password-1234',
      role: 'analyst',
    },
    'r1'
  );
  addOrganizationMember(
    actor,
    {
      email: 'finance@example.com',
      displayName: 'Finance',
      password: 'finance-password-1234',
      role: 'finance',
    },
    'r2'
  );
  const analyst = loginBusinessUser({
    email: 'analyst@example.com',
    password: 'analyst-password-1234',
    requestId: 'r3',
  }).actor;
  const finance = loginBusinessUser({
    email: 'finance@example.com',
    password: 'finance-password-1234',
    requestId: 'r4',
  }).actor;

  const ws1 = getBusinessWorkspace(analyst, defaultWorkspaceId);
  const ws2 = syncBusinessWorkspaceSnapshot(
    analyst,
    defaultWorkspaceId,
    { expectedVersion: ws1.version, snapshot: { savedSkuIds: ['1', '2'] } },
    'r5'
  );
  assert.equal(ws2.version, ws1.version + 1);

  const ws3 = syncBusinessWorkspaceSnapshot(
    finance,
    defaultWorkspaceId,
    {
      expectedVersion: ws2.version,
      snapshot: { ledger: { openingBalance: 500, entries: [] } },
    },
    'r6'
  );
  assert.equal(ws3.version, ws2.version + 1);
});

test('DAT-1, DAT-2, DAT-6: Unified locale number parser, CSV semicolon/tab auto-detection, and Wizard FX safety', () => {
  // Locale en-US
  assert.equal(parseLocalizedNumber('1,234.56', { locale: 'en-US' }), 1234.56);
  assert.equal(parseLocalizedNumber('$49.99', { locale: 'en-US' }), 49.99);
  assert.throws(() => parseLocalizedNumber('12,50', { locale: 'en-US' }));

  // Locale vi-VN
  assert.equal(parseLocalizedNumber('12,50', { locale: 'vi-VN' }), 12.5);
  assert.equal(parseLocalizedNumber('1.234', { locale: 'vi-VN' }), 1234);
  assert.equal(parseLocalizedNumber('1.234,56', { locale: 'vi-VN' }), 1234.56);
  assert.equal(parseLocalizedNumber('₫25.000', { locale: 'vi-VN' }), 25000);
  assert.throws(() => parseLocalizedNumber('1,234.56', { locale: 'vi-VN' }));

  // CSV auto-detect ; and \t (DAT-6)
  const semi = parseCSV('name;price\n"Sản phẩm A";"12,50"');
  assert.equal(semi.length, 1);
  assert.equal(semi[0].price, '12,50');
  const tsv = parseCSV('name\tprice\nProduct B\t19.99');
  assert.equal(tsv.length, 1);
  assert.equal(tsv[0].price, '19.99');

  // Wizard with "12,50" EUR under en-US MUST block row (never turn into 1250 EUR!)
  const blocked = previewImportWizard({
    rows: normalizeImportRows([{ name: 'EU Mug', price: '12,50', currency: 'EUR' }]),
    sourceName: 'eu.csv',
    headers: ['name', 'price', 'currency'],
    allowFxConversion: true,
    fxRates: DEFAULT_FX_RATES,
    numberLocale: 'en-US',
  });
  assert.equal(blocked.validSkus.length, 0);
  assert.equal(blocked.invalidCount, 1);

  // Under vi-VN, "12,50" EUR converts accurately to ~13.89 USD (12.50 / 0.90)
  const converted = previewImportWizard({
    rows: normalizeImportRows([{ name: 'EU Mug', price: '12,50', currency: 'EUR' }]),
    sourceName: 'eu.csv',
    headers: ['name', 'price', 'currency'],
    allowFxConversion: true,
    fxRates: DEFAULT_FX_RATES,
    numberLocale: 'vi-VN',
  });
  assert.equal(converted.validSkus.length, 1);
  assert.ok(converted.validSkus[0].price > 12 && converted.validSkus[0].price < 16);
});

test('DAT-4, DAT-5, DAT-7: Forecast closingCash includes initialCash, local today date accepted, Ads Total row skipped', () => {
  // DAT-4
  const rows = buildTwelveMonthForecast(DEFAULT_FORECAST);
  const last = rows[rows.length - 1];
  assert.ok(
    Math.abs(last.closingCash - (DEFAULT_FORECAST.initialCash + last.cumulativeCashflow)) < 0.05
  );

  // DAT-5: Local today calendar date is never rejected as future
  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  assert.equal(isFutureObservedDate(localToday, now), false);

  // DAT-7: Ads Manager "Amount spent (USD)", skip "Total" row, and non-purchase Results not treated as purchases
  const ads = importAds(
    normalizeImportRows([
      {
        'Campaign name': 'Camp 1',
        'Amount spent (USD)': '100',
        'Result indicator': 'link_clicks',
        Results: '500',
        Clicks: '500',
      },
      {
        'Campaign name': 'Total',
        'Amount spent (USD)': '100',
        'Result indicator': 'link_clicks',
        Results: '500',
        Clicks: '500',
      },
    ]),
    'meta.csv'
  );
  assert.ok(ads);
  assert.equal(ads.rows, 1);
  assert.equal(ads.spend, 100);
  assert.equal(ads.purchases, 0);
});

test('UIX-1 & UIX-11: Market selection changes SKU margin; Business Jobs compute real output', () => {
  const sample = BASE_SKUS[0];
  const us = getEffectiveSkuMetrics(sample, 'US', null);
  const eu = getEffectiveSkuMetrics(sample, 'EU', null);
  const au = getEffectiveSkuMetrics(sample, 'AU', null);
  assert.notEqual(us.marginPct.toFixed(2), eu.marginPct.toFixed(2));
  assert.notEqual(us.marginPct.toFixed(2), au.marginPct.toFixed(2));

  const { actor, defaultWorkspaceId } = setupOrg('jobs');
  const analysisJob = createBusinessJob(
    actor,
    { workspaceId: defaultWorkspaceId, type: 'analysis' },
    'rj1'
  );
  assert.equal(analysisJob.status, 'completed');
  const output = analysisJob.result?.output as Record<string, unknown>;
  assert.ok(Number(output.evaluatedSkus) >= 45);
  assert.ok(Array.isArray(output.topSkus));

  const forecastJob = createBusinessJob(
    actor,
    { workspaceId: defaultWorkspaceId, type: 'forecast' },
    'rj2'
  );
  const fOut = forecastJob.result?.output as Record<string, unknown>;
  assert.equal(fOut.months, 12);
  assert.ok(Number(fOut.revenue12m) > 0);
});

test('SEC-8: composite IP+email rate limit prevents remote DoS and shared-NAT company lockout', async () => {
  resetBusinessDbForTests(':memory:');
  const now = Date.now();

  // Attacker from IP A fails 5 times against owner@company.com
  for (let i = 0; i < 5; i++) {
    await recordAuthFailure({
      ip: '203.0.113.99',
      email: 'owner@company.com',
      action: 'login',
      now,
    });
  }
  // Attacker on IP A is now locked for owner@company.com
  await assert.rejects(
    () =>
      assertAuthRateLimit({
        ip: '203.0.113.99',
        email: 'owner@company.com',
        action: 'login',
        now,
      }),
    (err: unknown) => err instanceof AppError && err.status === 429
  );
  // Real Owner on IP B is NOT locked out!
  await assertAuthRateLimit({
    ip: '198.51.100.7',
    email: 'owner@company.com',
    action: 'login',
    now,
  });

  // When TRUST_PROXY is unset (ip='direct'), User 1 failing 5 times does NOT lock out User 2
  for (let i = 0; i < 5; i++) {
    await recordAuthFailure({
      ip: 'direct',
      email: 'user1@company.com',
      action: 'login',
      now,
    });
  }
  await assert.rejects(
    () =>
      assertAuthRateLimit({
        ip: 'direct',
        email: 'user1@company.com',
        action: 'login',
        now,
      }),
    (err: unknown) => err instanceof AppError && err.status === 429
  );
  await assertAuthRateLimit({
    ip: 'direct',
    email: 'user2@company.com',
    action: 'login',
    now,
  });

  // Owner unlock / successful login clears the pair lock
  clearAuthRateLimit({ ip: 'direct', email: 'user1@company.com' });
  await assertAuthRateLimit({
    ip: 'direct',
    email: 'user1@company.com',
    action: 'login',
    now,
  });
});

test('SEC-9: getBusinessWorkspace redacts financial ledger for Viewer and Analyst roles', () => {
  const { actor: owner, defaultWorkspaceId } = setupOrg('sec9');
  createBusinessTransaction(
    owner,
    {
      workspaceId: defaultWorkspaceId,
      date: '2026-06-10',
      project: 'Secret Project',
      description: 'Confidential revenue',
      type: 'income',
      amount: 5000,
    },
    'r_sec9_tx'
  );
  addOrganizationMember(
    owner,
    {
      email: 'viewer-sec9@example.com',
      displayName: 'Viewer',
      password: 'viewer-password-1234',
      role: 'viewer',
    },
    'r_sec9_v'
  );
  addOrganizationMember(
    owner,
    {
      email: 'finance-sec9@example.com',
      displayName: 'Finance',
      password: 'finance-password-1234',
      role: 'finance',
    },
    'r_sec9_f'
  );

  const viewerActor = loginBusinessUser({
    email: 'viewer-sec9@example.com',
    password: 'viewer-password-1234',
    requestId: 'r_sec9_lv',
  }).actor;
  const financeActor = loginBusinessUser({
    email: 'finance-sec9@example.com',
    password: 'finance-password-1234',
    requestId: 'r_sec9_lf',
  }).actor;

  const viewerWs = getBusinessWorkspace(viewerActor, defaultWorkspaceId);
  assert.equal(viewerWs.snapshot.ledger, undefined);

  const financeWs = getBusinessWorkspace(financeActor, defaultWorkspaceId);
  const ledger = financeWs.snapshot.ledger as { entries: unknown[] };
  assert.equal(ledger.entries.length, 1);
});

test('DAT-9: observed_at accepts UTC+7 local today between 00:00 and 07:00 and midnight-UTC stamps', () => {
  // 2026-12-08T18:30:00Z is 2026-12-09 01:30+07:00
  const utcNight = new Date('2026-12-08T18:30:00.000Z');
  assert.equal(isFutureObservedDate('2026-12-09', utcNight), false);
  assert.equal(
    isFutureObservedDate('2026-12-09T00:00:00.000Z', utcNight),
    false
  );
  assert.equal(isFutureObservedDate('2026-12-11', utcNight), true);
});

test('DAT-10: Wizard blocks ambiguous "1.234" EUR under en-US and parses cleanly under vi-VN', () => {
  const rows = [
    { name: 'EU Espresso Grinder', price: '1.234', currency: 'EUR', cogs: '300' },
  ];
  const enPreview = previewImportWizard({
    rows,
    sourceName: 'eu.csv',
    headers: ['name', 'price', 'currency', 'cogs'],
    allowFxConversion: true,
    fxRates: DEFAULT_FX_RATES,
    numberLocale: 'en-US',
  });
  assert.equal(enPreview.validSkus.length, 0);
  assert.equal(enPreview.invalidCount, 1);
  assert.ok(enPreview.issues[0].message.includes('mơ hồ'));

  const viPreview = previewImportWizard({
    rows,
    sourceName: 'eu.csv',
    headers: ['name', 'price', 'currency', 'cogs'],
    allowFxConversion: true,
    fxRates: DEFAULT_FX_RATES,
    numberLocale: 'vi-VN',
  });
  assert.equal(viPreview.validSkus.length, 1);
  assert.ok(viPreview.validSkus[0].price > 1000);

  assert.equal(
    detectSuggestedLocale([{ price: '12,50', currency: 'EUR' }]),
    'vi-VN'
  );
  assert.equal(
    detectSuggestedLocale([{ price: '$1,234.56', currency: 'USD' }]),
    'en-US'
  );
});

test('OPS-1: Organization invites, password reset, TOTP 2FA, and queued job runner work end-to-end', async () => {
  const { actor: owner, defaultWorkspaceId } = setupOrg('ops1');

  // 1. Invites
  const { invite, inviteToken } = createOrganizationInvite(
    owner,
    { email: 'invited-analyst@example.com', role: 'analyst', expiresInHours: 48 },
    'r_inv1'
  );
  assert.equal(listOrganizationInvites(owner).length, 1);
  assert.equal(invite.role, 'analyst');

  const accepted = await acceptOrganizationInviteAsync({
    token: inviteToken,
    displayName: 'Invited Analyst',
    password: 'invited-password-1234',
    requestId: 'r_inv_acc',
  });
  assert.equal(accepted.actor.role, 'analyst');
  assert.equal(accepted.actor.organizationId, owner.organizationId);

  // Reusing invite token must fail
  await assert.rejects(() =>
    acceptOrganizationInviteAsync({
      token: inviteToken,
      displayName: 'Replay',
      password: 'replay-password-1234',
      requestId: 'r_inv_replay',
    })
  );

  // 2. Password reset
  const issued = requestPasswordReset(accepted.actor.email, 'r_pwr1');
  assert.ok(issued?.resetToken);
  const resetRes = await confirmPasswordResetAsync({
    token: issued.resetToken,
    newPassword: 'new-reset-password-5678',
    requestId: 'r_pwr2',
  });
  assert.equal(resetRes.reset, true);
  assert.ok(resetRes.revokedSessions >= 1);

  const relogin = await loginBusinessUserAsync({
    email: accepted.actor.email,
    password: 'new-reset-password-5678',
    requestId: 'r_pwr_login',
  });
  assert.equal(relogin.actor.email, accepted.actor.email);

  // 3. TOTP 2FA
  const setup = beginTotpSetup(owner);
  assert.ok(setup.otpAuthUri.startsWith('otpauth://totp/MarPilot:'));
  const validCode = computeTotpCode(setup.secret);
  confirmTotpSetup(owner, validCode, 'r_totp_on');
  assert.equal(getTotpStatus(owner.userId).enabled, true);

  // Login without TOTP code must fail with mfaRequired
  await assert.rejects(
    () =>
      loginBusinessUserAsync({
        email: owner.email,
        password: 'owner-password-1234',
        requestId: 'r_totp_fail',
      }),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 401 &&
      err.details?.mfaRequired === true
  );

  // Login with valid TOTP code succeeds
  const mfaOk = await loginBusinessUserAsync({
    email: owner.email,
    password: 'owner-password-1234',
    totpCode: computeTotpCode(setup.secret),
    requestId: 'r_totp_ok',
  });
  assert.equal(mfaOk.actor.userId, owner.userId);

  // Disable TOTP cleanly
  await disableTotpAsync(
    owner,
    'owner-password-1234',
    computeTotpCode(setup.secret),
    'r_totp_off'
  );
  assert.equal(getTotpStatus(owner.userId).enabled, false);

  // 4. Queued deferred job runner
  const queued = createBusinessJob(
    owner,
    {
      workspaceId: defaultWorkspaceId,
      type: 'forecast',
      deferExecution: true,
    },
    'r_job_q'
  );
  assert.equal(queued.status, 'queued');
  const { processed } = processQueuedBusinessJobs(
    owner,
    defaultWorkspaceId,
    'r_job_proc'
  );
  assert.equal(processed.length, 1);
  assert.equal(processed[0].status, 'completed');
  assert.ok(processed[0].result?.output);
});

test('ARC-1: reconcileWorkspaceLedger detects legacy snapshot variance and backfills atomically', () => {
  const { actor: owner, defaultWorkspaceId } = setupOrg('arc1');
  const ws = getBusinessWorkspace(owner, defaultWorkspaceId);
  syncBusinessWorkspaceSnapshot(
    owner,
    defaultWorkspaceId,
    {
      expectedVersion: ws.version,
      snapshot: {
        ledger: {
          openingBalance: 1000,
          entries: [
            {
              id: 'legacy_entry_1',
              date: '2026-05-01',
              project: 'Alpha',
              description: 'Legacy income',
              type: 'income',
              amount: 250.5,
              reconciled: true,
            },
          ],
        },
      },
    },
    'r_arc1_sync'
  );

  const before = reconcileWorkspaceLedger(owner, defaultWorkspaceId);
  assert.equal(before.inSync, false);
  assert.equal(before.snapshotOnlyIds.length, 1);
  assert.equal(before.varianceCents, -25050);

  const after = reconcileWorkspaceLedger(
    owner,
    defaultWorkspaceId,
    { backfillToTransactions: true },
    'r_arc1_backfill'
  );
  assert.equal(after.inSync, true);
  assert.equal(after.backfilledCount, 1);
  assert.equal(after.varianceCents, 0);
});

test('INT-1: connector encryption key fails closed in production without env var', () => {
  expectAppError(
    () => resolveConnectorEncryptionKey({ NODE_ENV: 'production' }),
    503,
    'INTERNAL_ERROR'
  );
  const devKey = resolveConnectorEncryptionKey({ NODE_ENV: 'test' });
  assert.equal(devKey.length, 32);
});

test('SEC-9 (CSP Nonce): buildNonceCsp omits unsafe-inline from script-src and attaches nonce', () => {
  const csp = buildNonceCsp('test-nonce-123');
  assert.ok(csp.includes("script-src 'self' 'nonce-test-nonce-123' 'strict-dynamic'"));
  const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src')) ?? '';
  assert.equal(scriptSrc.includes("'unsafe-inline'"), false);
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
});

test('OPS-1 (Email): sendTransactionalEmail falls back to manual_token when unconfigured', async () => {
  const res = await sendTransactionalEmail(
    {
      to: 'user@example.com',
      subject: 'Test',
      text: 'Body',
      html: '<p>Body</p>',
      category: 'org_invite',
      requestId: 'req_mail_test',
    },
    {}
  );
  assert.equal(res.delivered, false);
  assert.equal(res.mode, 'manual_token');
});

test('DAT-11 (Modular KPI): buildRoleKpis reflects regional duty and VAT/GST per market', () => {
  const common = {
    datasetScopedSkus: BASE_SKUS.slice(0, 5),
    filteredSkus: BASE_SKUS.slice(0, 5),
    activeTier: null,
    role: 'all' as const,
    customSkusCount: 0,
    actualCount: 0,
    importedAdsSummary: null,
    priceTiers: [],
    checkedTasks: {},
    timeMode: 'all' as const,
    month: 10,
    activeQ: 'all' as const,
  };
  const usCards = buildRoleKpis({ ...common, region: 'US' });
  const euCards = buildRoleKpis({ ...common, region: 'EU' });
  assert.ok(usCards[3].sub.includes('12%'));
  assert.ok(euCards[3].sub.includes('8%'));
  assert.ok(euCards[3].sub.includes('VAT/GST 19%'));
});
