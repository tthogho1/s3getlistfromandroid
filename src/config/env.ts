// 環境変数の読み込み（詳細設計 5-1）。
// EXPO_PUBLIC_* はビルド時に静的に埋め込まれるため、process.env.XXX の形で直接参照する。

export interface Env {
  region: string;
  userPoolId: string;
  userPoolClientId: string;
  identityPoolId: string;
  oauthDomain: string;
}

export type EnvResult = { ok: true; env: Env } | { ok: false; missing: string[] };

export function readEnv(
  source: Record<string, string | undefined> = {
    EXPO_PUBLIC_AWS_REGION: process.env.EXPO_PUBLIC_AWS_REGION,
    EXPO_PUBLIC_USER_POOL_ID: process.env.EXPO_PUBLIC_USER_POOL_ID,
    EXPO_PUBLIC_USER_POOL_CLIENT_ID: process.env.EXPO_PUBLIC_USER_POOL_CLIENT_ID,
    EXPO_PUBLIC_IDENTITY_POOL_ID: process.env.EXPO_PUBLIC_IDENTITY_POOL_ID,
    EXPO_PUBLIC_OAUTH_DOMAIN: process.env.EXPO_PUBLIC_OAUTH_DOMAIN,
  },
): EnvResult {
  const get = (name: string) => (source[name] ?? '').trim();
  const required = [
    'EXPO_PUBLIC_AWS_REGION',
    'EXPO_PUBLIC_USER_POOL_ID',
    'EXPO_PUBLIC_USER_POOL_CLIENT_ID',
    'EXPO_PUBLIC_IDENTITY_POOL_ID',
    'EXPO_PUBLIC_OAUTH_DOMAIN',
  ];
  const missing = required.filter((n) => get(n).length === 0);
  if (missing.length > 0) return { ok: false, missing };
  return {
    ok: true,
    env: {
      region: get('EXPO_PUBLIC_AWS_REGION'),
      userPoolId: get('EXPO_PUBLIC_USER_POOL_ID'),
      userPoolClientId: get('EXPO_PUBLIC_USER_POOL_CLIENT_ID'),
      identityPoolId: get('EXPO_PUBLIC_IDENTITY_POOL_ID'),
      oauthDomain: get('EXPO_PUBLIC_OAUTH_DOMAIN').replace(/^https?:\/\//, ''),
    },
  };
}

let cached: Env | null = null;

/** 起動時に検証済みの env。configureAmplify 成功後にだけ呼ぶ */
export function getEnv(): Env {
  if (!cached) {
    const r = readEnv();
    if (!r.ok) throw new Error(`Missing env: ${r.missing.join(', ')}`);
    cached = r.env;
  }
  return cached;
}
