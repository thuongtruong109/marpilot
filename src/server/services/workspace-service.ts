import { randomBytes, randomUUID } from 'node:crypto';
import { AppError } from '@/shared/errors/error-codes';
import {
  getBusinessDb,
  withImmediateTransaction,
} from '@/server/db/sqlite-store';
import {
  BIZ_SESSION_TTL_SECONDS,
  defaultServerSnapshot,
  hashPassword,
  hashPasswordAsync,
  hashSessionToken,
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
import { BASE_SKUS, DEFAULT_FX_RATES } from '@/lib/market-data';
import {
  buildTwelveMonthForecast,
  getEffectiveSkuMetrics,
  getSkuScore,
} from '@/lib/calculations';
import { DEFAULT_FORECAST, type ForecastSettings } from '@/lib/simulation-settings';
import type { RegionCode, SkuItem } from '@/types/mmo';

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

  const parsedSnapshot = JSON.parse(row.snapshot_json) as Record<
    string,
    unknown
  >;
  // SEC-9: Redact financial ledger from workspace snapshot for roles without finance:read
  if (!hasPermission(actor.role, 'finance:read')) {
    delete parsedSnapshot.ledger;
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
    snapshot: parsedSnapshot,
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

  // FIN-3: Opening balance cannot be changed while any period is locked
  const prevOpeningCents = Math.round((previousLedger.openingBalance ?? 0) * 100);
  const nextOpeningCents = Math.round((nextLedger.openingBalance ?? 0) * 100);
  if (prevOpeningCents !== nextOpeningCents) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: `Không thể thay đổi số dư mở sổ khi đang khóa kỳ tài chính đến ${lockedThroughMonth}.`,
      status: 403,
    });
  }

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

export function setWorkspacePeriodLock(
  actor: AuthenticatedActor,
  workspaceId: string,
  input: {
    lockedThroughMonth: string | null;
    reason: string;
  },
  requestId: string
): WorkspaceDetail {
  requirePermission(actor, 'finance:approve');
  const reason = (input.reason ?? '').trim();
  if (reason.length < 3 || reason.length > 300) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Thay đổi khóa sổ kế toán yêu cầu lý do rõ ràng (3–300 ký tự).',
    });
  }
  if (
    input.lockedThroughMonth !== null &&
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.lockedThroughMonth)
  ) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Kỳ khóa sổ phải có định dạng YYYY-MM hoặc null để mở khóa.',
    });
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

    const isUnlockOrLower =
      row.locked_through_month !== null &&
      (input.lockedThroughMonth === null ||
        input.lockedThroughMonth < row.locked_through_month);

    if (isUnlockOrLower && actor.role !== 'owner') {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message:
          'Chỉ Owner mới được phép mở khóa hoặc lùi kỳ khóa sổ tài chính.',
        status: 403,
      });
    }

    const snapshot = JSON.parse(row.snapshot_json) as Record<string, unknown>;
    const currentLedger = (snapshot.ledger as CashLedger | undefined) ?? {
      openingBalance: 0,
      entries: [],
    };
    snapshot.ledger = {
      ...currentLedger,
      lockedThroughMonth: input.lockedThroughMonth ?? undefined,
    };

    const nextVersion = row.version + 1;
    db.prepare(
      `UPDATE workspaces
       SET locked_through_month = ?, snapshot_json = ?, version = ?, updated_by = ?, updated_at = ?
       WHERE id = ? AND organization_id = ?`
    ).run(
      input.lockedThroughMonth,
      JSON.stringify(snapshot),
      nextVersion,
      actor.userId,
      now,
      workspaceId,
      actor.organizationId
    );

    db.prepare(
      `INSERT INTO period_lock_history
       (id, organization_id, workspace_id, previous_locked_month, next_locked_month, reason, actor_user_id, actor_email, actor_role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `plk_${randomUUID()}`,
      actor.organizationId,
      workspaceId,
      row.locked_through_month,
      input.lockedThroughMonth,
      reason,
      actor.userId,
      actor.email,
      actor.role,
      now
    );

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'workspace.period_lock_updated', 'workspace', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      workspaceId,
      actor.userId,
      actor.email,
      actor.role,
      workspaceId,
      `Khóa sổ: ${row.locked_through_month ?? 'không'} → ${input.lockedThroughMonth ?? 'mở khóa'} (Lý do: ${reason})`,
      requestId,
      now
    );
  });

  return getBusinessWorkspace(actor, workspaceId);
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

    // FIN-1 & FIN-3: Single source of truth for period lock; only Owner can unlock/lower
    const nextLedgerObj = mergedSnapshot.ledger as CashLedger | undefined;
    const requestedLock =
      input.lockedThroughMonth !== undefined
        ? input.lockedThroughMonth
        : touchedKeys.includes('ledger') && nextLedgerObj?.lockedThroughMonth
          ? nextLedgerObj.lockedThroughMonth
          : row.locked_through_month;

    const isUnlockOrLower =
      row.locked_through_month !== null &&
      (requestedLock === null || requestedLock < row.locked_through_month);
    if (isUnlockOrLower && actor.role !== 'owner') {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Chỉ Owner mới được phép mở khóa hoặc lùi kỳ khóa sổ tài chính.',
        status: 403,
      });
    }

    // If a non-approver sends a ledger with a NEW lock month, keep server lock unless they have finance:approve
    const effectiveLock =
      requestedLock !== row.locked_through_month
        ? (requirePermission(actor, 'finance:approve'), requestedLock)
        : row.locked_through_month;

    if (touchedKeys.includes('ledger')) {
      assertLockedPeriodRespected(
        row.locked_through_month,
        currentSnapshot.ledger as CashLedger | undefined,
        nextLedgerObj
      );

      // FIN-2: Prevent snapshot sync from deleting or altering entries recorded in server `transactions` table
      const serverTxs = db
        .prepare(
          `SELECT id, date, amount_usd_cents, type
           FROM transactions
           WHERE organization_id = ? AND workspace_id = ? AND type != 'transfer'`
        )
        .all(actor.organizationId, workspaceId) as {
        id: string;
        date: string;
        amount_usd_cents: number;
        type: string;
      }[];
      if (serverTxs.length > 0) {
        const incomingById = new Map(
          (nextLedgerObj?.entries ?? []).map((e) => [e.id, e])
        );
        for (const tx of serverTxs) {
          const matched = incomingById.get(tx.id);
          if (!matched) {
            throw new AppError({
              code: 'VERSION_CONFLICT',
              message: `Snapshot làm mất bút toán máy chủ (${tx.id}). Không được xóa giao dịch đã ghi nhận; hãy tạo bút toán đảo chiều (reversal).`,
              status: 409,
              details: { missingTransactionId: tx.id },
            });
          }
          if (
            matched.date !== tx.date ||
            Math.round(matched.amount * 100) !== tx.amount_usd_cents
          ) {
            throw new AppError({
              code: 'VERSION_CONFLICT',
              message: `Snapshot sửa đổi bút toán máy chủ (${tx.id}). Không được sửa giao dịch đã ghi nhận; hãy dùng bút toán điều chỉnh.`,
              status: 409,
              details: { modifiedTransactionId: tx.id },
            });
          }
        }
      }

      if (nextLedgerObj) {
        mergedSnapshot.ledger = {
          ...nextLedgerObj,
          lockedThroughMonth: effectiveLock ?? undefined,
        };
      }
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
  direction?: 'income' | 'expense';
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

  // FIN-5: Validate FX rate override bounds against server reference rate
  if (currency !== 'USD' && input.fxRatePerUsd !== undefined) {
    const refRate = DEFAULT_FX_RATES[currency as keyof typeof DEFAULT_FX_RATES];
    if (
      !Number.isFinite(input.fxRatePerUsd) ||
      input.fxRatePerUsd <= 0 ||
      (refRate &&
        (input.fxRatePerUsd < refRate * 0.5 || input.fxRatePerUsd > refRate * 1.5))
    ) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: `Tỷ giá ${currency}/USD (${input.fxRatePerUsd}) vượt ngoài biên độ hợp lệ ±50% so với tỷ giá tham chiếu máy chủ (${refRate}).`,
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

    // FIN-4: Validate reversalOfId exists, belongs to same workspace, and is not already reversed
    let reversedOriginalType: string | null = null;
    if (input.reversalOfId) {
      const targetTx = db
        .prepare(
          `SELECT id, type FROM transactions
           WHERE id = ? AND organization_id = ? AND workspace_id = ?`
        )
        .get(input.reversalOfId, actor.organizationId, input.workspaceId) as
        | { id: string; type: string }
        | undefined;
      if (!targetTx) {
        throw new AppError({
          code: 'VALIDATION_ERROR',
          message: `Không tìm thấy giao dịch gốc (${input.reversalOfId}) trong workspace này để đảo chiều.`,
        });
      }
      const alreadyReversed = db
        .prepare(
          `SELECT id FROM transactions
           WHERE reversal_of_id = ? AND organization_id = ? AND workspace_id = ?`
        )
        .get(input.reversalOfId, actor.organizationId, input.workspaceId) as
        | { id: string }
        | undefined;
      if (alreadyReversed) {
        throw new AppError({
          code: 'VERSION_CONFLICT',
          message: `Giao dịch (${input.reversalOfId}) đã được đảo chiều trước đó (${alreadyReversed.id}).`,
          status: 409,
        });
      }
      reversedOriginalType = targetTx.type;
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
      if (ledger.entries.length >= 10000) {
        throw new AppError({
          code: 'VALIDATION_ERROR',
          message:
            'Sổ thu chi đã đạt giới hạn 10.000 dòng. Hãy lưu trữ kỳ cũ trước khi ghi thêm giao dịch mới.',
          status: 409,
        });
      }
      let mappedType: 'income' | 'expense';
      if (input.direction === 'income' || input.direction === 'expense') {
        mappedType = input.direction;
      } else if (reversedOriginalType === 'income') {
        mappedType = 'expense';
      } else if (reversedOriginalType === 'expense') {
        mappedType = 'income';
      } else if (input.type === 'income' || input.type === 'adjustment') {
        mappedType = 'income';
      } else {
        mappedType = 'expense';
      }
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
        lockedThroughMonth: ws.locked_through_month ?? undefined,
        entries: [ledgerEntry, ...ledger.entries],
      };
      db.prepare(
        'UPDATE workspaces SET snapshot_json = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ?'
      ).run(JSON.stringify(snapshot), actor.userId, now, input.workspaceId);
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
  requirePermission(actor, 'finance:read');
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
  requirePermission(actor, 'members:read');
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
      status: 403,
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

    if (user && user.id === actor.userId) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Không thể tự thay đổi vai trò của chính mình.',
        status: 403,
      });
    }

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
        'SELECT id, role FROM memberships WHERE organization_id = ? AND user_id = ?'
      )
      .get(actor.organizationId, user.id) as
      | { id: string; role: WorkspaceRole }
      | undefined;

    if (existingMembership) {
      // SEC-2: Admin cannot demote/modify Owner
      if (existingMembership.role === 'owner' && actor.role !== 'owner') {
        throw new AppError({
          code: 'PERMISSION_DENIED',
          message: 'Admin không có quyền thay đổi vai trò của Owner.',
          status: 403,
        });
      }
      // SEC-2: Must always retain at least 1 Owner in the organization
      if (existingMembership.role === 'owner' && input.role !== 'owner') {
        const ownerCountRow = db
          .prepare(
            "SELECT COUNT(*) AS c FROM memberships WHERE organization_id = ? AND role = 'owner'"
          )
          .get(actor.organizationId) as { c: number };
        if (ownerCountRow.c <= 1) {
          throw new AppError({
            code: 'PERMISSION_DENIED',
            message: 'Tổ chức phải luôn có ít nhất 1 Owner.',
            status: 409,
          });
        }
      }
      db.prepare(
        'UPDATE memberships SET role = ? WHERE id = ? AND organization_id = ?'
      ).run(input.role, existingMembership.id, actor.organizationId);
    } else {
      // SEC-5: Never silently attach an existing user from another organization without consent
      const otherOrgMembership = db
        .prepare(
          'SELECT organization_id FROM memberships WHERE user_id = ? AND organization_id != ? LIMIT 1'
        )
        .get(user.id, actor.organizationId) as { organization_id: string } | undefined;
      if (otherOrgMembership) {
        throw new AppError({
          code: 'PERMISSION_DENIED',
          message:
            'Tài khoản này đã thuộc một tổ chức khác. Không thể tự động thêm khi chưa có lời mời được người dùng chấp nhận.',
          status: 409,
        });
      }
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

export function removeOrganizationMember(
  actor: AuthenticatedActor,
  targetUserId: string,
  requestId: string
): { removedUserId: string } {
  requirePermission(actor, 'members:manage');
  if (targetUserId === actor.userId) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Không thể tự xóa chính mình khỏi tổ chức.',
      status: 403,
    });
  }
  const db = getBusinessDb();
  const now = new Date().toISOString();

  return withImmediateTransaction(db, () => {
    const target = db
      .prepare(
        `SELECT m.id, m.role, u.email
         FROM memberships m
         JOIN users u ON u.id = m.user_id
         WHERE m.organization_id = ? AND m.user_id = ?`
      )
      .get(actor.organizationId, targetUserId) as
      | { id: string; role: WorkspaceRole; email: string }
      | undefined;

    if (!target) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Thành viên không tồn tại trong tổ chức này.',
        status: 404,
      });
    }
    if (target.role === 'owner' && actor.role !== 'owner') {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Admin không thể xóa Owner khỏi tổ chức.',
        status: 403,
      });
    }
    if (target.role === 'owner') {
      const ownerCountRow = db
        .prepare(
          "SELECT COUNT(*) AS c FROM memberships WHERE organization_id = ? AND role = 'owner'"
        )
        .get(actor.organizationId) as { c: number };
      if (ownerCountRow.c <= 1) {
        throw new AppError({
          code: 'PERMISSION_DENIED',
          message: 'Tổ chức phải luôn có ít nhất 1 Owner.',
          status: 409,
        });
      }
    }

    db.prepare('DELETE FROM memberships WHERE id = ? AND organization_id = ?').run(
      target.id,
      actor.organizationId
    );
    db.prepare(
      'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND organization_id = ? AND revoked_at IS NULL'
    ).run(now, targetUserId, actor.organizationId);

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'member.removed', 'membership', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      actor.userId,
      actor.email,
      actor.role,
      targetUserId,
      `Đã xóa thành viên ${target.email} (${target.role}) và thu hồi phiên đăng nhập.`,
      requestId,
      now
    );

    return { removedUserId: targetUserId };
  });
}

export function listOrganizationAuditLogs(
  actor: AuthenticatedActor,
  workspaceId?: string,
  limit = 50
) {
  requirePermission(actor, 'audit:read');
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
      ? (workspace.snapshot.customSkus as SkuItem[])
      : [];
    const rules = Array.isArray(workspace.snapshot.rules)
      ? workspace.snapshot.rules
      : [];
    const ledger = (workspace.snapshot.ledger as CashLedger | undefined) ?? {
      openingBalance: 0,
      entries: [],
    };
    const region = (
      typeof safePayload.region === 'string' &&
      ['US', 'EU', 'UK', 'CA', 'AU'].includes(safePayload.region)
        ? safePayload.region
        : workspace.defaultRegion
    ) as RegionCode;

    let computedOutput: Record<string, unknown> = {};
    if (input.type === 'analysis') {
      const pool = customSkus.length > 0 ? customSkus : BASE_SKUS;
      const scored = pool.map((sku) => {
        const m = getEffectiveSkuMetrics(sku, region, null);
        const s = getSkuScore(sku, region, 'all', 'Q4', 10);
        return { id: sku.id, name: sku.name, marginPct: Number(m.marginPct.toFixed(2)), profitUsd: Number(m.profit.toFixed(2)), score: s };
      });
      scored.sort((a, b) => b.score - a.score);
      const avgMarginPct =
        scored.length > 0
          ? Number(
              (
                scored.reduce((acc, item) => acc + item.marginPct, 0) /
                scored.length
              ).toFixed(2)
            )
          : 0;
      computedOutput = {
        evaluatedSkus: scored.length,
        usedFallbackCatalog: customSkus.length === 0,
        avgMarginPct,
        topSkus: scored.slice(0, 5),
      };
    } else if (input.type === 'forecast') {
      const fs = {
        ...DEFAULT_FORECAST,
        ...((workspace.snapshot.forecastSettings as Partial<ForecastSettings>) ?? {}),
        region,
      };
      const rows = buildTwelveMonthForecast(fs);
      const revenue12m = rows.reduce((a, r) => a + r.grossRevenue, 0);
      const ebitda12m = rows.reduce((a, r) => a + r.operatingProfit, 0);
      const closingCashM12 = rows.at(-1)?.closingCash ?? fs.initialCash;
      const minimumCash = Math.min(fs.initialCash, ...rows.map((r) => r.closingCash));
      computedOutput = {
        months: rows.length,
        revenue12m: Number(revenue12m.toFixed(2)),
        ebitda12m: Number(ebitda12m.toFixed(2)),
        closingCashM12: Number(closingCashM12.toFixed(2)),
        minimumCash: Number(minimumCash.toFixed(2)),
      };
    } else if (input.type === 'automation_eval') {
      computedOutput = {
        evaluatedRules: rules.length,
        activeRules: rules.filter(
          (r) => r && typeof r === 'object' && (r as { enabled?: boolean }).enabled !== false
        ).length,
      };
    } else if (input.type === 'export_audit') {
      const txCountRow = db
        .prepare(
          'SELECT COUNT(*) AS c, COALESCE(SUM(amount_usd_cents), 0) AS sumCents FROM transactions WHERE organization_id = ? AND workspace_id = ?'
        )
        .get(actor.organizationId, input.workspaceId) as { c: number; sumCents: number };
      const auditCountRow = db
        .prepare(
          'SELECT COUNT(*) AS c FROM audit_logs WHERE organization_id = ? AND (workspace_id = ? OR workspace_id IS NULL)'
        )
        .get(actor.organizationId, input.workspaceId) as { c: number };
      computedOutput = {
        transactionCount: txCountRow.c,
        auditLogCount: auditCountRow.c,
        lockedThroughMonth: workspace.lockedThroughMonth,
      };
    }

    const elapsedMs =
      Math.round((performance.now() - startedAt) * 100) / 100;

    resultPayload = {
      workspaceVersionPinned: workspace.version,
      datasetModePinned:
        typeof safePayload.datasetMode === 'string'
          ? safePayload.datasetMode
          : workspace.datasetMode,
      regionPinned: region,
      customSkuCount: customSkus.length,
      ruleCount: rules.length,
      ledgerEntryCount: ledger.entries.length,
      output: computedOutput,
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

/**
 * OPS-1: Processes queued deferred jobs for a workspace, transitioning
 * queued -> running -> completed | failed with real domain computation.
 */
export function processQueuedBusinessJobs(
  actor: AuthenticatedActor,
  workspaceId: string,
  requestId: string
): { processed: BusinessJobRecord[] } {
  requirePermission(actor, 'automation:run');
  const workspace = getBusinessWorkspace(actor, workspaceId);
  const db = getBusinessDb();
  const queuedRows = db
    .prepare(
      `SELECT id, workspace_id, type, status, input_json, result_json, error_code, error_message, created_by, created_at, updated_at
       FROM jobs
       WHERE organization_id = ? AND workspace_id = ? AND status = 'queued'
       ORDER BY created_at ASC
       LIMIT 20`
    )
    .all(actor.organizationId, workspaceId) as Parameters<typeof mapJobRow>[0][];

  const processed: BusinessJobRecord[] = [];
  for (const row of queuedRows) {
    const startedAt = performance.now();
    const runningNow = new Date().toISOString();
    db.prepare(
      "UPDATE jobs SET status = 'running', updated_at = ? WHERE id = ? AND organization_id = ? AND status = 'queued'"
    ).run(runningNow, row.id, actor.organizationId);

    try {
      const safePayload = JSON.parse(row.input_json) as Record<string, unknown>;
      const customSkus = Array.isArray(workspace.snapshot.customSkus)
        ? (workspace.snapshot.customSkus as SkuItem[])
        : [];
      const rules = Array.isArray(workspace.snapshot.rules)
        ? workspace.snapshot.rules
        : [];
      const region = (
        typeof safePayload.region === 'string' &&
        ['US', 'EU', 'UK', 'CA', 'AU'].includes(safePayload.region)
          ? safePayload.region
          : workspace.defaultRegion
      ) as RegionCode;

      let computedOutput: Record<string, unknown> = {};
      if (row.type === 'analysis') {
        const pool = customSkus.length > 0 ? customSkus : BASE_SKUS;
        const scored = pool.map((sku) => {
          const m = getEffectiveSkuMetrics(sku, region, null);
          const s = getSkuScore(sku, region, 'all', 'Q4', 10);
          return {
            id: sku.id,
            name: sku.name,
            marginPct: Number(m.marginPct.toFixed(2)),
            profitUsd: Number(m.profit.toFixed(2)),
            score: s,
          };
        });
        scored.sort((a, b) => b.score - a.score);
        const avgMarginPct =
          scored.length > 0
            ? Number(
                (
                  scored.reduce((acc, item) => acc + item.marginPct, 0) /
                  scored.length
                ).toFixed(2)
              )
            : 0;
        computedOutput = {
          evaluatedSkus: scored.length,
          usedFallbackCatalog: customSkus.length === 0,
          avgMarginPct,
          topSkus: scored.slice(0, 5),
        };
      } else if (row.type === 'forecast') {
        const fs = {
          ...DEFAULT_FORECAST,
          ...((workspace.snapshot.forecastSettings as Partial<ForecastSettings>) ??
            {}),
          region,
        };
        const rows = buildTwelveMonthForecast(fs);
        computedOutput = {
          months: rows.length,
          revenue12m: Number(
            rows.reduce((a, r) => a + r.grossRevenue, 0).toFixed(2)
          ),
          ebitda12m: Number(
            rows.reduce((a, r) => a + r.operatingProfit, 0).toFixed(2)
          ),
          closingCashM12: Number(
            (rows.at(-1)?.closingCash ?? fs.initialCash).toFixed(2)
          ),
          minimumCash: Number(
            Math.min(fs.initialCash, ...rows.map((r) => r.closingCash)).toFixed(
              2
            )
          ),
        };
      } else if (row.type === 'automation_eval') {
        computedOutput = {
          evaluatedRules: rules.length,
          activeRules: rules.filter(
            (r) =>
              r &&
              typeof r === 'object' &&
              (r as { enabled?: boolean }).enabled !== false
          ).length,
        };
      } else if (row.type === 'export_audit') {
        const txCountRow = db
          .prepare(
            'SELECT COUNT(*) AS c FROM transactions WHERE organization_id = ? AND workspace_id = ?'
          )
          .get(actor.organizationId, workspaceId) as { c: number };
        const auditCountRow = db
          .prepare(
            'SELECT COUNT(*) AS c FROM audit_logs WHERE organization_id = ? AND (workspace_id = ? OR workspace_id IS NULL)'
          )
          .get(actor.organizationId, workspaceId) as { c: number };
        computedOutput = {
          transactionCount: txCountRow.c,
          auditLogCount: auditCountRow.c,
          lockedThroughMonth: workspace.lockedThroughMonth,
        };
      }

      const completedAt = new Date().toISOString();
      const resultPayload = {
        workspaceVersionPinned: workspace.version,
        regionPinned: region,
        output: computedOutput,
        durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
        completedAt,
      };
      withImmediateTransaction(db, () => {
        db.prepare(
          "UPDATE jobs SET status = 'completed', result_json = ?, error_code = NULL, error_message = NULL, updated_at = ? WHERE id = ? AND organization_id = ?"
        ).run(JSON.stringify(resultPayload), completedAt, row.id, actor.organizationId);
        db.prepare(
          `INSERT INTO audit_logs
           (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'job.processed', 'job', ?, ?, ?, ?)`
        ).run(
          `aud_${randomUUID()}`,
          actor.organizationId,
          workspaceId,
          actor.userId,
          actor.email,
          actor.role,
          row.id,
          `Thực thi tác vụ nền ${row.type} hoàn tất.`,
          requestId,
          completedAt
        );
      });
    } catch (err) {
      const failedAt = new Date().toISOString();
      const message =
        err instanceof Error ? err.message : 'Lỗi thực thi tác vụ nền.';
      db.prepare(
        "UPDATE jobs SET status = 'failed', error_code = 'JOB_EXECUTION_FAILED', error_message = ?, updated_at = ? WHERE id = ? AND organization_id = ?"
      ).run(message.slice(0, 500), failedAt, row.id, actor.organizationId);
    }

    const updatedRow = db
      .prepare(
        `SELECT id, workspace_id, type, status, input_json, result_json, error_code, error_message, created_by, created_at, updated_at
         FROM jobs
         WHERE id = ? AND organization_id = ?`
      )
      .get(row.id, actor.organizationId) as Parameters<typeof mapJobRow>[0];
    processed.push(mapJobRow(updatedRow));
  }

  return { processed };
}

/**
 * OPS-1 / SEC-5: Expiring invitation links backed by `org_invites` table.
 */
export interface OrganizationInviteItem {
  id: string;
  email: string;
  role: WorkspaceRole;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export function listOrganizationInvites(
  actor: AuthenticatedActor
): OrganizationInviteItem[] {
  requirePermission(actor, 'members:read');
  const db = getBusinessDb();
  const rows = db
    .prepare(
      `SELECT id, email, role, expires_at, accepted_at, created_at
       FROM org_invites
       WHERE organization_id = ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(actor.organizationId) as {
    id: string;
    email: string;
    role: WorkspaceRole;
    expires_at: string;
    accepted_at: string | null;
    created_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    expiresAt: r.expires_at,
    acceptedAt: r.accepted_at,
    createdAt: r.created_at,
  }));
}

export function createOrganizationInvite(
  actor: AuthenticatedActor,
  input: {
    email: string;
    role: WorkspaceRole;
    expiresInHours?: number;
  },
  requestId: string
): { invite: OrganizationInviteItem; inviteToken: string } {
  requirePermission(actor, 'members:manage');
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Email được mời không hợp lệ.',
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
      message: 'Chỉ Owner mới có thể mời thành viên với vai trò Owner.',
      status: 403,
    });
  }

  const hours = Math.min(168, Math.max(1, Number(input.expiresInHours) || 72));
  const inviteId = `inv_${randomUUID()}`;
  const inviteToken = randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(inviteToken);
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + hours * 3600 * 1000).toISOString();

  const db = getBusinessDb();
  withImmediateTransaction(db, () => {
    db.prepare(
      `INSERT INTO org_invites
       (id, organization_id, email, role, token_hash, invited_by, expires_at, accepted_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`
    ).run(
      inviteId,
      actor.organizationId,
      email,
      input.role,
      tokenHash,
      actor.userId,
      expiresAt,
      nowIso
    );

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'invite.created', 'org_invite', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      actor.userId,
      actor.email,
      actor.role,
      inviteId,
      `Tạo lời mời tham gia tổ chức cho ${email} (${input.role}, hiệu lực ${hours}h).`,
      requestId,
      nowIso
    );
  });

  return {
    invite: {
      id: inviteId,
      email,
      role: input.role,
      expiresAt,
      acceptedAt: null,
      createdAt: nowIso,
    },
    inviteToken,
  };
}

export function revokeOrganizationInvite(
  actor: AuthenticatedActor,
  inviteId: string,
  requestId: string
): { revokedId: string } {
  requirePermission(actor, 'members:manage');
  const db = getBusinessDb();
  const nowIso = new Date().toISOString();
  return withImmediateTransaction(db, () => {
    const row = db
      .prepare(
        'SELECT id, email FROM org_invites WHERE id = ? AND organization_id = ?'
      )
      .get(inviteId, actor.organizationId) as
      | { id: string; email: string }
      | undefined;
    if (!row) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Lời mời không tồn tại hoặc không thuộc tổ chức của bạn.',
        status: 404,
      });
    }
    db.prepare(
      'DELETE FROM org_invites WHERE id = ? AND organization_id = ?'
    ).run(inviteId, actor.organizationId);
    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'invite.revoked', 'org_invite', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      actor.userId,
      actor.email,
      actor.role,
      inviteId,
      `Thu hồi lời mời gửi tới ${row.email}.`,
      requestId,
      nowIso
    );
    return { revokedId: inviteId };
  });
}

export async function acceptOrganizationInviteAsync(input: {
  token: string;
  displayName?: string;
  password?: string;
  requestId: string;
}): Promise<{ actor: AuthenticatedActor; rawToken: string }> {
  const token = (input.token ?? '').trim();
  if (!token || token.length < 16) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Mã lời mời không hợp lệ.',
    });
  }

  const db = getBusinessDb();
  const tokenHash = hashSessionToken(token);
  const nowIso = new Date().toISOString();

  const invite = db
    .prepare(
      `SELECT i.id, i.organization_id, i.email, i.role, i.expires_at, i.accepted_at, o.name AS organization_name
       FROM org_invites i
       JOIN organizations o ON o.id = i.organization_id
       WHERE i.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        id: string;
        organization_id: string;
        email: string;
        role: WorkspaceRole;
        expires_at: string;
        accepted_at: string | null;
        organization_name: string;
      }
    | undefined;

  if (!invite || invite.accepted_at !== null || invite.expires_at <= nowIso) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Lời mời không tồn tại, đã được chấp nhận hoặc đã hết hạn.',
      status: 400,
    });
  }

  const existingUser = db
    .prepare('SELECT id, email, display_name FROM users WHERE email = ?')
    .get(invite.email) as
    | { id: string; email: string; display_name: string }
    | undefined;

  let newPasswordHash: string | null = null;
  const displayName = (input.displayName ?? '').trim();
  if (!existingUser) {
    if (displayName.length < 2 || displayName.length > 120) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Tên hiển thị cần từ 2 đến 120 ký tự.',
      });
    }
    if (
      typeof input.password !== 'string' ||
      input.password.length < 10 ||
      input.password.length > 256
    ) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Mật khẩu tài khoản cần từ 10 đến 256 ký tự.',
      });
    }
    newPasswordHash = await hashPasswordAsync(input.password);
  }

  const rawSessionToken = randomBytes(32).toString('base64url');
  const sessionTokenHash = hashSessionToken(rawSessionToken);
  const sessionId = `ses_${randomUUID()}`;
  const expiresAt = new Date(
    Date.now() + BIZ_SESSION_TTL_SECONDS * 1000
  ).toISOString();

  return withImmediateTransaction(db, () => {
    let user = existingUser;
    if (!user) {
      const userId = `usr_${randomUUID()}`;
      db.prepare(
        'INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(userId, invite.email, displayName, newPasswordHash!, nowIso);
      user = { id: userId, email: invite.email, display_name: displayName };
    }

    const existingMem = db
      .prepare(
        'SELECT id FROM memberships WHERE organization_id = ? AND user_id = ?'
      )
      .get(invite.organization_id, user.id) as { id: string } | undefined;

    if (existingMem) {
      db.prepare('UPDATE memberships SET role = ? WHERE id = ?').run(
        invite.role,
        existingMem.id
      );
    } else {
      db.prepare(
        'INSERT INTO memberships (id, organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(
        `mem_${randomUUID()}`,
        invite.organization_id,
        user.id,
        invite.role,
        nowIso
      );
    }

    db.prepare('UPDATE org_invites SET accepted_at = ? WHERE id = ?').run(
      nowIso,
      invite.id
    );

    db.prepare(
      'INSERT INTO sessions (id, token_hash, user_id, organization_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      sessionId,
      sessionTokenHash,
      user.id,
      invite.organization_id,
      expiresAt,
      nowIso
    );

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'invite.accepted', 'org_invite', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      invite.organization_id,
      user.id,
      user.email,
      invite.role,
      invite.id,
      `Thành viên ${user.email} đã chấp nhận lời mời tham gia với vai trò ${invite.role}.`,
      input.requestId,
      nowIso
    );

    return {
      actor: {
        sessionId,
        userId: user.id,
        email: user.email,
        displayName: user.display_name,
        organizationId: invite.organization_id,
        organizationName: invite.organization_name,
        role: invite.role,
      },
      rawToken: rawSessionToken,
    };
  });
}

/**
 * ARC-1: Reconciles snapshot.ledger against the authoritative SQLite `transactions` table
 * down to exact minor units (cents), with optional atomic backfill of legacy snapshot entries.
 */
export function reconcileWorkspaceLedger(
  actor: AuthenticatedActor,
  workspaceId: string,
  options: { backfillToTransactions?: boolean } = {},
  requestId = `req_${randomUUID()}`
): {
  inSync: boolean;
  tableCount: number;
  snapshotCount: number;
  tableNetCents: number;
  snapshotNetCents: number;
  varianceCents: number;
  snapshotOnlyIds: string[];
  tableOnlyIds: string[];
  backfilledCount: number;
} {
  requirePermission(
    actor,
    options.backfillToTransactions ? 'finance:write' : 'finance:read'
  );
  const db = getBusinessDb();

  return withImmediateTransaction(db, () => {
    const ws = db
      .prepare(
        'SELECT id, snapshot_json FROM workspaces WHERE id = ? AND organization_id = ?'
      )
      .get(workspaceId, actor.organizationId) as
      | { id: string; snapshot_json: string }
      | undefined;

    if (!ws) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Workspace không tồn tại hoặc không thuộc tổ chức của bạn.',
        status: 404,
      });
    }

    const snapshot = JSON.parse(ws.snapshot_json) as Record<string, unknown>;
    const ledger = (snapshot.ledger as CashLedger | undefined) ?? {
      openingBalance: 0,
      entries: [],
    };

    let txRows = db
      .prepare(
        `SELECT id, type, amount_usd_cents, date, project, description, reconciled
         FROM transactions
         WHERE organization_id = ? AND workspace_id = ? AND type != 'transfer'`
      )
      .all(actor.organizationId, workspaceId) as {
      id: string;
      type: string;
      amount_usd_cents: number;
      date: string;
      project: string;
      description: string;
      reconciled: number;
    }[];

    const tableIdSet = new Set(txRows.map((r) => r.id));
    let backfilledCount = 0;
    const nowIso = new Date().toISOString();

    if (options.backfillToTransactions) {
      const insertTx = db.prepare(
        `INSERT OR IGNORE INTO transactions
         (id, organization_id, workspace_id, account_id, target_account_id, date, project, category, description, type,
          amount_usd_cents, original_amount_minor, original_currency, fx_rate_per_usd, reconciled, external_source, external_id, reversal_of_id, created_by, created_at)
         VALUES (?, ?, ?, 'operating_usd', NULL, ?, ?, 'general', ?, ?, ?, ?, 'USD', 1, ?, 'snapshot_backfill', ?, NULL, ?, ?)`
      );
      for (const entry of ledger.entries) {
        if (tableIdSet.has(entry.id)) continue;
        const cents = Math.round(entry.amount * 100);
        if (cents <= 0) continue;
        const res = insertTx.run(
          entry.id,
          actor.organizationId,
          workspaceId,
          entry.date,
          entry.project || 'Chung',
          entry.description || 'Bút toán đồng bộ từ snapshot',
          entry.type === 'income' ? 'income' : 'expense',
          cents,
          cents,
          entry.reconciled ? 1 : 0,
          entry.id,
          actor.userId,
          nowIso
        );
        if (Number(res.changes) > 0) backfilledCount += 1;
      }

      if (backfilledCount > 0) {
        db.prepare(
          `INSERT INTO audit_logs
           (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'ledger.reconciled_backfill', 'workspace', ?, ?, ?, ?)`
        ).run(
          `aud_${randomUUID()}`,
          actor.organizationId,
          workspaceId,
          actor.userId,
          actor.email,
          actor.role,
          workspaceId,
          `Đối soát & chuyển đổi ${backfilledCount} bút toán từ snapshot sang bảng transactions chuẩn.`,
          requestId,
          nowIso
        );
        txRows = db
          .prepare(
            `SELECT id, type, amount_usd_cents, date, project, description, reconciled
             FROM transactions
             WHERE organization_id = ? AND workspace_id = ? AND type != 'transfer'`
          )
          .all(actor.organizationId, workspaceId) as typeof txRows;
      }
    }

    const finalTableIds = new Set(txRows.map((r) => r.id));
    const snapshotIds = new Set(ledger.entries.map((e) => e.id));
    const snapshotOnlyIds = ledger.entries
      .filter((e) => !finalTableIds.has(e.id))
      .map((e) => e.id);
    const tableOnlyIds = txRows
      .filter((r) => !snapshotIds.has(r.id))
      .map((r) => r.id);

    const tableNetCents = txRows.reduce((sum, r) => {
      const sign = r.type === 'income' || r.type === 'adjustment' ? 1 : -1;
      return sum + sign * r.amount_usd_cents;
    }, 0);
    const snapshotNetCents = ledger.entries.reduce((sum, e) => {
      const sign = e.type === 'income' ? 1 : -1;
      return sum + sign * Math.round(e.amount * 100);
    }, 0);
    const varianceCents = tableNetCents - snapshotNetCents;

    return {
      inSync:
        varianceCents === 0 &&
        snapshotOnlyIds.length === 0 &&
        tableOnlyIds.length === 0,
      tableCount: txRows.length,
      snapshotCount: ledger.entries.length,
      tableNetCents,
      snapshotNetCents,
      varianceCents,
      snapshotOnlyIds,
      tableOnlyIds,
      backfilledCount,
    };
  });
}
