import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MARPILOT_DB_PATH = ':memory:';

import {
  getAppliedSchemaVersion,
  resetBusinessDbForTests,
} from '../src/server/db/sqlite-store';
import {
  changeBusinessPassword,
  isSignupAllowed,
  loginBusinessUser,
  loginBusinessUserAsync,
  registerOrganizationOwner,
  revokeAllUserSessions,
} from '../src/server/auth/rbac';
import {
  clearEmailAuthRateLimit,
  enforceAuthRateLimit,
} from '../src/server/auth/rate-limit';
import {
  addOrganizationMember,
  createBusinessJob,
  createBusinessTransaction,
  getBusinessWorkspace,
  listBusinessTransactions,
  listOrganizationAuditLogs,
  listOrganizationMembers,
  removeOrganizationMember,
  setWorkspacePeriodLock,
  syncBusinessWorkspaceSnapshot,
} from '../src/server/services/workspace-service';
import { AppError } from '../src/shared/errors/error-codes';
import { parseLocalizedNumber } from '../src/lib/number-parse';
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
