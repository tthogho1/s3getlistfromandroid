import type { AppErrorType } from '@/types';
import { MESSAGES } from '@/constants/messages';
import { AppError, awsRequestIdOf, classifyError, needsSettingsLink, toMessage } from './errors';

describe('AppError', () => {
  it('UT-ERR-001 AppError の構築（既定値）', () => {
    const e = new AppError('NETWORK');
    expect(e.type).toBe('NETWORK');
    expect(e.code).toBeNull();
    expect(e.cause).toBeUndefined();
    expect(e.name).toBe('AppError');
    expect(e.message).toBe('NETWORK');
    expect(e).toBeInstanceOf(Error);
  });

  it('UT-ERR-002 AppError の構築（code・cause 指定）', () => {
    const orig = new Error('orig');
    const e = new AppError('UNKNOWN', 'Foo', orig);
    expect(e.code).toBe('Foo');
    expect(e.cause).toBe(orig);
  });
});

describe('classifyError', () => {
  it('UT-ERR-003 既存の AppError はそのまま返す', () => {
    const src = new AppError('BUCKET_NOT_SET');
    const r = classifyError(src, false);
    expect(r).toBe(src);
    expect(r.type).toBe('BUCKET_NOT_SET');
  });

  it('UT-ERR-004 キャンセル → CANCELED', () => {
    const input = { name: 'CanceledError', message: 'x' };
    const r = classifyError(input);
    expect(r.type).toBe('CANCELED');
    expect(r.code).toBe('CanceledError');
    expect(r.cause).toBe(input);
  });

  it('UT-ERR-005 キャンセル判定がネットワーク判定より優先', () => {
    expect(classifyError({ name: 'CanceledError' }, false).type).toBe('CANCELED');
  });

  it('UT-ERR-006 未接続（isConnected === false）→ NETWORK', () => {
    expect(classifyError({ name: 'AccessDenied' }, false).type).toBe('NETWORK');
  });

  it('UT-ERR-007 name が NetworkError → NETWORK', () => {
    const r = classifyError({ name: 'NetworkError' }, true);
    expect(r.type).toBe('NETWORK');
    expect(r.code).toBe('NetworkError');
  });

  it('UT-ERR-008 message に Network request failed → NETWORK', () => {
    expect(classifyError(new TypeError('Network request failed'), true).type).toBe('NETWORK');
    expect(
      classifyError({ name: 'Foo', underlyingError: { message: 'Network request failed' } }, true)
        .type,
    ).toBe('NETWORK');
  });

  it('UT-ERR-009 isConnected が true / null / 未指定のとき NETWORK にしない', () => {
    expect(classifyError({ name: 'Foo' }, null).type).toBe('UNKNOWN');
    expect(classifyError({ name: 'Foo' }, true).type).toBe('UNKNOWN');
    expect(classifyError({ name: 'Foo' }).type).toBe('UNKNOWN');
  });

  it.each(['NotAuthorizedException', 'UserUnAuthenticatedException', 'NoValidAuthTokens'])(
    'UT-ERR-010 認証エラー名 → AUTH_EXPIRED (%s)',
    (name) => {
      const r = classifyError({ name });
      expect(r.type).toBe('AUTH_EXPIRED');
      expect(r.code).toBe(name);
    },
  );

  it('UT-ERR-011 NoSuchBucket → BUCKET_NOT_FOUND', () => {
    expect(classifyError({ name: 'NoSuchBucket', $metadata: { httpStatusCode: 404 } }).type).toBe(
      'BUCKET_NOT_FOUND',
    );
  });

  it.each(['AccessDenied', 'Forbidden'])(
    'UT-ERR-012 AccessDenied / Forbidden → ACCESS_DENIED (%s)',
    (name) => {
      expect(classifyError({ name }).type).toBe('ACCESS_DENIED');
    },
  );

  it('UT-ERR-013 HTTP 403 → ACCESS_DENIED', () => {
    expect(classifyError({ name: 'Foo', $metadata: { httpStatusCode: 403 } }).type).toBe(
      'ACCESS_DENIED',
    );
    expect(
      classifyError({ name: 'Foo', underlyingError: { $metadata: { httpStatusCode: 403 } } }).type,
    ).toBe('ACCESS_DENIED');
  });

  it.each(['NotFound', 'NoSuchKey'])(
    'UT-ERR-014 NotFound / NoSuchKey → OBJECT_NOT_FOUND (%s)',
    (name) => {
      expect(classifyError({ name }).type).toBe('OBJECT_NOT_FOUND');
    },
  );

  it('UT-ERR-015 HTTP 404 → OBJECT_NOT_FOUND', () => {
    expect(classifyError({ name: 'Foo', $metadata: { httpStatusCode: 404 } }).type).toBe(
      'OBJECT_NOT_FOUND',
    );
    expect(
      classifyError({ name: 'Foo', underlyingError: { $metadata: { httpStatusCode: 404 } } }).type,
    ).toBe('OBJECT_NOT_FOUND');
  });

  it.each(['write failed: ENOSPC', 'No space left on device'])(
    'UT-ERR-016 ENOSPC / No space left → STORAGE_FULL (%s)',
    (message) => {
      expect(classifyError({ name: 'Error', message }).type).toBe('STORAGE_FULL');
    },
  );

  it('UT-ERR-017 上記に該当しない → UNKNOWN（元の name を code に保持）', () => {
    const input = { name: 'InternalError', message: 'oops', $metadata: { httpStatusCode: 500 } };
    const r = classifyError(input);
    expect(r.type).toBe('UNKNOWN');
    expect(r.code).toBe('InternalError');
    expect(r.cause).toBe(input);
  });

  it('UT-ERR-018 name が無い例外 → UNKNOWN（code は Unknown）', () => {
    const r = classifyError({ message: 'x' });
    expect(r.type).toBe('UNKNOWN');
    expect(r.code).toBe('Unknown');
  });

  it('UT-ERR-019 例外がオブジェクトでない値', () => {
    for (const v of ['boom', 42, null, undefined]) {
      const r = classifyError(v);
      expect(r.type).toBe('UNKNOWN');
      expect(r.code).toBe('Unknown');
    }
    expect(classifyError('boom', false).type).toBe('NETWORK');
  });

  it('UT-ERR-020 name / httpStatusCode の型が不正', () => {
    const r = classifyError({ name: 123, $metadata: { httpStatusCode: '403' } });
    expect(r.type).toBe('UNKNOWN');
    expect(r.code).toBe('Unknown');
  });

  it('UT-ERR-021 underlyingError の name でも分類する', () => {
    const r = classifyError({ name: 'StorageError', underlyingError: { name: 'NoSuchBucket' } });
    expect(r.type).toBe('BUCKET_NOT_FOUND');
    expect(r.code).toBe('StorageError');
  });

  it('UT-ERR-022 判定順序（認証 > バケット > アクセス拒否 > 404）', () => {
    expect(
      classifyError({ name: 'NotAuthorizedException', $metadata: { httpStatusCode: 403 } }).type,
    ).toBe('AUTH_EXPIRED');
    expect(classifyError({ name: 'NotFound', $metadata: { httpStatusCode: 403 } }).type).toBe(
      'ACCESS_DENIED',
    );
    expect(
      classifyError({ name: 'Foo', message: 'ENOSPC', $metadata: { httpStatusCode: 404 } }).type,
    ).toBe('OBJECT_NOT_FOUND');
  });
});

describe('toMessage', () => {
  it('UT-ERR-023 toMessage の種別ごとの対応', () => {
    const table: [AppErrorType, keyof typeof MESSAGES][] = [
      ['NETWORK', 'MSG-E01'],
      ['AUTH_EXPIRED', 'MSG-W02'],
      ['BUCKET_NOT_SET', 'MSG-E02'],
      ['ACCESS_DENIED', 'MSG-E03'],
      ['BUCKET_NOT_FOUND', 'MSG-E04'],
      ['OBJECT_NOT_FOUND', 'MSG-E05'],
      ['STORAGE_FULL', 'MSG-E06'],
      ['STORAGE_PERMISSION_DENIED', 'MSG-E07'],
      ['SIGN_IN_CANCELED', 'MSG-W01'],
      ['SIGN_IN_FAILED', 'MSG-E08'],
      ['UNSUPPORTED_PLATFORM', 'MSG-E10'],
    ];
    for (const [type, id] of table) {
      expect(toMessage(new AppError(type))).toBe(MESSAGES[id]);
    }
  });

  it('UT-ERR-024 toMessage（UNKNOWN は code 付き MSG-E99）', () => {
    expect(toMessage(new AppError('UNKNOWN', 'InternalError'))).toBe(
      'エラーが発生しました（InternalError）',
    );
    expect(toMessage(new AppError('UNKNOWN'))).toBe('エラーが発生しました（UNKNOWN）');
    expect(toMessage(new AppError('CANCELED'))).toBe('エラーが発生しました（CANCELED）');
  });

  it('UT-ERR-025 toMessage は元の例外メッセージを含まない', () => {
    const text = toMessage(classifyError({ name: 'Foo', message: 'secret-detail-xyz' }));
    expect(text).not.toContain('secret-detail-xyz');
  });
});

describe('needsSettingsLink', () => {
  it('UT-ERR-026 needsSettingsLink', () => {
    const all: AppErrorType[] = [
      'NETWORK',
      'AUTH_EXPIRED',
      'ACCESS_DENIED',
      'BUCKET_NOT_FOUND',
      'OBJECT_NOT_FOUND',
      'CANCELED',
      'STORAGE_FULL',
      'STORAGE_PERMISSION_DENIED',
      'BUCKET_NOT_SET',
      'SIGN_IN_CANCELED',
      'SIGN_IN_FAILED',
      'UNSUPPORTED_PLATFORM',
      'UNKNOWN',
    ];
    const trueSet = ['ACCESS_DENIED', 'BUCKET_NOT_FOUND', 'BUCKET_NOT_SET'];
    expect(all).toHaveLength(13);
    for (const t of all) {
      expect(needsSettingsLink(t)).toBe(trueSet.includes(t));
    }
  });
});

describe('awsRequestIdOf', () => {
  it('UT-ERR-027 awsRequestIdOf', () => {
    expect(awsRequestIdOf({ $metadata: { requestId: 'REQ-TEST-001' } })).toBe('REQ-TEST-001');
    expect(awsRequestIdOf({ underlyingError: { $metadata: { requestId: 'REQ-TEST-002' } } })).toBe(
      'REQ-TEST-002',
    );
    expect(awsRequestIdOf({})).toBeNull();
    expect(awsRequestIdOf({ $metadata: { requestId: 123 } })).toBeNull();
    expect(awsRequestIdOf('str')).toBeNull();
    expect(awsRequestIdOf(null)).toBeNull();
  });
});
