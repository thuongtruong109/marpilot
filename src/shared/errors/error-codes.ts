import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';

export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'AUTH_REQUIRED',
  'PERMISSION_DENIED',
  'VERSION_CONFLICT',
  'RATE_LIMIT_EXCEEDED',
  'STORAGE_QUOTA_EXCEEDED',
  'PROVIDER_UNAVAILABLE',
  'REQUEST_TIMEOUT',
  'NETWORK_OFFLINE',
  'INVALID_PROVIDER_RESPONSE',
  'DATA_CORRUPTION',
  'IMPORT_PARTIAL_FAILURE',
  'JOB_CANCELLED',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(options: {
    code: ErrorCode;
    message: string;
    status?: number;
    retryable?: boolean;
    details?: Record<string, unknown>;
  }) {
    super(options.message);
    this.name = 'AppError';
    this.code = options.code;
    this.status = options.status ?? defaultStatusForCode(options.code);
    this.retryable = options.retryable ?? defaultRetryableForCode(options.code);
    this.details = options.details;
  }
}

export function defaultStatusForCode(code: ErrorCode): number {
  switch (code) {
    case 'VALIDATION_ERROR':
    case 'IMPORT_PARTIAL_FAILURE':
      return 400;
    case 'AUTH_REQUIRED':
      return 401;
    case 'PERMISSION_DENIED':
      return 403;
    case 'REQUEST_TIMEOUT':
      return 408;
    case 'VERSION_CONFLICT':
    case 'JOB_CANCELLED':
      return 409;
    case 'RATE_LIMIT_EXCEEDED':
      return 429;
    case 'INVALID_PROVIDER_RESPONSE':
      return 502;
    case 'PROVIDER_UNAVAILABLE':
    case 'NETWORK_OFFLINE':
      return 503;
    case 'STORAGE_QUOTA_EXCEEDED':
      return 507;
    case 'DATA_CORRUPTION':
      return 422;
    case 'INTERNAL_ERROR':
    default:
      return 500;
  }
}

export function defaultRetryableForCode(code: ErrorCode): boolean {
  return [
    'RATE_LIMIT_EXCEEDED',
    'PROVIDER_UNAVAILABLE',
    'REQUEST_TIMEOUT',
    'NETWORK_OFFLINE',
  ].includes(code);
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
    schemaVersion: number;
  };
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    retryable: boolean;
    requestId: string;
    details?: Record<string, unknown>;
  };
}

export function apiSuccess<T>(
  data: T,
  options: {
    requestId?: string;
    schemaVersion?: number;
    status?: number;
    headers?: Record<string, string>;
  } = {}
) {
  const requestId = options.requestId ?? `req_${randomUUID()}`;
  const payload: ApiSuccessEnvelope<T> = {
    success: true,
    data,
    meta: {
      requestId,
      schemaVersion: options.schemaVersion ?? 1,
    },
  };
  return NextResponse.json(payload, {
    status: options.status ?? 200,
    headers: {
      'Cache-Control': 'no-store',
      'X-Request-ID': requestId,
      ...options.headers,
    },
  });
}

export function apiFailure(
  err: unknown,
  requestId = `req_${randomUUID()}`,
  headers: Record<string, string> = {}
) {
  if (err instanceof AppError) {
    const payload: ApiErrorEnvelope = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        retryable: err.retryable,
        requestId,
        ...(err.details ? { details: err.details } : {}),
      },
    };
    return NextResponse.json(payload, {
      status: err.status,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-ID': requestId,
        ...headers,
      },
    });
  }

  const payload: ApiErrorEnvelope = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Đã xảy ra lỗi hệ thống nội bộ. Vui lòng gửi mã yêu cầu để kiểm tra.',
      retryable: false,
      requestId,
    },
  };
  return NextResponse.json(payload, {
    status: 500,
    headers: {
      'Cache-Control': 'no-store',
      'X-Request-ID': requestId,
      ...headers,
    },
  });
}
