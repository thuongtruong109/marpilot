import {
  readWorkspace,
  rawWorkspaceRecords,
  replaceWorkspace,
  recoveryPoints,
} from './workspace-db';
import {
  WORKSPACE_FIELDS,
  validateSnapshot,
  type WorkspaceSnapshot,
} from './workspace-schema';

export function downloadFile(name: string, text: string) {
  const csv = name.endsWith('.csv');
  const url = URL.createObjectURL(
    new Blob([csv ? '\uFEFF' + text : text], {
      type: csv ? 'text/csv;charset=utf-8' : 'application/json',
    })
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function workspaceBackup(): Promise<WorkspaceSnapshot> {
  await Promise.all(
    Object.values(WORKSPACE_FIELDS).map((field) =>
      readWorkspace<unknown>(
        field.key,
        field.fallback,
        field.validate as (v: unknown) => v is unknown
      )
    )
  );
  const records = new Map(
    (await rawWorkspaceRecords()).map((record) => [record.key, record.value])
  );
  const snapshot = Object.fromEntries(
    Object.entries(WORKSPACE_FIELDS).map(([name, field]) => [
      name,
      records.get(field.key) ?? field.fallback,
    ])
  ) as WorkspaceSnapshot;
  validateSnapshot(snapshot, true);
  return snapshot;
}
export async function exportWorkspaceBackup() {
  return {
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    snapshot: await workspaceBackup(),
  };
}
export async function restoreWorkspace(value: unknown, complete = false) {
  const validated = validateSnapshot(value, complete);
  await replaceWorkspace(
    validated,
    'restore',
    Object.values(WORKSPACE_FIELDS).map((field) => field.key)
  );
}
export async function importWorkspaceBackup(parsed: unknown) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Error('Bản sao lưu không hợp lệ.');
  const data = parsed as Record<string, unknown>;
  if (data.schemaVersion === 3) return restoreWorkspace(data.snapshot, true);
  if (data.schemaVersion !== 2)
    throw new Error('Phiên bản sao lưu chưa được hỗ trợ.');
  const old = data.workspace;
  if (!old || typeof old !== 'object' || Array.isArray(old))
    throw new Error('Workspace sao lưu không hợp lệ.');
  const snapshot: Record<string, unknown> = { ...old };
  for (const name of [
    'customSkus',
    'priceTiers',
    'savedSkuIds',
    'checkedTasks',
    'adsSummary',
    'analysisHistory',
  ]) {
    if (Object.hasOwn(data, name)) snapshot[name] = data[name];
  }
  // v2 allowed missing optional sections. Explicit null restores an empty/default section.
  await restoreWorkspace(snapshot, false);
}
export async function exportRawRecovery() {
  const legacy: Record<string, string | null> = {};
  for (const field of Object.values(WORKSPACE_FIELDS)) {
    try {
      legacy[field.key] = localStorage.getItem(field.key);
    } catch {
      legacy[field.key] = null;
    }
  }
  let records: unknown[] = [];
  try {
    records = await rawWorkspaceRecords();
  } catch {
    /* a blocked DB must not prevent exporting legacy recovery */
  }
  let recovery: unknown[] = [];
  try {
    recovery = await recoveryPoints();
  } catch {
    /* legacy export remains available */
  }
  return {
    format: 'marpilot-raw-recovery',
    exportedAt: new Date().toISOString(),
    legacy,
    records,
    recovery,
  };
}
export async function latestRecoveryBackup() {
  const latest = (await recoveryPoints())[0];
  if (!latest) throw new Error('Chưa có điểm phục hồi trước khôi phục.');
  const byKey = new Map(latest.records.map((r) => [r.key, r.value]));
  const snapshot = Object.fromEntries(
    Object.entries(WORKSPACE_FIELDS).map(([name, field]) => {
      if (byKey.has(field.key)) return [name, byKey.get(field.key)];
      const raw = latest.legacy?.[field.key];
      return [name, raw && raw !== 'null' ? JSON.parse(raw) : field.fallback];
    })
  );
  return { schemaVersion: 3, exportedAt: latest.createdAt, snapshot };
}
