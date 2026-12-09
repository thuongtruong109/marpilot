import { randomUUID } from 'node:crypto';
import { AppError } from '@/shared/errors/error-codes';
import {
  getBusinessDb,
  withImmediateTransaction,
} from '@/server/db/sqlite-store';
import {
  defaultServerSnapshot,
  hashPassword,
  hasPermission,
  requirePermission,
  WORKSPACE_ROLES,
  type AuthenticatedActor,
  type WorkspaceRole,
} from '@/server/auth/rbac';
import { validateSnapshot, WORKSPACE_FIELDS } from '@/lib/workspace-schema';
import {
  convertToUsd,
  fromMinorUnits,
  isSupportedCurrency,
  toMinorUnits,
  type SupportedCurrency,
} from '@/domain/accounting/money';
import { boundedText, isCalendarDate } from '@/lib/validation';
import type { CashEntry, CashLedger } from '@/lib/finance';
import { DEFAULT_FX_RATES } from '@/lib/market-data';

export interface WorkspaceSummary {
  id: string;
  organizationId: string;
  name: string;
  defaultRegion: string;
  defaultCurrency: string;
  datasetMode: string;
  lockedThroughMonth: string | null;
  version: number;
  updatedAt: string;
}

export interface WorkspaceDetail extends WorkspaceSummary {
  snapshot: Record<string, unknown>;
}

function mapSnapshotFromStorageKeys(
  validatedByStorageKey: Record<string, unknown>,
  existingSnapshot: Record<string, unknown>
): Record<string, unknown> {
  const next = { ...existingSnapshot };
  for (const [fieldName, config] of Object.entries(WORKSPACE_FIELDS)) {
    if (Object.hasOwn(validatedByStorageKey, config.key)) {
      next[fieldName] = validatedByStorageKey[config.key];
    }
  }
  return next;
}

export function withIdempotency<T>(
  actor: AuthenticatedActor,
  endpoint: string,
  idempotencyKey: string | null | undefined,
  execute: () => { statusCode?: number; data: T }
): { statusCode: number; data: T; replayed: boolean } {
  const key = idempotencyKey?.trim();
  if (!key) {
    const res = execute();
    return { statusCode: res.statusCode ?? 200, data: res.data, replayed: false };
  }
  if (key.length > 128 || /[\x00-\x1f\x7f]/.test(key)) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Idempotency-Key không hợp lệ (tối đa 128 ký tự ASCII hiển thị).',
    });
  }

  const db = getBusinessDb();
  const existing = db
    .prepare(
      `SELECT status_code, response_json
       FROM idempotency_keys
       WHERE organization_id = ? AND user_id = ? AND endpoint = ? AND idempotency_key = ?`
    )
    .get(actor.organizationId, actor.userId, endpoint, key) as
    | { status_code: number; response_json: string }
    | undefined;

  if (existing) {
    return {
      statusCode: existing.status_code,
      data: JSON.parse(existing.response_json) as T,
      replayed: true,
    };
  }

  const res = execute();
  const statusCode = res.statusCode ?? 200;
  db.prepare(
    `INSERT OR IGNORE INTO idempotency_keys
     (organization_id, user_id, endpoint, idempotency_key, status_code, response_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    actor.organizationId,
    actor.userId,
    endpoint,
    key,
    statusCode,
    JSON.stringify(res.data),
    new Date().toISOString()
  );

  return { statusCode, data: res.data, replayed: false };
}

export function listOrganizationWorkspaces(
  actor: AuthenticatedActor
): WorkspaceSummary[] {
  requirePermission(actor, 'workspace:read');
  const db = getBusinessDb();
  const rows = db
    .prepare(
      `SELECT id, organization_id, name, default_region, default_currency, dataset_mode, locked_through_month, version, updated_at
       FROM workspaces
       WHERE organization_id = ?
       ORDER BY created_at ASC`
    )
    .all(actor.organizationId) as {
    id: string;
    organization_id: string;
    name: string;
    default_region: string;
    default_currency: string;
    dataset_mode: string;
    locked_through_month: string | null;
    version: number;
    updated_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    organizationId: r.organization_id,
    name: r.name,
    defaultRegion: r.default_region,
    defaultCurrency: r.default_currency,
    datasetMode: r.dataset_mode,
    lockedThroughMonth: r.locked_through_month,
    version: r.version,
    updatedAt: r.updated_at,
  }));
}

export function getBusinessWorkspace(
  actor: AuthenticatedActor,
  workspaceId: string
): WorkspaceDetail {
  requirePermission(actor, 'workspace:read');
  const db = getBusinessDb();
  const row = db
    .prepare(
      `SELECT id, organization_id, name, default_region, default_currency, dataset_mode, locked_through_month, version, snapshot_json, updated_at
       FROM workspaces
       WHERE id = ? AND organization_id = ?`
    )
    .get(workspaceId, actor.organizationId) as
    | {
        id: string;
        organization_id: string;
        name: string;
        default_region: string;
        default_currency: string;
        dataset_mode: string;
        locked_through_month: string | null;
        version: number;
        snapshot_json: string;
        updated_at: string;
      }
    | undefined;

  if (!row) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Workspace không tồn tại hoặc không thuộc tổ chức của bạn.',
      status: 404,
    });
  }

  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    defaultRegion: row.default_region,
    defaultCurrency: row.default_currency,
    datasetMode: row.dataset_mode,
    lockedThroughMonth: row.locked_through_month,
    version: row.version,
    updatedAt: row.updated_at,
    snapshot: JSON.parse(row.snapshot_json) as Record<string, unknown>,
  };
}

export function createBusinessWorkspace(
  actor: AuthenticatedActor,
  input: {
    name: string;
    defaultRegion?: string;
    datasetMode?: string;
    initialSnapshot?: unknown;
  },
  requestId: string
): WorkspaceDetail {
  requirePermission(actor, 'workspace:manage');
  const name = (input.name ?? '').trim();
  if (name.length < 2 || name.length > 100) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Tên Business Workspace cần từ 2 đến 100 ký tự.',
    });
  }
  const region = ['US', 'EU', 'UK', 'CA', 'AU'].includes(
    String(input.defaultRegion ?? 'US')
  )
    ? String(input.defaultRegion ?? 'US')
    : 'US';
  const datasetMode = ['all', 'actual', 'estimated_ai', 'demo'].includes(
    String(input.datasetMode ?? 'actual')
  )
    ? String(input.datasetMode ?? 'actual')
    : 'actual';

  let snapshot = defaultServerSnapshot();
  if (input.initialSnapshot !== undefined) {
    try {
      const validated = validateSnapshot(input.initialSnapshot, false);
      snapshot = mapSnapshotFromStorageKeys(validated, snapshot);
    } catch (err) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Dữ liệu khởi tạo workspace không hợp lệ.',
      });
    }
  }

  const db = getBusinessDb();
  const id = `ws_${randomUUID()}`;
  const now = new Date().toISOString();

  withImmediateTransaction(db, () => {
    db.prepare(
      `INSERT INTO workspaces
       (id, organization_id, name, default_region, default_currency, dataset_mode, version, snapshot_json, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'USD', ?, 1, ?, ?, ?, ?)`
    ).run(
      id,
      actor.organizationId,
      name,
      region,
      datasetMode,
      JSON.stringify(snapshot),
      actor.userId,
      now,
      now
    );

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'workspace.created', 'workspace', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      id,
      actor.userId,
      actor.email,
      actor.role,
      id,
      `Tạo Business Workspace "${name}" (${region}, mode=${datasetMode}).`,
      requestId,
      now
    );
  });

  return getBusinessWorkspace(actor, id);
}

function assertLockedPeriodRespected(
  lockedThroughMonth: string | null,
  previousLedger: CashLedger | undefined,
  nextLedger: CashLedger | undefined
) {
  if (!lockedThroughMonth || !previousLedger || !nextLedger) return;
  const isLockedDate = (date: string) => date.slice(0, 7) <= lockedThroughMonth;
  const prevLocked = previousLedger.entries.filter((e) => isLockedDate(e.date));
  const nextLocked = nextLedger.entries.filter((e) => isLockedDate(e.date));

  const serialize = (entries: CashEntry[]) =>
    JSON.stringify(
      [...entries]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((e) => [
          e.id,
          e.date,
          e.project,
          e.description,
          e.type,
          Math.round(e.amount * 100),
          e.reconciled,
        ])
    );

  if (serialize(prevLocked) !== serialize(nextLocked)) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: `Kỳ tài chính đến hết ${lockedThroughMonth} đã khóa. Không thể thêm, sửa hoặc xóa giao dịch trong kỳ đã khóa; hãy ghi bút toán điều chỉnh ở kỳ đang mở.`,
      status: 403,
    });
  }
}

export function syncBusinessWorkspaceSnapshot(
  actor: AuthenticatedActor,
  workspaceId: string,
  input: {
    expectedVersion: number;
    snapshot: Record<string, unknown>;
    lockedThroughMonth?: string | null;
    mutationSummary?: string;
  },
  requestId: string
): WorkspaceDetail {
  if (
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1
  ) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'expectedVersion phải là số nguyên dương để kiểm soát xung đột.',
    });
  }
  if (
    !input.snapshot ||
    typeof input.snapshot !== 'object' ||
    Array.isArray(input.snapshot)
  ) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Payload snapshot đồng bộ không hợp lệ.',
    });
  }

  // Enforce granular RBAC per section touched
  const touchedKeys = Object.keys(input.snapshot);
  if (touchedKeys.length === 0 && input.lockedThroughMonth === undefined) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Không có trường dữ liệu nào để đồng bộ.',
    });
  }
  if (touchedKeys.includes('ledger')) {
    requirePermission(actor, 'finance:write');
  }
  if (input.lockedThroughMonth !== undefined) {
    requirePermission(actor, 'finance:approve');
    if (
      input.lockedThroughMonth !== null &&
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.lockedThroughMonth)
    ) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Kỳ khóa sổ phải có định dạng YYYY-MM.',
      });
    }
  }
  if (touchedKeys.includes('adsSummary')) {
    requirePermission(actor, 'marketing:write');
  }
  if (touchedKeys.includes('rules')) {
    requirePermission(actor, 'automation:run');
  }
  const productFields = [
    'customSkus',
    'priceTiers',
    'savedSkuIds',
    'checkedTasks',
    'analysisHistory',
    'reviews',
    'views',
    'research',
    'forecastSettings',
    'mmoSettings',
  ];
  if (touchedKeys.some((k) => productFields.includes(k))) {
    if (!hasPermission(actor.role, 'products:write')) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: `Vai trò "${actor.role}" chỉ có quyền xem danh mục nghiên cứu.`,
        status: 403,
      });
    }
  }

  let validatedByStorageKey: Record<string, unknown> = {};
  if (touchedKeys.length > 0) {
    try {
      validatedByStorageKey = validateSnapshot(input.snapshot, false);
    } catch (err) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message:
          err instanceof Error ? err.message : 'Dữ liệu snapshot không hợp lệ.',
      });
    }
  }

  const db = getBusinessDb();
  const now = new Date().toISOString();

  withImmediateTransaction(db, () => {
    const row = db
      .prepare(
        `SELECT id, version, snapshot_json, locked_through_month
         FROM workspaces
         WHERE id = ? AND organization_id = ?`
      )
      .get(workspaceId, actor.organizationId) as
      | {
          id: string;
          version: number;
          snapshot_json: string;
          locked_through_month: string | null;
        }
      | undefined;

    if (!row) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Workspace không tồn tại hoặc không thuộc tổ chức của bạn.',
        status: 404,
      });
    }

    if (row.version !== input.expectedVersion) {
      throw new AppError({
        code: 'VERSION_CONFLICT',
        message: `Dữ liệu workspace đã được thành viên khác cập nhật lên phiên bản v${row.version} (bạn đang sửa từ v${input.expectedVersion}). Không tự động ghi đè; hãy tải bản mới nhất trước.`,
        status: 409,
        details: {
          expectedVersion: input.expectedVersion,
          currentVersion: row.version,
        },
      });
    }

    const currentSnapshot = JSON.parse(row.snapshot_json) as Record<
      string,
      unknown
    >;
    const mergedSnapshot = mapSnapshotFromStorageKeys(
      validatedByStorageKey,
      currentSnapshot
    );

    const effectiveLock =
      input.lockedThroughMonth !== undefined
        ? input.lockedThroughMonth
        : row.locked_through_month;

    if (touchedKeys.includes('ledger')) {
      assertLockedPeriodRespected(
        row.locked_through_month,
        currentSnapshot.ledger as CashLedger | undefined,
        mergedSnapshot.ledger as CashLedger | undefined
      );
    }

    const nextVersion = row.version + 1;
    db.prepare(
      `UPDATE workspaces
       SET snapshot_json = ?, locked_through_month = ?, version = ?, updated_by = ?, updated_at = ?
       WHERE id = ? AND organization_id = ?`
    ).run(
      JSON.stringify(mergedSnapshot),
      effectiveLock,
      nextVersion,
      actor.userId,
      now,
      workspaceId,
      actor.organizationId
    );

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'workspace.synced', 'workspace', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      workspaceId,
      actor.userId,
      actor.email,
      actor.role,
      workspaceId,
      input.mutationSummary?.slice(0, 300) ||
        `Đồng bộ (${touchedKeys.join(', ') || 'period_lock'}) → v${nextVersion}`,
      requestId,
      now
    );
  });

  return getBusinessWorkspace(actor, workspaceId);
}

export interface CreateTransactionInput {
  workspaceId: string;
  accountId?: string;
  targetAccountId?: string;
  date: string;
  project: string;
  category?: string;
  description: string;
  type: 'income' | 'expense' | 'transfer' | 'refund' | 'adjustment';
  amount: number;
  currency?: SupportedCurrency;
  fxRatePerUsd?: number;
  externalSource?: string;
  externalId?: string;
  reversalOfId?: string;
}

export function createBusinessTransaction(
  actor: AuthenticatedActor,
  input: CreateTransactionInput,
  requestId: string
) {
  requirePermission(actor, 'finance:write');
  if (!isCalendarDate(input.date)) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Ngày giao dịch không hợp lệ (cần YYYY-MM-DD thực tế).',
    });
  }
  const project = (input.project ?? '').trim();
  const description = (input.description ?? '').trim();
  if (
    !project ||
    !boundedText(project, 100) ||
    !description ||
    !boundedText(description, 300)
  ) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Dự án (≤100 ký tự) và mô tả (≤300 ký tự) không được để trống.',
    });
  }
  if (
    !['income', 'expense', 'transfer', 'refund', 'adjustment'].includes(
      input.type
    )
  ) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Loại giao dịch tài chính không hợp lệ.',
    });
  }
  const currency: SupportedCurrency = input.currency ?? 'USD';
  if (!isSupportedCurrency(currency)) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: `Tiền tệ ${String(input.currency)} chưa được hỗ trợ.`,
    });
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 1e9) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Số tiền giao dịch phải dương và không vượt 1.000.000.000.',
    });
  }
  if (input.type === 'transfer') {
    if (!input.targetAccountId || input.targetAccountId === (input.accountId ?? 'operating_usd')) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Chuyển khoản nội bộ cần tài khoản nhận khác tài khoản nguồn.',
      });
    }
  }

  const originalMinor = toMinorUnits(input.amount, currency);
  const converted = convertToUsd({
    amount: input.amount,
    currency,
    rates: DEFAULT_FX_RATES,
    ratePerUsd: input.fxRatePerUsd,
  });
  if (converted.amountUsdCents <= 0) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Giá trị quy đổi USD phải tối thiểu $0.01.',
    });
  }

  const db = getBusinessDb();
  const txId = `txn_${randomUUID()}`;
  const now = new Date().toISOString();

  return withImmediateTransaction(db, () => {
    const ws = db
      .prepare(
        `SELECT id, locked_through_month, snapshot_json, version
         FROM workspaces
         WHERE id = ? AND organization_id = ?`
      )
      .get(input.workspaceId, actor.organizationId) as
      | {
          id: string;
          locked_through_month: string | null;
          snapshot_json: string;
          version: number;
        }
      | undefined;

    if (!ws) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Workspace không tồn tại hoặc không thuộc tổ chức của bạn.',
        status: 404,
      });
    }

    if (
      ws.locked_through_month &&
      input.date.slice(0, 7) <= ws.locked_through_month
    ) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: `Kỳ ${input.date.slice(0, 7)} đã khóa sổ (khóa đến ${ws.locked_through_month}). Hãy ghi bút toán điều chỉnh vào kỳ đang mở.`,
        status: 403,
      });
    }

    if (input.externalSource && input.externalId) {
      const duplicate = db
        .prepare(
          `SELECT id FROM transactions
           WHERE organization_id = ? AND workspace_id = ? AND external_source = ? AND external_id = ?`
        )
        .get(
          actor.organizationId,
          input.workspaceId,
          input.externalSource,
          input.externalId
        ) as { id: string } | undefined;
      if (duplicate) {
        throw new AppError({
          code: 'VERSION_CONFLICT',
          message: `Giao dịch đồng bộ ngoài (${input.externalSource}:${input.externalId}) đã tồn tại.`,
          status: 409,
          details: { existingTransactionId: duplicate.id },
        });
      }
    }

    db.prepare(
      `INSERT INTO transactions
       (id, organization_id, workspace_id, account_id, target_account_id, date, project, category, description, type,
        amount_usd_cents, original_amount_minor, original_currency, fx_rate_per_usd, reconciled, external_source, external_id, reversal_of_id, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
    ).run(
      txId,
      actor.organizationId,
      input.workspaceId,
      input.accountId ?? 'operating_usd',
      input.targetAccountId ?? null,
      input.date,
      project,
      input.category ?? 'general',
      description,
      input.type,
      converted.amountUsdCents,
      originalMinor,
      currency,
      converted.ratePerUsd,
      input.externalSource ?? null,
      input.externalId ?? null,
      input.reversalOfId ?? null,
      actor.userId,
      now
    );

    // Mirror income/expense/refund/adjustment into snapshot.ledger if not transfer (transfers don't inflate income/expense!)
    if (input.type !== 'transfer') {
      const snapshot = JSON.parse(ws.snapshot_json) as Record<string, unknown>;
      const ledger = (snapshot.ledger as CashLedger | undefined) ?? {
        openingBalance: 0,
        entries: [],
      };
      if (ledger.entries.length < 10000) {
        const mappedType: 'income' | 'expense' =
          input.type === 'income' || input.type === 'adjustment'
            ? 'income'
            : 'expense';
        const ledgerEntry: CashEntry = {
          id: txId,
          date: input.date,
          project,
          description:
            currency === 'USD'
              ? description
              : `${description} [${input.amount} ${currency} @ ${converted.ratePerUsd}]`,
          type: mappedType,
          amount: fromMinorUnits(converted.amountUsdCents, 'USD'),
          reconciled: false,
        };
        snapshot.ledger = {
          ...ledger,
          entries: [ledgerEntry, ...ledger.entries],
        };
        db.prepare(
          'UPDATE workspaces SET snapshot_json = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ?'
        ).run(JSON.stringify(snapshot), actor.userId, now, input.workspaceId);
      }
    }

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'transaction.created', 'transaction', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      input.workspaceId,
      actor.userId,
      actor.email,
      actor.role,
      txId,
      `Ghi nhận ${input.type} ${fromMinorUnits(converted.amountUsdCents, 'USD').toFixed(2)} USD (${project}: ${description.slice(0, 80)})`,
      requestId,
      now
    );

    return {
      id: txId,
      workspaceId: input.workspaceId,
      accountId: input.accountId ?? 'operating_usd',
      targetAccountId: input.targetAccountId ?? null,
      date: input.date,
      project,
      category: input.category ?? 'general',
      description,
      type: input.type,
      amountUsd: fromMinorUnits(converted.amountUsdCents, 'USD'),
      amountUsdCents: converted.amountUsdCents,
      originalAmount: fromMinorUnits(originalMinor, currency),
      originalCurrency: currency,
      fxRatePerUsd: converted.ratePerUsd,
      reconciled: false,
      createdAt: now,
    };
  });
}

export function listBusinessTransactions(
  actor: AuthenticatedActor,
  workspaceId: string,
  filters: { month?: string; project?: string; limit?: number } = {}
) {
  requirePermission(actor, 'workspace:read');
  getBusinessWorkspace(actor, workspaceId);
  const db = getBusinessDb();
  const limit = Math.min(500, Math.max(1, filters.limit ?? 100));
  const rows = db
    .prepare(
      `SELECT id, account_id, target_account_id, date, project, category, description, type,
              amount_usd_cents, original_amount_minor, original_currency, fx_rate_per_usd, reconciled, reversal_of_id, created_at
       FROM transactions
       WHERE organization_id = ? AND workspace_id = ?
         AND (? = '' OR substr(date, 1, 7) = ?)
         AND (? = '' OR project = ?)
       ORDER BY date DESC, created_at DESC
       LIMIT ?`
    )
    .all(
      actor.organizationId,
      workspaceId,
      filters.month ?? '',
      filters.month ?? '',
      filters.project ?? '',
      filters.project ?? '',
      limit
    ) as {
    id: string;
    account_id: string;
    target_account_id: string | null;
    date: string;
    project: string;
    category: string;
    description: string;
    type: string;
    amount_usd_cents: number;
    original_amount_minor: number;
    original_currency: SupportedCurrency;
    fx_rate_per_usd: number;
    reconciled: number;
    reversal_of_id: string | null;
    created_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    accountId: r.account_id,
    targetAccountId: r.target_account_id,
    date: r.date,
    project: r.project,
    category: r.category,
    description: r.description,
    type: r.type,
    amountUsd: fromMinorUnits(r.amount_usd_cents, 'USD'),
    amountUsdCents: r.amount_usd_cents,
    originalAmount: fromMinorUnits(
      r.original_amount_minor,
      r.original_currency
    ),
    originalCurrency: r.original_currency,
    fxRatePerUsd: r.fx_rate_per_usd,
    reconciled: r.reconciled === 1,
    reversalOfId: r.reversal_of_id,
    createdAt: r.created_at,
  }));
}

export function listOrganizationMembers(actor: AuthenticatedActor) {
  requirePermission(actor, 'workspace:read');
  const db = getBusinessDb();
  return db
    .prepare(
      `SELECT m.id AS membershipId, m.role, m.created_at AS joinedAt, u.id AS userId, u.email, u.display_name AS displayName
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.organization_id = ?
       ORDER BY m.created_at ASC`
    )
    .all(actor.organizationId);
}

export function addOrganizationMember(
  actor: AuthenticatedActor,
  input: {
    email: string;
    displayName: string;
    password: string;
    role: WorkspaceRole;
  },
  requestId: string
) {
  requirePermission(actor, 'members:manage');
  const email = (input.email ?? '').trim().toLowerCase();
  const displayName = (input.displayName ?? '').trim();
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    displayName.length < 2 ||
    displayName.length > 120
  ) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Email và tên thành viên không hợp lệ.',
    });
  }
  if (!WORKSPACE_ROLES.includes(input.role)) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Vai trò phân quyền RBAC không hợp lệ.',
    });
  }
  if (input.role === 'owner' && actor.role !== 'owner') {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Chỉ Owner mới có thể gán quyền Owner.',
    });
  }

  const db = getBusinessDb();
  const now = new Date().toISOString();

  return withImmediateTransaction(db, () => {
    let user = db
      .prepare('SELECT id, email, display_name FROM users WHERE email = ?')
      .get(email) as
      | { id: string; email: string; display_name: string }
      | undefined;

    if (!user) {
      if (
        typeof input.password !== 'string' ||
        input.password.length < 10 ||
        input.password.length > 256
      ) {
        throw new AppError({
          code: 'VALIDATION_ERROR',
          message: 'Thành viên mới cần mật khẩu khởi tạo từ 10 ký tự trở lên.',
        });
      }
      const userId = `usr_${randomUUID()}`;
      db.prepare(
        'INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(userId, email, displayName, hashPassword(input.password), now);
      user = { id: userId, email, display_name: displayName };
    }

    const existingMembership = db
      .prepare(
        'SELECT id FROM memberships WHERE organization_id = ? AND user_id = ?'
      )
      .get(actor.organizationId, user.id) as { id: string } | undefined;

    if (existingMembership) {
      db.prepare(
        'UPDATE memberships SET role = ? WHERE id = ? AND organization_id = ?'
      ).run(input.role, existingMembership.id, actor.organizationId);
    } else {
      db.prepare(
        'INSERT INTO memberships (id, organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(
        `mem_${randomUUID()}`,
        actor.organizationId,
        user.id,
        input.role,
        now
      );
    }

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'member.upserted', 'membership', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      actor.userId,
      actor.email,
      actor.role,
      user.id,
      `Cấp quyền "${input.role}" cho thành viên ${email}.`,
      requestId,
      now
    );

    return {
      userId: user.id,
      email: user.email,
      displayName: user.display_name,
      role: input.role,
    };
  });
}

export function listOrganizationAuditLogs(
  actor: AuthenticatedActor,
  workspaceId?: string,
  limit = 50
) {
  requirePermission(actor, 'workspace:read');
  const db = getBusinessDb();
  const safeLimit = Math.min(200, Math.max(1, limit));
  return db
    .prepare(
      `SELECT id, workspace_id AS workspaceId, actor_email AS actorEmail, actor_role AS actorRole,
              action, resource_type AS resourceType, resource_id AS resourceId, summary, request_id AS requestId, created_at AS createdAt
       FROM audit_logs
       WHERE organization_id = ?
         AND (? = '' OR workspace_id = ? OR workspace_id IS NULL)
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(actor.organizationId, workspaceId ?? '', workspaceId ?? '', safeLimit);
}

export const SUPPORTED_JOB_TYPES = [
  'analysis',
  'forecast',
  'automation_eval',
  'export_audit',
] as const;

export type BusinessJobType = (typeof SUPPORTED_JOB_TYPES)[number];

export interface BusinessJobRecord {
  id: string;
  workspaceId: string;
  type: BusinessJobType;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  input: Record<string, unknown>;
  result: Record<string, unknown> | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

function mapJobRow(row: {
  id: string;
  workspace_id: string;
  type: BusinessJobType;
  status: BusinessJobRecord['status'];
  input_json: string;
  result_json: string | null;
  error_code: string | null;
  error_message: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}): BusinessJobRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    type: row.type,
    status: row.status,
    input: JSON.parse(row.input_json) as Record<string, unknown>,
    result: row.result_json
      ? (JSON.parse(row.result_json) as Record<string, unknown>)
      : null,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listBusinessJobs(
  actor: AuthenticatedActor,
  workspaceId: string,
  limit = 30
): BusinessJobRecord[] {
  requirePermission(actor, 'workspace:read');
  getBusinessWorkspace(actor, workspaceId);
  const db = getBusinessDb();
  const safeLimit = Math.min(100, Math.max(1, limit));
  const rows = db
    .prepare(
      `SELECT id, workspace_id, type, status, input_json, result_json, error_code, error_message, created_by, created_at, updated_at
       FROM jobs
       WHERE organization_id = ? AND workspace_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(actor.organizationId, workspaceId, safeLimit) as Parameters<
    typeof mapJobRow
  >[0][];
  return rows.map(mapJobRow);
}

export function createBusinessJob(
  actor: AuthenticatedActor,
  input: {
    workspaceId: string;
    type: BusinessJobType;
    payload?: Record<string, unknown>;
    deferExecution?: boolean;
  },
  requestId: string
): BusinessJobRecord {
  requirePermission(actor, 'automation:run');
  if (!SUPPORTED_JOB_TYPES.includes(input.type)) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: `Loại tác vụ "${String(input.type)}" không hợp lệ.`,
    });
  }

  const workspace = getBusinessWorkspace(actor, input.workspaceId);
  const db = getBusinessDb();
  const jobId = `job_${randomUUID()}`;
  const startedAt = performance.now();
  const now = new Date().toISOString();
  const safePayload =
    input.payload &&
    typeof input.payload === 'object' &&
    !Array.isArray(input.payload)
      ? input.payload
      : {};

  let status: BusinessJobRecord['status'] = input.deferExecution
    ? 'queued'
    : 'completed';
  let resultPayload: Record<string, unknown> | null = null;

  if (!input.deferExecution) {
    const customSkus = Array.isArray(workspace.snapshot.customSkus)
      ? workspace.snapshot.customSkus
      : [];
    const rules = Array.isArray(workspace.snapshot.rules)
      ? workspace.snapshot.rules
      : [];
    const ledger = (workspace.snapshot.ledger as CashLedger | undefined) ?? {
      openingBalance: 0,
      entries: [],
    };
    const elapsedMs =
      Math.round((performance.now() - startedAt) * 100) / 100;

    resultPayload = {
      workspaceVersionPinned: workspace.version,
      datasetModePinned:
        typeof safePayload.datasetMode === 'string'
          ? safePayload.datasetMode
          : workspace.datasetMode,
      regionPinned:
        typeof safePayload.region === 'string'
          ? safePayload.region
          : workspace.defaultRegion,
      customSkuCount: customSkus.length,
      ruleCount: rules.length,
      ledgerEntryCount: ledger.entries.length,
      durationMs: elapsedMs,
      completedAt: now,
    };
    status = 'completed';
  }

  withImmediateTransaction(db, () => {
    db.prepare(
      `INSERT INTO jobs
       (id, organization_id, workspace_id, type, status, input_json, result_json, error_code, error_message, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`
    ).run(
      jobId,
      actor.organizationId,
      input.workspaceId,
      input.type,
      status,
      JSON.stringify(safePayload),
      resultPayload ? JSON.stringify(resultPayload) : null,
      actor.userId,
      now,
      now
    );

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'job.created', 'job', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      input.workspaceId,
      actor.userId,
      actor.email,
      actor.role,
      jobId,
      `Tạo tác vụ ${input.type} (${status}) trên workspace v${workspace.version}.`,
      requestId,
      now
    );
  });

  const row = db
    .prepare(
      `SELECT id, workspace_id, type, status, input_json, result_json, error_code, error_message, created_by, created_at, updated_at
       FROM jobs
       WHERE id = ? AND organization_id = ?`
    )
    .get(jobId, actor.organizationId) as Parameters<typeof mapJobRow>[0];

  return mapJobRow(row);
}

export function cancelBusinessJob(
  actor: AuthenticatedActor,
  jobId: string,
  requestId: string
): BusinessJobRecord {
  requirePermission(actor, 'automation:run');
  const db = getBusinessDb();
  const now = new Date().toISOString();

  withImmediateTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT id, workspace_id, status
         FROM jobs
         WHERE id = ? AND organization_id = ?`
      )
      .get(jobId, actor.organizationId) as
      | {
          id: string;
          workspace_id: string;
          status: BusinessJobRecord['status'];
        }
      | undefined;

    if (!existing) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Tác vụ không tồn tại hoặc không thuộc tổ chức của bạn.',
        status: 404,
      });
    }

    if (existing.status === 'completed' || existing.status === 'failed') {
      throw new AppError({
        code: 'VERSION_CONFLICT',
        message: `Tác vụ đã kết thúc với trạng thái "${existing.status}" nên không thể hủy.`,
        status: 409,
      });
    }

    if (existing.status !== 'cancelled') {
      db.prepare(
        `UPDATE jobs
         SET status = 'cancelled', error_code = 'ANALYSIS_CANCELLED', error_message = 'Người dùng đã hủy tác vụ.', updated_at = ?
         WHERE id = ? AND organization_id = ?`
      ).run(now, jobId, actor.organizationId);

      db.prepare(
        `INSERT INTO audit_logs
         (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'job.cancelled', 'job', ?, 'Hủy tác vụ nền theo yêu cầu người dùng.', ?, ?)`
      ).run(
        `aud_${randomUUID()}`,
        actor.organizationId,
        existing.workspace_id,
        actor.userId,
        actor.email,
        actor.role,
        jobId,
        requestId,
        now
      );
    }
  });

  const row = db
    .prepare(
      `SELECT id, workspace_id, type, status, input_json, result_json, error_code, error_message, created_by, created_at, updated_at
       FROM jobs
       WHERE id = ? AND organization_id = ?`
    )
    .get(jobId, actor.organizationId) as Parameters<typeof mapJobRow>[0];

  return mapJobRow(row);
}
