/* eslint-disable no-console -- console を直接使うのは logger だけ（詳細設計 3-3） */
// ログ出力（詳細設計 3-2-3）。1 行の JSON をコンソールに出す。外部へは送らない。

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';

export interface LogContext {
  opId?: string | null;
  event: string;
  [key: string]: unknown;
}

const LEVEL_ORDER: Record<LogLevel, number> = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3, CRITICAL: 4 };

const SENSITIVE_KEYS = new Set(
  [
    'url',
    'token',
    'idToken',
    'accessToken',
    'refreshToken',
    'credentials',
    'email',
    'Authorization',
    'accessKeyId',
    'secretAccessKey',
    'sessionToken',
    'password',
  ].map((k) => k.toLowerCase()),
);

/** development ビルドのときだけ DEBUG / INFO を出す */
let minLevel: LogLevel = typeof __DEV__ !== 'undefined' && __DEV__ ? 'DEBUG' : 'WARN';

export function setMinLogLevel(level: LogLevel): void {
  minLevel = level;
}

// 文字列の中に埋まった秘密（例外の message・stack など）を伏せるパターン
const SECRET_PATTERNS: readonly [RegExp, string][] = [
  // `accessKeyId=...` / `"sessionToken": "..."` のような「名前=値」「名前: 値」
  [
    /\b(accessKeyId|secretAccessKey|sessionToken|idToken|accessToken|refreshToken|token|password|Authorization)("?\s*[=:]\s*"?)(?:Bearer\s+)?[^\s"&,;}]+/gi,
    '$1$2***',
  ],
  // AWS のアクセスキー ID（長期: AKIA、一時: ASIA）
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, '***'],
  // JWT（Cognito の ID / アクセストークン）
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '***'],
];

function maskString(s: string): string {
  let out = s;
  for (const [re, replacement] of SECRET_PATTERNS) out = out.replace(re, replacement);
  // 署名付き URL は ? 以降を落とす
  return out.includes('X-Amz-Signature') ? out.replace(/\?.*$/s, '?***') : out;
}

export function mask(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return maskString(value);
  if (value === null || typeof value !== 'object' || depth > 5) return value;
  if (Array.isArray(value)) return value.map((v) => mask(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEYS.has(k.toLowerCase()) ? '***' : mask(v, depth + 1);
  }
  return out;
}

function write(level: LogLevel, message: string, ctx: LogContext): void {
  if (LEVEL_ORDER[level] < LEVEL_ORDER[minLevel]) return;
  const { opId = null, event, ...rest } = ctx;
  const record = {
    timestamp: new Date().toISOString(),
    level,
    opId,
    event,
    message: maskString(message),
    ...(mask(rest) as Record<string, unknown>),
  };
  const line = JSON.stringify(record);
  if (level === 'ERROR' || level === 'CRITICAL') console.error(line);
  else if (level === 'WARN') console.warn(line);
  else console.log(line);
}

/** Error から stack を取り出す（ERROR / CRITICAL 用） */
export function stackOf(e: unknown): string | undefined {
  return e instanceof Error ? e.stack : undefined;
}

/** ログの errorCode 用に例外名を取り出す */
export function errorNameOf(e: unknown): string {
  return e instanceof Error ? e.name : 'Unknown';
}

export const logger = {
  debug: (message: string, ctx: LogContext) => write('DEBUG', message, ctx),
  info: (message: string, ctx: LogContext) => write('INFO', message, ctx),
  warn: (message: string, ctx: LogContext) => write('WARN', message, ctx),
  error: (message: string, ctx: LogContext) => write('ERROR', message, ctx),
  critical: (message: string, ctx: LogContext) => write('CRITICAL', message, ctx),
};
