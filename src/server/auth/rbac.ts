import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import type { NextRequest } from 'next/server';
import { AppError } from '@/shared/errors/error-codes';
import { getBusinessDb, withImmediateTransaction } from '@/server/db/sqlite-store';
import { WORKSPACE_FIELDS } from '@/lib/workspace-schema';

export const BIZ_SESSION_COOKIE = 'marpilot_biz_session';
const BIZ_SESSION_TTL_SECONDS = 7 * 24 * 3600;

export const WORKSPACE_ROLES = [
  'owner',
  'admin',
  'analyst',
  'finance',
  'viewer',
] as const;

export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export type Permission =
  | 'workspace:read'
  | 'workspace:manage'
  | 'members:manage'
  | 'products:write'
  | 'marketing:write'
  | 'finance:write'
  | 'finance:approve'
  | 'automation:run'
  | 'export:sensitive';

const ROLE_PERMISSIONS: Record<WorkspaceRole, ReadonlySet<Permission>> = {
  owner: new Set([
    'workspace:read',
    'workspace:manage',
    'members:manage',
    'products:write',
    'marketing:write',
    'finance:write',
    'finance:approve',
    'automation:run',
    'export:sensitive',
  ]),
  admin: new Set([
    'workspace:read',
    'workspace:manage',
    'members:manage',
    'products:write',
    'marketing:write',
    'finance:write',
    'finance:approve',
    'automation:run',
    'export:sensitive',
  ]),
  analyst: new Set([
    'workspace:read',
    'products:write',
    'marketing:write',
    'automation:run',
    'export:sensitive',
  ]),
  finance: new Set([
    'workspace:read',
    'finance:write',
    'finance:approve',
    'export:sensitive',
  ]),
  viewer: new Set(['workspace:read']),
};

export function hasPermission(
  role: WorkspaceRole,
  permission: Permission
): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function requirePermission(
  actor: AuthenticatedActor,
  permission: Permission
) {
  if (!hasPermission(actor.role, permission)) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: `Vai trò "${actor.role}" không có quyền thực hiện thao tác (${permission}).`,
      status: 403,
    });
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  }).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [algo, salt, expectedHex] = storedHash.split('$');
  if (algo !== 'scrypt' || !salt || !expectedHex) return false;
  const derived = scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

function hashSessionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export interface AuthenticatedActor {
  sessionId: string;
  userId: string;
  email: string;
  displayName: string;
  organizationId: string;
  organizationName: string;
  role: WorkspaceRole;
}

export function defaultServerSnapshot(): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(WORKSPACE_FIELDS).map(([name, field]) => [
      name,
      structuredClone(field.fallback),
    ])
  );
}

export function registerOrganizationOwner(input: {
  email: string;
  password: string;
  displayName: string;
  organizationName: string;
  workspaceName?: string;
  requestId: string;
}): {
  actor: AuthenticatedActor;
  rawToken: string;
  defaultWorkspaceId: string;
} {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  const orgName = input.organizationName.trim();
  const wsName = (input.workspaceName ?? 'Business Operations').trim();

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 200 ||
    displayName.length < 2 ||
    displayName.length > 120 ||
    orgName.length < 2 ||
    orgName.length > 120
  ) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Kiểm tra email hợp lệ, tên hiển thị và tên tổ chức (2–120 ký tự).',
    });
  }
  if (typeof input.password !== 'string' || input.password.length < 10 || input.password.length > 256) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Mật khẩu tài khoản doanh nghiệp cần từ 10 đến 256 ký tự.',
    });
  }

  const db = getBusinessDb();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(input.password);
  const rawToken = randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);

  return withImmediateTransaction(db, () => {
    const existing = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email) as { id: string } | undefined;
    if (existing) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Email này đã được đăng ký. Hãy đăng nhập vào workspace của bạn.',
        status: 409,
      });
    }

    const userId = `usr_${randomUUID()}`;
    const orgId = `org_${randomUUID()}`;
    const slug = `${orgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'org'}-${randomBytes(3).toString('hex')}`;
    const membershipId = `mem_${randomUUID()}`;
    const workspaceId = `ws_${randomUUID()}`;
    const sessionId = `ses_${randomUUID()}`;
    const expiresAt = new Date(
      Date.now() + BIZ_SESSION_TTL_SECONDS * 1000
    ).toISOString();

    db.prepare(
      'INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, email, displayName, passwordHash, now);

    db.prepare(
      'INSERT INTO organizations (id, name, slug, created_by, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(orgId, orgName, slug, userId, now);

    db.prepare(
      'INSERT INTO memberships (id, organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(membershipId, orgId, userId, 'owner', now);

    db.prepare(
      `INSERT INTO workspaces
       (id, organization_id, name, default_region, default_currency, dataset_mode, version, snapshot_json, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, 'US', 'USD', 'actual', 1, ?, ?, ?, ?)`
    ).run(
      workspaceId,
      orgId,
      wsName || 'Business Operations',
      JSON.stringify(defaultServerSnapshot()),
      userId,
      now,
      now
    );

    db.prepare(
      'INSERT INTO sessions (id, token_hash, user_id, organization_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(sessionId, tokenHash, userId, orgId, expiresAt, now);

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, 'owner', 'organization.created', 'organization', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      orgId,
      workspaceId,
      userId,
      email,
      orgId,
      `Khởi tạo tổ chức "${orgName}" và Business Workspace "${wsName}".`,
      input.requestId,
      now
    );

    return {
      actor: {
        sessionId,
        userId,
        email,
        displayName,
        organizationId: orgId,
        organizationName: orgName,
        role: 'owner',
      },
      rawToken,
      defaultWorkspaceId: workspaceId,
    };
  });
}

export function loginBusinessUser(input: {
  email: string;
  password: string;
  organizationId?: string;
  requestId: string;
}): { actor: AuthenticatedActor; rawToken: string } {
  const email = input.email.trim().toLowerCase();
  const db = getBusinessDb();
  const user = db
    .prepare(
      'SELECT id, email, display_name, password_hash FROM users WHERE email = ?'
    )
    .get(email) as
    | {
        id: string;
        email: string;
        display_name: string;
        password_hash: string;
      }
    | undefined;

  if (!user || !verifyPassword(input.password, user.password_hash)) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Email hoặc mật khẩu không đúng.',
      status: 401,
    });
  }

  const memberships = db
    .prepare(
      `SELECT m.organization_id, m.role, o.name AS organization_name
       FROM memberships m
       JOIN organizations o ON o.id = m.organization_id
       WHERE m.user_id = ?
       ORDER BY m.created_at ASC`
    )
    .all(user.id) as {
    organization_id: string;
    role: WorkspaceRole;
    organization_name: string;
  }[];

  if (memberships.length === 0) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Tài khoản chưa thuộc tổ chức nào.',
      status: 403,
    });
  }

  const selected = input.organizationId
    ? memberships.find((m) => m.organization_id === input.organizationId)
    : memberships[0];

  if (!selected) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Bạn không có quyền truy cập tổ chức được yêu cầu.',
      status: 403,
    });
  }

  const rawToken = randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const sessionId = `ses_${randomUUID()}`;
  const now = new Date().toISOString();
  const expiresAt = new Date(
    Date.now() + BIZ_SESSION_TTL_SECONDS * 1000
  ).toISOString();

  withImmediateTransaction(db, () => {
    db.prepare(
      'INSERT INTO sessions (id, token_hash, user_id, organization_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      sessionId,
      tokenHash,
      user.id,
      selected.organization_id,
      expiresAt,
      now
    );

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'auth.login', 'session', ?, 'Đăng nhập Business Workspace thành công.', ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      selected.organization_id,
      user.id,
      user.email,
      selected.role,
      sessionId,
      input.requestId,
      now
    );
  });

  return {
    actor: {
      sessionId,
      userId: user.id,
      email: user.email,
      displayName: user.display_name,
      organizationId: selected.organization_id,
      organizationName: selected.organization_name,
      role: selected.role,
    },
    rawToken,
  };
}

export function resolveAuthenticatedActor(
  request: NextRequest
): AuthenticatedActor | null {
  const cookieToken = request.cookies.get(BIZ_SESSION_COOKIE)?.value;
  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : undefined;
  const rawToken = cookieToken || bearerToken;
  if (!rawToken || rawToken.length > 256) return null;

  const db = getBusinessDb();
  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.user_id, s.organization_id, s.expires_at, s.revoked_at,
              u.email, u.display_name, o.name AS organization_name, m.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN organizations o ON o.id = s.organization_id
       JOIN memberships m ON m.organization_id = s.organization_id AND m.user_id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        session_id: string;
        user_id: string;
        organization_id: string;
        expires_at: string;
        revoked_at: string | null;
        email: string;
        display_name: string;
        organization_name: string;
        role: WorkspaceRole;
      }
    | undefined;

  if (!row || row.revoked_at) return null;
  if (Date.parse(row.expires_at) <= Date.now()) return null;

  return {
    sessionId: row.session_id,
    userId: row.user_id,
    email: row.email,
    displayName: row.display_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    role: row.role,
  };
}

export function requireActor(
  request: NextRequest,
  permission?: Permission
): AuthenticatedActor {
  const actor = resolveAuthenticatedActor(request);
  if (!actor) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Yêu cầu đăng nhập tài khoản Business Workspace.',
      status: 401,
    });
  }
  if (permission) {
    requirePermission(actor, permission);
  }
  return actor;
}

export function revokeSessionByRequest(request: NextRequest): boolean {
  const rawToken = request.cookies.get(BIZ_SESSION_COOKIE)?.value;
  if (!rawToken) return false;
  const db = getBusinessDb();
  const result = db
    .prepare(
      'UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL'
    )
    .run(new Date().toISOString(), hashSessionToken(rawToken));
  return Number(result.changes) > 0;
}

export const bizCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  maxAge: BIZ_SESSION_TTL_SECONDS,
};
