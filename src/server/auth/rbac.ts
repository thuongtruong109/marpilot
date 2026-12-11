import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import type { NextRequest } from 'next/server';
import { AppError } from '@/shared/errors/error-codes';
import { getBusinessDb, withImmediateTransaction } from '@/server/db/sqlite-store';
import { WORKSPACE_FIELDS } from '@/lib/workspace-schema';
import {
  decryptConnectorSecret,
  encryptConnectorSecret,
} from '@/server/connectors/crypto';
import {
  buildTotpOtpAuthUri,
  generateTotpSecret,
  verifyTotpCode,
} from '@/server/auth/totp';

export const BIZ_SESSION_COOKIE = 'marpilot_biz_session';
export const BIZ_SESSION_TTL_SECONDS = 7 * 24 * 3600;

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
  | 'members:read'
  | 'members:manage'
  | 'audit:read'
  | 'products:write'
  | 'marketing:write'
  | 'finance:read'
  | 'finance:write'
  | 'finance:approve'
  | 'automation:run'
  | 'export:sensitive';

const ROLE_PERMISSIONS: Record<WorkspaceRole, ReadonlySet<Permission>> = {
  owner: new Set([
    'workspace:read',
    'workspace:manage',
    'members:read',
    'members:manage',
    'audit:read',
    'products:write',
    'marketing:write',
    'finance:read',
    'finance:write',
    'finance:approve',
    'automation:run',
    'export:sensitive',
  ]),
  admin: new Set([
    'workspace:read',
    'workspace:manage',
    'members:read',
    'members:manage',
    'audit:read',
    'products:write',
    'marketing:write',
    'finance:read',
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
    'audit:read',
    'finance:read',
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

const DUMMY_SALT = '00112233445566778899aabbccddeeff';

function scryptAsync(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt)).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export async function verifyPasswordAsync(
  password: string,
  storedHash: string | null | undefined
): Promise<boolean> {
  if (!storedHash) {
    // Constant-time dummy work to prevent user enumeration by timing
    await scryptAsync(password, DUMMY_SALT);
    return false;
  }
  const [algo, salt, expectedHex] = storedHash.split('$');
  if (algo !== 'scrypt' || !salt || !expectedHex) {
    await scryptAsync(password, DUMMY_SALT);
    return false;
  }
  const derived = await scryptAsync(password, salt);
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export function isSignupAllowed(bootstrapToken?: string): boolean {
  const envVal = process.env.ALLOW_SIGNUP?.trim().toLowerCase();
  if (envVal === 'true') return true;
  if (envVal === 'false' || (envVal === undefined && process.env.NODE_ENV === 'production')) {
    const db = getBusinessDb();
    const countRow = db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number };
    const configuredBootstrap = process.env.BOOTSTRAP_SIGNUP_TOKEN?.trim();
    if (
      countRow.c === 0 &&
      configuredBootstrap &&
      configuredBootstrap.length >= 16 &&
      typeof bootstrapToken === 'string' &&
      bootstrapToken.length === configuredBootstrap.length &&
      timingSafeEqual(Buffer.from(bootstrapToken), Buffer.from(configuredBootstrap))
    ) {
      return true;
    }
    return false;
  }
  return true;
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

export function hashSessionToken(rawToken: string): string {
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

export async function registerOrganizationOwnerAsync(input: {
  email: string;
  password: string;
  displayName: string;
  organizationName: string;
  workspaceName?: string;
  bootstrapToken?: string;
  requestId: string;
}): Promise<{
  actor: AuthenticatedActor;
  rawToken: string;
  defaultWorkspaceId: string;
}> {
  if (!isSignupAllowed(input.bootstrapToken)) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message:
        'Đăng ký tổ chức mới đang bị tắt trên máy chủ này (ALLOW_SIGNUP=false). Liên hệ quản trị viên để được mời.',
      status: 403,
    });
  }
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

  const passwordHash = await hashPasswordAsync(input.password);
  const db = getBusinessDb();
  const now = new Date().toISOString();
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

export async function loginBusinessUserAsync(input: {
  email: string;
  password: string;
  organizationId?: string;
  totpCode?: string;
  requestId: string;
}): Promise<{ actor: AuthenticatedActor; rawToken: string }> {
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

  const valid = await verifyPasswordAsync(input.password, user?.password_hash);
  if (!user || !valid) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Email hoặc mật khẩu không đúng.',
      status: 401,
    });
  }

  // OPS-1: Enforce TOTP 2FA if enabled for this user
  const totpRow = db
    .prepare(
      'SELECT secret_ciphertext, secret_iv, secret_tag, enabled FROM user_totp WHERE user_id = ? AND enabled = 1'
    )
    .get(user.id) as
    | {
        secret_ciphertext: string;
        secret_iv: string;
        secret_tag: string;
        enabled: number;
      }
    | undefined;

  if (totpRow) {
    const providedCode = String(input.totpCode ?? '').trim();
    if (!providedCode) {
      throw new AppError({
        code: 'AUTH_REQUIRED',
        message: 'Tài khoản đã bật xác thực 2 bước (2FA). Vui lòng nhập mã TOTP 6 chữ số.',
        status: 401,
        details: { mfaRequired: true },
      });
    }
    const secret = decryptConnectorSecret({
      ciphertext: totpRow.secret_ciphertext,
      iv: totpRow.secret_iv,
      tag: totpRow.secret_tag,
    });
    if (!verifyTotpCode(secret, providedCode)) {
      throw new AppError({
        code: 'AUTH_REQUIRED',
        message: 'Mã xác thực 2FA (TOTP) không đúng hoặc đã hết hạn.',
        status: 401,
        details: { mfaRequired: true },
      });
    }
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

export async function changeBusinessPassword(
  actor: AuthenticatedActor,
  currentPassword: string,
  newPassword: string,
  requestId: string
): Promise<{ revokedOtherSessions: number }> {
  if (typeof newPassword !== 'string' || newPassword.length < 10 || newPassword.length > 256) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Mật khẩu mới cần từ 10 đến 256 ký tự.',
    });
  }
  const db = getBusinessDb();
  const user = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(actor.userId) as { password_hash: string } | undefined;

  const ok = await verifyPasswordAsync(currentPassword, user?.password_hash);
  if (!ok) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Mật khẩu hiện tại không đúng.',
      status: 401,
    });
  }

  const nextHash = await hashPasswordAsync(newPassword);
  const now = new Date().toISOString();

  return withImmediateTransaction(db, () => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      nextHash,
      actor.userId
    );
    const revoked = db
      .prepare(
        'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL'
      )
      .run(now, actor.userId, actor.sessionId);

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'auth.password_changed', 'user', ?, 'Đổi mật khẩu và thu hồi các phiên thiết bị khác.', ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      actor.userId,
      actor.email,
      actor.role,
      actor.userId,
      requestId,
      now
    );

    return { revokedOtherSessions: Number(revoked.changes) };
  });
}

export function revokeAllUserSessions(
  actor: AuthenticatedActor,
  requestId: string
): { revokedCount: number } {
  const db = getBusinessDb();
  const now = new Date().toISOString();
  return withImmediateTransaction(db, () => {
    const res = db
      .prepare(
        'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL'
      )
      .run(now, actor.userId);
    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'auth.sessions_revoked_all', 'user', ?, 'Thu hồi toàn bộ phiên đăng nhập trên mọi thiết bị.', ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      actor.userId,
      actor.email,
      actor.role,
      actor.userId,
      requestId,
      now
    );
    return { revokedCount: Number(res.changes) };
  });
}

const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Generates a one-time expiring password reset token (stored hashed in SQLite).
 * Returns null if the email does not exist so public endpoints never enumerate accounts.
 */
export function requestPasswordReset(
  emailInput: string,
  requestId: string
): { resetToken: string; expiresAt: string } | null {
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return null;
  }
  const db = getBusinessDb();
  const user = db
    .prepare('SELECT id, email FROM users WHERE email = ?')
    .get(email) as { id: string; email: string } | undefined;
  if (!user) return null;

  const resetToken = randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(resetToken);
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS).toISOString();

  withImmediateTransaction(db, () => {
    // Invalidate any previous unused reset tokens for this user
    db.prepare(
      'UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL'
    ).run(nowIso, user.id);

    db.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`
    ).run(`pwr_${randomUUID()}`, user.id, tokenHash, expiresAt, nowIso);

    const membership = db
      .prepare('SELECT organization_id, role FROM memberships WHERE user_id = ? LIMIT 1')
      .get(user.id) as { organization_id: string; role: string } | undefined;
    if (membership) {
      db.prepare(
        `INSERT INTO audit_logs
         (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, 'auth.password_reset_requested', 'user', ?, 'Yêu cầu mã đặt lại mật khẩu (hiệu lực 30 phút).', ?, ?)`
      ).run(
        `aud_${randomUUID()}`,
        membership.organization_id,
        user.id,
        user.email,
        membership.role,
        user.id,
        requestId,
        nowIso
      );
    }
  });

  return { resetToken, expiresAt };
}

/**
 * Completes a password reset using a valid, unexpired, unused token and revokes all active sessions.
 */
export async function confirmPasswordResetAsync(input: {
  token: string;
  newPassword: string;
  requestId: string;
}): Promise<{ reset: true; revokedSessions: number }> {
  const token = (input.token ?? '').trim();
  if (!token || token.length < 16) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Mã đặt lại mật khẩu không hợp lệ.',
    });
  }
  if (
    typeof input.newPassword !== 'string' ||
    input.newPassword.length < 10 ||
    input.newPassword.length > 256
  ) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Mật khẩu mới cần từ 10 đến 256 ký tự.',
    });
  }

  const db = getBusinessDb();
  const tokenHash = hashSessionToken(token);
  const nowIso = new Date().toISOString();

  const row = db
    .prepare(
      `SELECT pr.id, pr.user_id, pr.expires_at, pr.used_at, u.email
       FROM password_resets pr
       JOIN users u ON u.id = pr.user_id
       WHERE pr.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        id: string;
        user_id: string;
        expires_at: string;
        used_at: string | null;
        email: string;
      }
    | undefined;

  if (!row || row.used_at !== null || row.expires_at <= nowIso) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Mã đặt lại mật khẩu không tồn tại, đã dùng hoặc đã hết hạn.',
      status: 400,
    });
  }

  const nextHash = await hashPasswordAsync(input.newPassword);

  return withImmediateTransaction(db, () => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      nextHash,
      row.user_id
    );
    db.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(
      nowIso,
      row.id
    );
    const revoked = db
      .prepare(
        'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL'
      )
      .run(nowIso, row.user_id);

    const membership = db
      .prepare('SELECT organization_id, role FROM memberships WHERE user_id = ? LIMIT 1')
      .get(row.user_id) as { organization_id: string; role: string } | undefined;
    if (membership) {
      db.prepare(
        `INSERT INTO audit_logs
         (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, 'auth.password_reset_completed', 'user', ?, 'Đặt lại mật khẩu thành công và thu hồi toàn bộ phiên cũ.', ?, ?)`
      ).run(
        `aud_${randomUUID()}`,
        membership.organization_id,
        row.user_id,
        row.email,
        membership.role,
        row.user_id,
        input.requestId,
        nowIso
      );
    }

    return { reset: true, revokedSessions: Number(revoked.changes) };
  });
}

export function getTotpStatus(userId: string): {
  enabled: boolean;
  enabledAt: string | null;
} {
  const db = getBusinessDb();
  const row = db
    .prepare('SELECT enabled, enabled_at FROM user_totp WHERE user_id = ?')
    .get(userId) as { enabled: number; enabled_at: string | null } | undefined;
  return {
    enabled: Boolean(row?.enabled === 1),
    enabledAt: row?.enabled === 1 ? row.enabled_at : null,
  };
}

export function beginTotpSetup(actor: AuthenticatedActor): {
  secret: string;
  otpAuthUri: string;
} {
  const secret = generateTotpSecret();
  const encrypted = encryptConnectorSecret(secret);
  const db = getBusinessDb();
  const nowIso = new Date().toISOString();

  withImmediateTransaction(db, () => {
    db.prepare(
      `INSERT INTO user_totp (user_id, secret_ciphertext, secret_iv, secret_tag, enabled, enabled_at, created_at)
       VALUES (?, ?, ?, ?, 0, NULL, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         secret_ciphertext = excluded.secret_ciphertext,
         secret_iv = excluded.secret_iv,
         secret_tag = excluded.secret_tag,
         enabled = 0,
         enabled_at = NULL,
         created_at = excluded.created_at`
    ).run(
      actor.userId,
      encrypted.ciphertext,
      encrypted.iv,
      encrypted.tag,
      nowIso
    );
  });

  return {
    secret,
    otpAuthUri: buildTotpOtpAuthUri({
      accountName: actor.email,
      secret,
    }),
  };
}

export function confirmTotpSetup(
  actor: AuthenticatedActor,
  code: string,
  requestId: string
): { enabled: true } {
  const db = getBusinessDb();
  const row = db
    .prepare(
      'SELECT secret_ciphertext, secret_iv, secret_tag FROM user_totp WHERE user_id = ?'
    )
    .get(actor.userId) as
    | { secret_ciphertext: string; secret_iv: string; secret_tag: string }
    | undefined;
  if (!row) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Chưa khởi tạo khóa 2FA. Hãy bấm thiết lập 2FA trước.',
    });
  }
  const secret = decryptConnectorSecret({
    ciphertext: row.secret_ciphertext,
    iv: row.secret_iv,
    tag: row.secret_tag,
  });
  if (!verifyTotpCode(secret, code)) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Mã TOTP 6 chữ số không khớp. Kiểm tra lại ứng dụng xác thực.',
    });
  }
  const nowIso = new Date().toISOString();
  withImmediateTransaction(db, () => {
    db.prepare(
      'UPDATE user_totp SET enabled = 1, enabled_at = ? WHERE user_id = ?'
    ).run(nowIso, actor.userId);
    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'auth.totp_enabled', 'user', ?, 'Kích hoạt xác thực 2 bước (TOTP 2FA).', ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      actor.userId,
      actor.email,
      actor.role,
      actor.userId,
      requestId,
      nowIso
    );
  });
  return { enabled: true };
}

export async function disableTotpAsync(
  actor: AuthenticatedActor,
  currentPassword: string,
  code: string,
  requestId: string
): Promise<{ enabled: false }> {
  const db = getBusinessDb();
  const user = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(actor.userId) as { password_hash: string } | undefined;
  if (!(await verifyPasswordAsync(currentPassword, user?.password_hash))) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Mật khẩu hiện tại không đúng.',
      status: 401,
    });
  }
  const row = db
    .prepare(
      'SELECT secret_ciphertext, secret_iv, secret_tag, enabled FROM user_totp WHERE user_id = ?'
    )
    .get(actor.userId) as
    | {
        secret_ciphertext: string;
        secret_iv: string;
        secret_tag: string;
        enabled: number;
      }
    | undefined;
  if (row?.enabled === 1) {
    const secret = decryptConnectorSecret({
      ciphertext: row.secret_ciphertext,
      iv: row.secret_iv,
      tag: row.secret_tag,
    });
    if (!verifyTotpCode(secret, code)) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Mã TOTP 6 chữ số không đúng.',
      });
    }
  }
  const nowIso = new Date().toISOString();
  withImmediateTransaction(db, () => {
    db.prepare('DELETE FROM user_totp WHERE user_id = ?').run(actor.userId);
    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'auth.totp_disabled', 'user', ?, 'Tắt xác thực 2 bước (TOTP 2FA).', ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      actor.userId,
      actor.email,
      actor.role,
      actor.userId,
      requestId,
      nowIso
    );
  });
  return { enabled: false };
}

export const bizCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  maxAge: BIZ_SESSION_TTL_SECONDS,
};
