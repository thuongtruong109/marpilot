'use client';

import { useCallback, useEffect, useState } from 'react';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { CustomSelect } from '@/components/ui/CustomControls';
import { AccountSecurityCard } from '@/features/workspace/AccountSecurityCard';
import { ConnectorsPanel } from '@/features/workspace/ConnectorsPanel';
import {
  downloadFile,
  exportWorkspaceBackup,
  restoreWorkspace,
} from '@/lib/workspace-storage';
import {
  attachOnlineOutboxListener,
  enqueueOutboxMutation,
  flushOutboxForWorkspace,
  listOutboxMutations,
  removeOutboxMutation,
  retryOutboxMutation,
  type OutboxMutation,
} from '@/infrastructure/persistence/outbox';

const ANALYST_ALLOWED_FIELDS = new Set([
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
  'adsSummary',
  'rules',
]);

const FINANCE_ALLOWED_FIELDS = new Set(['ledger']);

function filterSnapshotForRole(
  snapshot: Record<string, unknown>,
  role: ActorInfo['role']
): { patch: Record<string, unknown>; skippedKeys: string[] } {
  if (role === 'owner' || role === 'admin') {
    return { patch: { ...snapshot }, skippedKeys: [] };
  }
  const allowed =
    role === 'analyst'
      ? ANALYST_ALLOWED_FIELDS
      : role === 'finance'
        ? FINANCE_ALLOWED_FIELDS
        : new Set<string>();
  const patch: Record<string, unknown> = {};
  const skippedKeys: string[] = [];
  for (const [k, v] of Object.entries(snapshot)) {
    if (allowed.has(k)) patch[k] = v;
    else skippedKeys.push(k);
  }
  return { patch, skippedKeys };
}

interface ActorInfo {
  userId: string;
  email: string;
  displayName: string;
  organizationId: string;
  organizationName: string;
  role: 'owner' | 'admin' | 'analyst' | 'finance' | 'viewer';
}

interface WorkspaceSummaryItem {
  id: string;
  name: string;
  defaultRegion: string;
  datasetMode: string;
  lockedThroughMonth: string | null;
  version: number;
  updatedAt: string;
}

interface MemberItem {
  userId: string;
  email: string;
  displayName: string;
  role: string;
}

interface AuditLogItem {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  summary: string;
  createdAt: string;
}

interface InviteItem {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  acceptedAt: string | null;
}

interface ReconciliationInfo {
  inSync: boolean;
  tableCount: number;
  snapshotCount: number;
  varianceCents: number;
  snapshotOnlyIds: string[];
  tableOnlyIds: string[];
}

export function BusinessWorkspacePanel({
  onToast,
}: {
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [actor, setActor] = useState<ActorInfo | null>(null);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [loadingSession, setLoadingSession] = useState(true);
  const [authMode, setAuthMode] = useState<
    'login' | 'register' | 'accept_invite' | 'reset_password'
  >('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaPrompted, setMfaPrompted] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [inviteOrResetToken, setInviteOrResetToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const [workspaces, setWorkspaces] = useState<WorkspaceSummaryItem[]>([]);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [invites, setInvites] = useState<InviteItem[]>([]);
  const [lastIssuedInviteToken, setLastIssuedInviteToken] = useState('');
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [outboxItems, setOutboxItems] = useState<OutboxMutation[]>([]);
  const [reconciliation, setReconciliation] =
    useState<ReconciliationInfo | null>(null);

  const [memberEmail, setMemberEmail] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [memberRole, setMemberRole] = useState<ActorInfo['role']>('analyst');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<ActorInfo['role']>('analyst');

  const [lockMonthInput, setLockMonthInput] = useState('');
  const [lockReasonInput, setLockReasonInput] = useState('');
  const [pendingPullPreview, setPendingPullPreview] = useState<{
    serverVersion: number;
    serverSnapshot: Record<string, unknown>;
    clearConflictId?: string;
    localSkus: number;
    serverSkus: number;
    localLedger: number;
    serverLedger: number;
  } | null>(null);

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' = 'success') => {
      setStatusMsg(msg);
      onToast?.(msg, type);
    },
    [onToast]
  );

  const refreshWorkspaceMeta = useCallback(
    async (wsIdHint?: string, roleHint?: ActorInfo['role']) => {
      try {
        const effectiveRole = roleHint ?? actor?.role;
        const canReadMembers =
          effectiveRole === 'owner' || effectiveRole === 'admin';
        const canReadAudit =
          effectiveRole === 'owner' ||
          effectiveRole === 'admin' ||
          effectiveRole === 'finance';

        const canReadFinance =
          effectiveRole === 'owner' ||
          effectiveRole === 'admin' ||
          effectiveRole === 'finance';

        const [wsRes, memRes, invRes, audRes] = await Promise.all([
          fetch('/api/v1/workspaces', { cache: 'no-store' }),
          canReadMembers
            ? fetch('/api/v1/members', { cache: 'no-store' })
            : Promise.resolve(null),
          canReadMembers
            ? fetch('/api/v1/invites', { cache: 'no-store' })
            : Promise.resolve(null),
          canReadAudit
            ? fetch('/api/v1/audit-logs?limit=8', { cache: 'no-store' })
            : Promise.resolve(null),
        ]);
        let resolvedWsId = wsIdHint || '';
        if (wsRes.ok) {
          const wsJson = await wsRes.json();
          const list = (wsJson?.data?.workspaces ?? []) as WorkspaceSummaryItem[];
          setWorkspaces(list);
          const activeId = wsIdHint || list[0]?.id || '';
          resolvedWsId = activeId;
          setSelectedWsId((prev) =>
            list.some((w) => w.id === prev) ? prev : activeId
          );
          if (activeId) {
            const queued = await listOutboxMutations(activeId).catch(() => []);
            setOutboxItems(queued);
          }
        }
        if (memRes?.ok) {
          const memJson = await memRes.json();
          setMembers((memJson?.data?.members ?? []) as MemberItem[]);
        } else if (!canReadMembers) {
          setMembers([]);
        }
        if (invRes?.ok) {
          const invJson = await invRes.json();
          setInvites((invJson?.data?.invites ?? []) as InviteItem[]);
        } else if (!canReadMembers) {
          setInvites([]);
        }
        if (audRes?.ok) {
          const audJson = await audRes.json();
          setAuditLogs((audJson?.data?.logs ?? []) as AuditLogItem[]);
        } else if (!canReadAudit) {
          setAuditLogs([]);
        }
        if (canReadFinance && resolvedWsId) {
          const recRes = await fetch(
            `/api/v1/transactions?workspaceId=${encodeURIComponent(resolvedWsId)}&reconcile=true&limit=1`,
            { cache: 'no-store' }
          );
          if (recRes.ok) {
            const recJson = await recRes.json();
            setReconciliation(
              (recJson?.data?.reconciliation ?? null) as ReconciliationInfo | null
            );
          }
        } else {
          setReconciliation(null);
        }
      } catch {
        // Offline mode degrades gracefully to local IndexedDB
      }
    },
    [actor?.role]
  );

  useEffect(() => {
    let active = true;
    fetch('/api/v1/auth', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const currentActor = (json?.data?.actor ?? null) as ActorInfo | null;
        setActor(currentActor);
        setTotpEnabled(Boolean(json?.data?.totpEnabled));
        if (currentActor) {
          void refreshWorkspaceMeta(undefined, currentActor.role);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSession(false);
      });
    return () => {
      active = false;
    };
  }, [refreshWorkspaceMeta]);

  const activeWorkspace =
    workspaces.find((w) => w.id === selectedWsId) ?? workspaces[0] ?? null;

  // SYN-2: Auto-flush outbox when connectivity returns
  useEffect(() => {
    if (!actor || !activeWorkspace) return;
    return attachOnlineOutboxListener(activeWorkspace.id, async (res) => {
      const remaining = await listOutboxMutations(activeWorkspace.id).catch(() => []);
      setOutboxItems(remaining);
      if (res.syncedCount > 0) {
        await refreshWorkspaceMeta(activeWorkspace.id);
        notify(
          `Mạng đã khôi phục: đã tự đồng bộ ${res.syncedCount} thay đổi từ hàng đợi Outbox.`
        );
      } else if (res.conflict) {
        notify(
          res.conflict.lastError ||
            'Phát hiện xung đột phiên bản khi tự đồng bộ lại.',
          'error'
        );
      }
    });
  }, [actor, activeWorkspace, refreshWorkspaceMeta, notify]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatusMsg('');
    try {
      if (authMode === 'accept_invite') {
        const res = await fetch('/api/v1/invites/accept', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: inviteOrResetToken.trim(),
            displayName: displayName.trim() || undefined,
            password: password || undefined,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message || `HTTP ${res.status}`);
        }
        const nextActor = json.data.actor as ActorInfo;
        setActor(nextActor);
        setPassword('');
        setInviteOrResetToken('');
        await refreshWorkspaceMeta(json.data.defaultWorkspaceId, nextActor.role);
        notify(
          `Đã tham gia tổ chức "${nextActor.organizationName}" với vai trò ${nextActor.role}.`
        );
        return;
      }

      if (authMode === 'reset_password') {
        if (!inviteOrResetToken.trim()) {
          const res = await fetch('/api/v1/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'request_password_reset',
              email,
            }),
          });
          const json = await res.json();
          if (!res.ok || !json?.success) {
            throw new Error(json?.error?.message || `HTTP ${res.status}`);
          }
          if (json.data?.devResetToken) {
            setInviteOrResetToken(String(json.data.devResetToken));
          }
          notify(
            json.data?.message ||
              'Đã tạo yêu cầu đặt lại mật khẩu (hiệu lực 30 phút).'
          );
          return;
        }
        const res = await fetch('/api/v1/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'confirm_password_reset',
            token: inviteOrResetToken.trim(),
            newPassword: password,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message || `HTTP ${res.status}`);
        }
        setPassword('');
        setInviteOrResetToken('');
        setAuthMode('login');
        notify(
          'Đã đặt lại mật khẩu và thu hồi toàn bộ phiên cũ. Hãy đăng nhập bằng mật khẩu mới.'
        );
        return;
      }

      const res = await fetch('/api/v1/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          authMode === 'register'
            ? {
                mode: 'register',
                email,
                password,
                displayName,
                organizationName: orgName,
              }
            : {
                mode: 'login',
                email,
                password,
                totpCode: totpCode.trim() || undefined,
              }
        ),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        if (json?.error?.details?.mfaRequired) {
          setMfaPrompted(true);
        }
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      const nextActor = json.data.actor as ActorInfo;
      setActor(nextActor);
      setPassword('');
      setTotpCode('');
      setMfaPrompted(false);
      const authStatusRes = await fetch('/api/v1/auth', { cache: 'no-store' });
      if (authStatusRes.ok) {
        const st = await authStatusRes.json();
        setTotpEnabled(Boolean(st?.data?.totpEnabled));
      }
      await refreshWorkspaceMeta(json.data.defaultWorkspaceId, nextActor.role);
      notify(
        authMode === 'register'
          ? `Đã tạo tổ chức "${nextActor.organizationName}" và đăng nhập với quyền Owner.`
          : `Đã đăng nhập Business Workspace (${nextActor.organizationName} · ${nextActor.role}).`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Xác thực không thành công.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: inviteEmail,
          role: inviteRole,
          expiresInHours: 72,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setLastIssuedInviteToken(String(json.data.inviteToken ?? ''));
      setInviteEmail('');
      await refreshWorkspaceMeta(activeWorkspace?.id);
      notify(
        `Đã tạo mã lời mời (hiệu lực 72h) cho ${json.data.invite.email} (${json.data.invite.role}).`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không tạo được lời mời.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/invites?id=${encodeURIComponent(inviteId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      await refreshWorkspaceMeta(activeWorkspace?.id);
      notify('Đã thu hồi lời mời.');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không thu hồi được lời mời.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockRateLimit(targetEmail: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unlock_rate_limit',
          email: targetEmail,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      await refreshWorkspaceMeta(activeWorkspace?.id);
      notify(`Đã mở khóa giới hạn đăng nhập cho ${targetEmail}.`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không mở khóa được đăng nhập.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleBackfillReconciliation() {
    if (!activeWorkspace || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reconcile_backfill',
          workspaceId: activeWorkspace.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setReconciliation(json.data.reconciliation as ReconciliationInfo);
      await refreshWorkspaceMeta(activeWorkspace.id);
      notify(
        `Đã đối soát & đồng bộ ${json.data.reconciliation?.backfilledCount ?? 0} bút toán sang bảng transactions chuẩn.`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Đối soát sổ cái thất bại.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleProcessQueuedJobs() {
    if (!activeWorkspace || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/jobs/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: activeWorkspace.id }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      const count = Array.isArray(json.data?.processed)
        ? json.data.processed.length
        : 0;
      await refreshWorkspaceMeta(activeWorkspace.id);
      notify(
        count > 0
          ? `Đã thực thi ${count} tác vụ nền đang chờ.`
          : 'Không có tác vụ nền nào đang ở trạng thái chờ (queued).'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không chạy được tác vụ nền.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch('/api/v1/auth', { method: 'DELETE' });
      setActor(null);
      setWorkspaces([]);
      setMembers([]);
      setAuditLogs([]);
      notify('Đã đăng xuất Business Workspace; trình duyệt vẫn giữ dữ liệu Local.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePushLocalToServer(overrideServerVersion?: number) {
    if (!activeWorkspace || !actor || busy) return;
    setBusy(true);
    try {
      const localBackup = await exportWorkspaceBackup();
      const fullSnapshot = localBackup.snapshot as Record<string, unknown>;
      // SYN-1: Only send sections permitted for the current user's role
      const { patch, skippedKeys } = filterSnapshotForRole(
        fullSnapshot,
        actor.role
      );
      if (Object.keys(patch).length === 0) {
        notify(
          `Vai trò "${actor.role}" không có phần dữ liệu nào được phép ghi lên máy chủ.`,
          'error'
        );
        return;
      }

      const expectedVersion = overrideServerVersion ?? activeWorkspace.version;
      const localLedger = patch.ledger as
        | { lockedThroughMonth?: string }
        | undefined;
      const canApproveLock =
        actor.role === 'owner' ||
        actor.role === 'admin' ||
        actor.role === 'finance';
      const lockedThroughMonth =
        canApproveLock &&
        localLedger?.lockedThroughMonth &&
        localLedger.lockedThroughMonth !== activeWorkspace.lockedThroughMonth
          ? localLedger.lockedThroughMonth
          : undefined;

      await enqueueOutboxMutation({
        workspaceId: activeWorkspace.id,
        expectedVersion,
        snapshotPatch: patch,
        lockedThroughMonth,
        mutationSummary: `Đồng bộ (${Object.keys(patch).join(', ')}) từ thiết bị lên "${activeWorkspace.name}"`,
      });
      const result = await flushOutboxForWorkspace(activeWorkspace.id);
      const remaining = await listOutboxMutations(activeWorkspace.id);
      setOutboxItems(remaining);
      if (result.offline) {
        notify(
          'Thiết bị đang ngoại tuyến: thay đổi đã được lưu vào hàng đợi Outbox để tự gửi lại khi có mạng.',
          'error'
        );
        return;
      }
      if (result.conflict) {
        notify(
          result.conflict.lastError ||
            'Phát hiện xung đột phiên bản (VERSION_CONFLICT). Không tự động ghi đè!',
          'error'
        );
        return;
      }
      if (result.failed) {
        notify(
          result.failed.lastError || 'Đồng bộ bị máy chủ từ chối.',
          'error'
        );
        return;
      }
      await refreshWorkspaceMeta(activeWorkspace.id);
      notify(
        `Đã đồng bộ ${Object.keys(patch).length} phân hệ lên "${activeWorkspace.name}" (v${result.latestVersion ?? expectedVersion + 1})${skippedKeys.length > 0 ? ` · bỏ qua ${skippedKeys.length} phần ngoài quyền ${actor.role}` : ''}.`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Đồng bộ lên máy chủ thất bại.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  // SYN-3: Preview diff before overwriting local IndexedDB
  async function handlePreparePullServerToLocal(clearConflictId?: string) {
    if (!activeWorkspace || busy) return;
    setBusy(true);
    try {
      const [res, localBackup] = await Promise.all([
        fetch(`/api/v1/workspaces/${activeWorkspace.id}`, {
          cache: 'no-store',
        }),
        exportWorkspaceBackup(),
      ]);
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      const serverSnapshot = json.data.workspace.snapshot as Record<
        string,
        unknown
      >;
      const localSnap = localBackup.snapshot as Record<string, unknown>;
      const countArr = (v: unknown) => (Array.isArray(v) ? v.length : 0);
      const countEntries = (v: unknown) =>
        v && typeof v === 'object' && Array.isArray((v as { entries?: unknown[] }).entries)
          ? (v as { entries: unknown[] }).entries.length
          : 0;
      setPendingPullPreview({
        serverVersion: Number(json.data.workspace.version),
        serverSnapshot,
        clearConflictId,
        localSkus: countArr(localSnap.customSkus),
        serverSkus: countArr(serverSnapshot.customSkus),
        localLedger: countEntries(localSnap.ledger),
        serverLedger: countEntries(serverSnapshot.ledger),
      });
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không tải được dữ liệu máy chủ.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmPullServerToLocal(downloadBackupFirst: boolean) {
    if (!activeWorkspace || !pendingPullPreview || busy) return;
    setBusy(true);
    try {
      if (downloadBackupFirst) {
        const backup = await exportWorkspaceBackup();
        downloadFile(
          `marpilot-local-backup-before-pull-${new Date().toISOString().slice(0, 10)}.json`,
          JSON.stringify(backup, null, 2)
        );
      }
      await restoreWorkspace(pendingPullPreview.serverSnapshot);
      if (pendingPullPreview.clearConflictId) {
        await removeOutboxMutation(pendingPullPreview.clearConflictId);
      }
      const remaining = await listOutboxMutations(activeWorkspace.id);
      setOutboxItems(remaining);
      const ver = pendingPullPreview.serverVersion;
      setPendingPullPreview(null);
      await refreshWorkspaceMeta(activeWorkspace.id);
      notify(
        `Đã tải phiên bản v${ver} từ máy chủ về thiết bị (đã tạo điểm phục hồi cục bộ).`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không khôi phục được dữ liệu máy chủ.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSetServerPeriodLock(e: React.FormEvent) {
    e.preventDefault();
    if (!activeWorkspace || busy) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/period-lock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lockedThroughMonth: lockMonthInput.trim() || null,
            reason: lockReasonInput.trim(),
          }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setLockReasonInput('');
      await refreshWorkspaceMeta(activeWorkspace.id);
      notify(
        `Đã cập nhật khóa sổ máy chủ → ${json.data.workspace.lockedThroughMonth || 'Đã mở khóa'}.`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không cập nhật được khóa sổ.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveMember(userId: string, memberEmailStr: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/members?userId=${encodeURIComponent(userId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      await refreshWorkspaceMeta(activeWorkspace?.id);
      notify(`Đã xóa thành viên ${memberEmailStr} và thu hồi phiên đăng nhập.`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không xóa được thành viên.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeAllSessions() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch('/api/v1/auth', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke_all_sessions' }),
      });
      setActor(null);
      setWorkspaces([]);
      setMembers([]);
      setAuditLogs([]);
      notify('Đã thu hồi toàn bộ phiên đăng nhập trên mọi thiết bị.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: memberEmail,
          displayName: memberName,
          password: memberPassword,
          role: memberRole,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setMemberEmail('');
      setMemberName('');
      setMemberPassword('');
      await refreshWorkspaceMeta(activeWorkspace?.id);
      notify(`Đã phân quyền "${memberRole}" cho ${json.data.member.email}.`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không thêm được thành viên.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  const conflictItem = outboxItems.find((i) => i.status === 'conflict') ?? null;
  const failedItems = outboxItems.filter((i) => i.status === 'failed');
  const canManageMembers =
    actor?.role === 'owner' || actor?.role === 'admin';
  const canApproveLock =
    actor?.role === 'owner' ||
    actor?.role === 'admin' ||
    actor?.role === 'finance';

  return (
    <section
      data-testid="business-workspace-panel"
      className="enterprise-card rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 mono">
            DUAL WORKSPACE ARCHITECTURE · LOCAL + BUSINESS ACID
          </span>
          <SectionTitle
            as="h2"
            icon="shield"
            className="text-base font-bold text-slate-900 mt-1.5"
          >
            Business Workspace · Đa người dùng, Phân quyền RBAC &amp; Đồng bộ
          </SectionTitle>
          <p className="text-xs text-slate-600 mt-1">
            Chế độ mặc định lưu cục bộ trên trình duyệt (IndexedDB). Khi cần làm
            việc nhóm, khóa kỳ kế toán và lưu vết kiểm toán trên máy chủ SQLite
            ACID, hãy đăng nhập hoặc khởi tạo tổ chức bên dưới.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border mono ${
            actor
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-slate-100 text-slate-700 border-slate-200'
          }`}
        >
          {loadingSession
            ? 'Đang kiểm tra phiên…'
            : actor
              ? `${actor.organizationName} · ${actor.role.toUpperCase()}`
              : 'Chế độ Local-first'}
        </span>
      </div>

      {!actor ? (
        <form
          onSubmit={handleAuthSubmit}
          className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setMfaPrompted(false);
              }}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                authMode === 'login'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              Đăng nhập tổ chức
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                authMode === 'register'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              Khởi tạo tổ chức mới (Owner)
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('accept_invite')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                authMode === 'accept_invite'
                  ? 'bg-indigo-700 text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              Chấp nhận lời mời
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('reset_password')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                authMode === 'reset_password'
                  ? 'bg-amber-700 text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              Quên mật khẩu
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(authMode === 'login' ||
              authMode === 'register' ||
              authMode === 'reset_password') && (
              <label className="workspace-label">
                Email doanh nghiệp
                <input
                  required={authMode !== 'reset_password' || !inviteOrResetToken}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ops@company.com"
                  className="workspace-input w-full"
                />
              </label>
            )}
            {(authMode === 'accept_invite' || authMode === 'reset_password') && (
              <label className="workspace-label">
                {authMode === 'accept_invite'
                  ? 'Mã lời mời (Invite Token)'
                  : 'Mã đặt lại mật khẩu (để trống nếu muốn tạo mã)'}
                <input
                  required={authMode === 'accept_invite'}
                  type="text"
                  value={inviteOrResetToken}
                  onChange={(e) => setInviteOrResetToken(e.target.value)}
                  placeholder="Dán mã token…"
                  className="workspace-input w-full mono"
                />
              </label>
            )}
            {(authMode === 'login' ||
              authMode === 'register' ||
              authMode === 'accept_invite' ||
              (authMode === 'reset_password' && Boolean(inviteOrResetToken.trim()))) && (
              <label className="workspace-label">
                {authMode === 'reset_password'
                  ? 'Mật khẩu mới (≥ 10 ký tự)'
                  : authMode === 'accept_invite'
                    ? 'Mật khẩu mới (nếu chưa có tài khoản)'
                    : 'Mật khẩu (≥ 10 ký tự)'}
                <input
                  required={authMode !== 'accept_invite'}
                  type="password"
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  className="workspace-input w-full"
                />
              </label>
            )}
            {authMode === 'login' && mfaPrompted && (
              <label className="workspace-label">
                Mã xác thực 2FA (TOTP 6 số)
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="workspace-input w-full mono"
                />
              </label>
            )}
            {(authMode === 'register' || authMode === 'accept_invite') && (
              <label className="workspace-label">
                Tên hiển thị{authMode === 'accept_invite' ? ' (tài khoản mới)' : ''}
                <input
                  required={authMode === 'register'}
                  type="text"
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="workspace-input w-full"
                />
              </label>
            )}
            {authMode === 'register' && (
              <label className="workspace-label">
                Tên tổ chức / Công ty
                <input
                  required
                  type="text"
                  minLength={2}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="MarPilot Commerce Group"
                  className="workspace-input w-full"
                />
              </label>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              Phiên xác thực dùng cookie HttpOnly SameSite=Strict; hỗ trợ 2FA
              TOTP và khóa ghép IP+email.
            </span>
            <button
              type="submit"
              disabled={busy}
              className="workspace-button"
            >
              {busy
                ? 'Đang xử lý…'
                : authMode === 'register'
                  ? 'Tạo Business Workspace'
                  : authMode === 'accept_invite'
                    ? 'Chấp nhận & Tham gia'
                    : authMode === 'reset_password'
                      ? inviteOrResetToken.trim()
                        ? 'Xác nhận đặt lại mật khẩu'
                        : 'Tạo mã đặt lại mật khẩu'
                      : 'Đăng nhập Business Workspace'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-slate-900">
                {actor.displayName} ({actor.email}) · Vai trò:{' '}
                <span className="mono uppercase text-teal-700">
                  {actor.role}
                </span>
              </div>
              {activeWorkspace && (
                <div className="text-slate-600">
                  Workspace máy chủ:{' '}
                  <strong>{activeWorkspace.name}</strong> · Phiên bản{' '}
                  <span className="mono font-bold">
                    v{activeWorkspace.version}
                  </span>{' '}
                  · Khóa sổ kế toán:{' '}
                  <span className="mono">
                    {activeWorkspace.lockedThroughMonth || 'Chưa khóa'}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {workspaces.length > 1 && (
                <CustomSelect
                  size="sm"
                  ariaLabel="Chọn Business Workspace"
                  value={selectedWsId}
                  onChange={setSelectedWsId}
                  options={workspaces.map((w) => ({
                    value: w.id,
                    label: `${w.name} (v${w.version})`,
                  }))}
                />
              )}
              <button
                type="button"
                disabled={busy || !activeWorkspace || actor.role === 'viewer'}
                onClick={() => handlePushLocalToServer()}
                className="px-3 py-2 rounded-xl font-bold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 transition cursor-pointer"
              >
                Đồng bộ Thiết bị → Máy chủ
              </button>
              <button
                type="button"
                disabled={busy || !activeWorkspace}
                onClick={() => handlePreparePullServerToLocal()}
                className="px-3 py-2 rounded-xl font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 disabled:opacity-50 transition cursor-pointer"
              >
                Tải Máy chủ → Thiết bị
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleRevokeAllSessions}
                className="px-3 py-2 rounded-xl font-semibold text-amber-800 hover:bg-amber-50 border border-amber-200 transition cursor-pointer"
              >
                Đăng xuất mọi thiết bị
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleLogout}
                className="px-3 py-2 rounded-xl font-semibold text-rose-700 hover:bg-rose-50 transition cursor-pointer"
              >
                Đăng xuất
              </button>
            </div>
          </div>

          {pendingPullPreview && (
            <div
              role="alert"
              className="rounded-xl border border-indigo-300 bg-indigo-50 p-4 space-y-2 text-indigo-950"
            >
              <div className="font-bold">
                Xác nhận ghi đè dữ liệu thiết bị bằng bản máy chủ v
                {pendingPullPreview.serverVersion}
              </div>
              <p>
                SKU tùy chỉnh: thiết bị ({pendingPullPreview.localSkus}) → máy
                chủ ({pendingPullPreview.serverSkus}) · Dòng sổ thu chi: thiết
                bị ({pendingPullPreview.localLedger}) → máy chủ (
                {pendingPullPreview.serverLedger}).
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleConfirmPullServerToLocal(true)}
                  className="px-3 py-1.5 rounded-lg font-bold bg-indigo-700 text-white cursor-pointer"
                >
                  Tải backup cục bộ &amp; Ghi đè
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleConfirmPullServerToLocal(false)}
                  className="px-3 py-1.5 rounded-lg font-semibold bg-white border border-indigo-300 text-indigo-950 cursor-pointer"
                >
                  Ghi đè (đã có điểm phục hồi)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingPullPreview(null)}
                  className="px-3 py-1.5 rounded-lg font-semibold text-slate-700 hover:bg-white cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {failedItems.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 p-4 space-y-2 text-rose-950"
            >
              <div className="font-bold">
                Có {failedItems.length} thay đổi trong hàng đợi Outbox bị lỗi
              </div>
              {failedItems.map((item) => (
                <div
                  key={item.mutationId}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white/80 rounded-lg p-2 border border-rose-200"
                >
                  <span>
                    {item.mutationSummary}:{' '}
                    <strong>{item.lastError || 'Lỗi đồng bộ'}</strong>
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        await retryOutboxMutation(item.mutationId);
                        if (activeWorkspace) {
                          await flushOutboxForWorkspace(activeWorkspace.id);
                          setOutboxItems(
                            await listOutboxMutations(activeWorkspace.id)
                          );
                          await refreshWorkspaceMeta(activeWorkspace.id);
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                    >
                      Thử lại
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        await removeOutboxMutation(item.mutationId);
                        if (activeWorkspace) {
                          setOutboxItems(
                            await listOutboxMutations(activeWorkspace.id)
                          );
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-white border border-rose-300 text-rose-800 font-semibold cursor-pointer"
                    >
                      Bỏ mục này
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <AccountSecurityCard
            totpEnabled={totpEnabled}
            onTotpChange={setTotpEnabled}
            onNotify={notify}
          />

          {activeWorkspace &&
            (reconciliation ||
              actor.role === 'owner' ||
              actor.role === 'admin' ||
              actor.role === 'analyst') && (
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900">
                    Đối soát Sổ cái (ARC-1) &amp; Tác vụ Nền (OPS-1)
                  </div>
                  {reconciliation ? (
                    <div className="text-slate-600">
                      Trạng thái:{' '}
                      <strong
                        className={
                          reconciliation.inSync
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }
                      >
                        {reconciliation.inSync
                          ? 'Khớp 100% đến từng cent'
                          : `Chênh lệch ${Math.abs(reconciliation.varianceCents / 100).toFixed(2)} USD (${reconciliation.snapshotOnlyIds.length} dòng chưa vào bảng transactions)`}
                      </strong>{' '}
                      · Bảng chuẩn: {reconciliation.tableCount} · Snapshot:{' '}
                      {reconciliation.snapshotCount}
                    </div>
                  ) : (
                    <div className="text-slate-500">
                      Hỗ trợ thực thi các tác vụ nền đang chờ (queued) theo phiên
                      bản workspace hiện tại.
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {reconciliation && !reconciliation.inSync && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleBackfillReconciliation}
                      className="px-3 py-1.5 rounded-lg font-bold bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
                    >
                      Chuẩn hóa về bảng transactions
                    </button>
                  )}
                  {(actor.role === 'owner' ||
                    actor.role === 'admin' ||
                    actor.role === 'analyst') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleProcessQueuedJobs}
                      className="px-3 py-1.5 rounded-lg font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 cursor-pointer"
                    >
                      Chạy tác vụ nền đang chờ
                    </button>
                  )}
                </div>
              </div>
            )}

          {canApproveLock && activeWorkspace && (
            <form
              onSubmit={handleSetServerPeriodLock}
              className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-end gap-2.5"
            >
              <label className="workspace-label">
                Khóa sổ máy chủ đến tháng (trống = mở khóa, chỉ Owner)
                <input
                  type="month"
                  value={lockMonthInput}
                  onChange={(e) => setLockMonthInput(e.target.value)}
                  className="workspace-input"
                />
              </label>
              <label className="workspace-label flex-1 min-w-[200px]">
                Lý do khóa / mở khóa sổ (bắt buộc)
                <input
                  required
                  minLength={3}
                  maxLength={300}
                  type="text"
                  value={lockReasonInput}
                  onChange={(e) => setLockReasonInput(e.target.value)}
                  placeholder="VD: Hoàn tất đối soát kế toán tháng 01/2026"
                  className="workspace-input w-full"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="workspace-button shrink-0"
              >
                Cập nhật khóa sổ máy chủ
              </button>
            </form>
          )}

          {conflictItem && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-amber-950"
            >
              <div className="font-bold">
                Phát hiện xung đột phiên bản (VERSION_CONFLICT · v
                {conflictItem.expectedVersion} vs máy chủ v
                {conflictItem.conflictServerVersion})
              </div>
              <p>
                Thành viên khác vừa cập nhật Business Workspace. Để bảo toàn dữ
                liệu, hệ thống không tự ghi đè ngầm. Hãy chọn cách giải quyết:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handlePreparePullServerToLocal(conflictItem.mutationId)}
                  className="px-3 py-1.5 rounded-lg font-bold bg-slate-900 text-white cursor-pointer"
                >
                  Tải bản máy chủ mới nhất về thiết bị
                </button>
                <button
                  type="button"
                  disabled={busy || !conflictItem.conflictServerVersion}
                  onClick={async () => {
                    const targetVer = conflictItem.conflictServerVersion;
                    await removeOutboxMutation(conflictItem.mutationId);
                    await handlePushLocalToServer(targetVer);
                  }}
                  className="px-3 py-1.5 rounded-lg font-semibold bg-white border border-amber-400 text-amber-950 cursor-pointer"
                >
                  Xác nhận đẩy bản thiết bị này lên v
                  {(conflictItem.conflictServerVersion ?? 1) + 1}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <SectionTitle
                as="h3"
                icon="shield"
                className="text-sm font-bold text-slate-900"
              >
                Thành viên Tổ chức &amp; Phân quyền RBAC ({members.length})
              </SectionTitle>
              <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                {members.map((m) => (
                  <div
                    key={m.userId}
                    className="py-1.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <strong>{m.displayName}</strong>{' '}
                      <span className="text-slate-500">({m.email})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 mono font-bold uppercase text-[10px]">
                        {m.role}
                      </span>
                      {canManageMembers && m.userId !== actor.userId && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleUnlockRateLimit(m.email)}
                          className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                          title="Mở khóa giới hạn đăng nhập cho email này"
                        >
                          Mở khóa
                        </button>
                      )}
                      {canManageMembers &&
                        m.userId !== actor.userId &&
                        (m.role !== 'owner' || actor.role === 'owner') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleRemoveMember(m.userId, m.email)
                            }
                            className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                          >
                            Xóa
                          </button>
                        )}
                    </div>
                  </div>
                ))}
              </div>

              {canManageMembers && (
                <>
                  <form
                    onSubmit={handleCreateInvite}
                    className="pt-2 border-t border-slate-100 space-y-2"
                  >
                    <div className="font-bold text-slate-800">
                      Mời thành viên qua mã có hạn (72h — khuyến nghị)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        required
                        type="email"
                        aria-label="Email nhận lời mời"
                        placeholder="Email được mời…"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        className="workspace-input flex-1 min-w-[160px]"
                      />
                      <CustomSelect
                        size="sm"
                        ariaLabel="Vai trò lời mời"
                        value={inviteRole}
                        onChange={(v) => setInviteRole(v as ActorInfo['role'])}
                        options={[
                          { value: 'analyst', label: 'Analyst' },
                          { value: 'finance', label: 'Finance' },
                          { value: 'viewer', label: 'Viewer' },
                          { value: 'admin', label: 'Admin' },
                        ]}
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="workspace-button shrink-0"
                      >
                        Tạo mã mời
                      </button>
                    </div>
                    {lastIssuedInviteToken && (
                      <div className="rounded-lg bg-teal-50 border border-teal-200 p-2 text-teal-950">
                        <div className="font-semibold">
                          Mã lời mời một lần (gửi trực tiếp cho người được mời):
                        </div>
                        <code className="block break-all select-all font-bold mt-0.5">
                          {lastIssuedInviteToken}
                        </code>
                      </div>
                    )}
                    {invites.filter((i) => !i.acceptedAt).length > 0 && (
                      <div className="space-y-1">
                        {invites
                          .filter((i) => !i.acceptedAt)
                          .slice(0, 5)
                          .map((inv) => (
                            <div
                              key={inv.id}
                              className="flex items-center justify-between gap-2 bg-slate-50 rounded px-2 py-1 border border-slate-200/70"
                            >
                              <span>
                                {inv.email} ·{' '}
                                <span className="mono uppercase font-bold">
                                  {inv.role}
                                </span>
                              </span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRevokeInvite(inv.id)}
                                className="text-rose-700 font-semibold hover:underline cursor-pointer"
                              >
                                Thu hồi
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </form>

                  <form
                    onSubmit={handleAddMember}
                    className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2"
                  >
                  <input
                    required
                    type="email"
                    aria-label="Email thành viên mới"
                    placeholder="Email thành viên…"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    className="workspace-input"
                  />
                  <input
                    required
                    type="text"
                    aria-label="Tên thành viên mới"
                    placeholder="Tên hiển thị…"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    className="workspace-input"
                  />
                  <input
                    required
                    type="password"
                    minLength={10}
                    aria-label="Mật khẩu khởi tạo thành viên"
                    placeholder="Mật khẩu ≥10 ký tự…"
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    className="workspace-input"
                  />
                  <div className="flex gap-1.5">
                    <CustomSelect
                      size="sm"
                      className="flex-1"
                      ariaLabel="Vai trò RBAC"
                      value={memberRole}
                      onChange={(v) => setMemberRole(v as ActorInfo['role'])}
                      options={[
                        { value: 'analyst', label: 'Analyst' },
                        { value: 'finance', label: 'Finance' },
                        { value: 'viewer', label: 'Viewer' },
                        { value: 'admin', label: 'Admin' },
                      ]}
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="workspace-button shrink-0"
                    >
                      Cấp quyền
                    </button>
                  </div>
                </form>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <SectionTitle
                as="h3"
                icon="database"
                className="text-sm font-bold text-slate-900"
              >
                Nhật ký Kiểm toán Máy chủ (Server Audit Trail)
              </SectionTitle>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {auditLogs.length === 0 ? (
                  <p className="text-slate-500">Chưa có bản ghi kiểm toán.</p>
                ) : (
                  auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg bg-slate-50 border border-slate-200/80 p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 mono text-[11px]">
                          {log.action}
                        </span>
                        <span className="text-[10px] text-slate-500 mono">
                          {log.createdAt.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                      <div className="text-slate-700 mt-0.5">{log.summary}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Bởi {log.actorEmail} ({log.actorRole})
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {activeWorkspace && (
            <ConnectorsPanel
              workspaceId={activeWorkspace.id}
              canManage={canManageMembers}
              onToast={notify}
            />
          )}
        </div>
      )}

      {statusMsg && (
        <p role="status" className="text-xs font-medium text-teal-800">
          {statusMsg}
        </p>
      )}
    </section>
  );
}
