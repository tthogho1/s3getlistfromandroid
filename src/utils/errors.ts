// エラー分類（詳細設計 ACT-02、3-2-1）

import { msg, type MessageId } from '@/constants/messages';
import type { AppErrorType } from '@/types';

export class AppError extends Error {
  readonly type: AppErrorType;
  readonly code: string | null;
  override readonly cause: unknown;

  constructor(type: AppErrorType, code: string | null = null, cause?: unknown) {
    super(type);
    this.name = 'AppError';
    this.type = type;
    this.code = code;
    this.cause = cause;
  }
}

interface ErrorLike {
  name?: unknown;
  message?: unknown;
  $metadata?: { httpStatusCode?: unknown; requestId?: unknown };
  underlyingError?: ErrorLike;
}

const asErrorLike = (e: unknown): ErrorLike =>
  typeof e === 'object' && e !== null ? (e as ErrorLike) : {};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function names(e: ErrorLike): string[] {
  return [str(e.name), str(e.underlyingError?.name)].filter((n) => n.length > 0);
}

function httpStatus(e: ErrorLike): number | null {
  const s = e.$metadata?.httpStatusCode ?? e.underlyingError?.$metadata?.httpStatusCode;
  return typeof s === 'number' ? s : null;
}

function messageOf(e: ErrorLike): string {
  return `${str(e.message)} ${str(e.underlyingError?.message)}`;
}

/** AWS のリクエスト ID（ERROR ログ用）。取れなければ null */
export function awsRequestIdOf(e: unknown): string | null {
  const el = asErrorLike(e);
  const id = el.$metadata?.requestId ?? el.underlyingError?.$metadata?.requestId;
  return typeof id === 'string' ? id : null;
}

/** Amplify の isCancelError 相当。依存を増やさないよう名前で判定する */
function isCancel(e: ErrorLike): boolean {
  return names(e).includes('CanceledError');
}

const AUTH_NAMES = ['NotAuthorizedException', 'UserUnAuthenticatedException', 'NoValidAuthTokens'];
const ACCESS_NAMES = ['AccessDenied', 'Forbidden'];
const NOT_FOUND_NAMES = ['NotFound', 'NoSuchKey'];

export function classifyError(e: unknown, isConnected?: boolean | null): AppError {
  if (e instanceof AppError) return e;
  const el = asErrorLike(e);
  const ns = names(el);
  const has = (list: string[]) => ns.some((n) => list.includes(n));
  const status = httpStatus(el);
  const message = messageOf(el);
  const code = ns[0] ?? null;

  if (isCancel(el)) return new AppError('CANCELED', code, e);
  if (
    isConnected === false ||
    ns.includes('NetworkError') ||
    message.includes('Network request failed')
  ) {
    return new AppError('NETWORK', code, e);
  }
  if (has(AUTH_NAMES)) return new AppError('AUTH_EXPIRED', code, e);
  if (ns.includes('NoSuchBucket')) return new AppError('BUCKET_NOT_FOUND', code, e);
  if (has(ACCESS_NAMES) || status === 403) return new AppError('ACCESS_DENIED', code, e);
  if (has(NOT_FOUND_NAMES) || status === 404) return new AppError('OBJECT_NOT_FOUND', code, e);
  if (/ENOSPC|No space left/.test(message)) return new AppError('STORAGE_FULL', code, e);
  return new AppError('UNKNOWN', code ?? 'Unknown', e);
}

const TYPE_MESSAGE: Partial<Record<AppErrorType, MessageId>> = {
  NETWORK: 'MSG-E01',
  AUTH_EXPIRED: 'MSG-W02',
  BUCKET_NOT_SET: 'MSG-E02',
  ACCESS_DENIED: 'MSG-E03',
  BUCKET_NOT_FOUND: 'MSG-E04',
  OBJECT_NOT_FOUND: 'MSG-E05',
  STORAGE_FULL: 'MSG-E06',
  STORAGE_PERMISSION_DENIED: 'MSG-E07',
  SIGN_IN_CANCELED: 'MSG-W01',
  SIGN_IN_FAILED: 'MSG-E08',
  UNSUPPORTED_PLATFORM: 'MSG-E10',
};

/** 画面に出す文言。e.message は使わない（詳細設計 3-3） */
export function toMessage(error: AppError): string {
  const id = TYPE_MESSAGE[error.type];
  if (id) return msg(id);
  return msg('MSG-E99', { code: error.code ?? error.type });
}

/** 一覧のエラー表示に「バケット設定へ」を出す種別（基本設計 SCR-01） */
export function needsSettingsLink(type: AppErrorType): boolean {
  return type === 'ACCESS_DENIED' || type === 'BUCKET_NOT_FOUND' || type === 'BUCKET_NOT_SET';
}
