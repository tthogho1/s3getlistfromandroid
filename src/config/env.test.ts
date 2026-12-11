import { readEnv } from './env';

const valid = {
  EXPO_PUBLIC_AWS_REGION: 'ap-northeast-1',
  EXPO_PUBLIC_USER_POOL_ID: 'up',
  EXPO_PUBLIC_USER_POOL_CLIENT_ID: 'uc',
  EXPO_PUBLIC_IDENTITY_POOL_ID: 'ip',
  EXPO_PUBLIC_OAUTH_DOMAIN: 'auth.example.com',
};

describe('readEnv', () => {
  it('UT-ENV-001 全項目が揃っている', () => {
    expect(readEnv(valid)).toEqual({
      ok: true,
      env: {
        region: 'ap-northeast-1',
        userPoolId: 'up',
        userPoolClientId: 'uc',
        identityPoolId: 'ip',
        oauthDomain: 'auth.example.com',
      },
    });
  });

  it('UT-ENV-002 すべて未定義', () => {
    expect(readEnv({})).toEqual({
      ok: false,
      missing: [
        'EXPO_PUBLIC_AWS_REGION',
        'EXPO_PUBLIC_USER_POOL_ID',
        'EXPO_PUBLIC_USER_POOL_CLIENT_ID',
        'EXPO_PUBLIC_IDENTITY_POOL_ID',
        'EXPO_PUBLIC_OAUTH_DOMAIN',
      ],
    });
  });

  it('UT-ENV-003 一部だけ欠落', () => {
    const { EXPO_PUBLIC_IDENTITY_POOL_ID: _omit, ...rest } = valid;
    expect(readEnv(rest)).toEqual({ ok: false, missing: ['EXPO_PUBLIC_IDENTITY_POOL_ID'] });
  });

  it('UT-ENV-004 空文字・空白のみは欠落扱い', () => {
    expect(
      readEnv({ ...valid, EXPO_PUBLIC_AWS_REGION: '', EXPO_PUBLIC_USER_POOL_ID: '   ' }),
    ).toEqual({ ok: false, missing: ['EXPO_PUBLIC_AWS_REGION', 'EXPO_PUBLIC_USER_POOL_ID'] });
  });

  it('UT-ENV-005 値の前後空白を除去する', () => {
    const r = readEnv({ ...valid, EXPO_PUBLIC_AWS_REGION: '  ap-northeast-1 ' });
    expect(r.ok && r.env.region).toBe('ap-northeast-1');
  });

  it.each(['https://auth.example.com', 'http://auth.example.com', 'auth.example.com'])(
    'UT-ENV-006 OAuth ドメインのスキームを除去する (%s)',
    (domain) => {
      const r = readEnv({ ...valid, EXPO_PUBLIC_OAUTH_DOMAIN: domain });
      expect(r.ok && r.env.oauthDomain).toBe('auth.example.com');
    },
  );
});
