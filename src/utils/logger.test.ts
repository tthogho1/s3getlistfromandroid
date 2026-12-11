import { errorNameOf, logger, mask, setMinLogLevel, stackOf } from './logger';

describe('logger', () => {
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-11T09:00:00.000Z'));
    setMinLogLevel('DEBUG');
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
    jest.useRealTimers();
  });

  const parse = (spy: jest.SpyInstance, call = 0): Record<string, unknown> =>
    JSON.parse(spy.mock.calls[call][0] as string) as Record<string, unknown>;

  const emitAll = () => {
    logger.debug('m', { event: 'e' });
    logger.info('m', { event: 'e' });
    logger.warn('m', { event: 'e' });
    logger.error('m', { event: 'e' });
    logger.critical('m', { event: 'e' });
  };

  it('UT-LOG-001 出力形式（必須項目）', () => {
    logger.info('テスト', { opId: 'op-1', event: 'test.event' });
    expect(logSpy).toHaveBeenCalledTimes(1);
    const line = logSpy.mock.calls[0][0] as string;
    expect(line).not.toContain('\n');
    expect(JSON.parse(line)).toEqual({
      timestamp: '2026-12-11T09:00:00.000Z',
      level: 'INFO',
      opId: 'op-1',
      event: 'test.event',
      message: 'テスト',
    });
  });

  it('UT-LOG-002 opId 省略時は null', () => {
    logger.info('x', { event: 'e' });
    expect(parse(logSpy).opId).toBeNull();
  });

  it('UT-LOG-003 追加項目の出力', () => {
    logger.error('x', {
      event: 'e',
      errorType: 'UNKNOWN',
      errorCode: 'Foo',
      awsRequestId: 'R1',
      attempt: 2,
      stack: 's',
    });
    expect(parse(errorSpy)).toMatchObject({
      errorType: 'UNKNOWN',
      errorCode: 'Foo',
      awsRequestId: 'R1',
      attempt: 2,
      stack: 's',
    });
  });

  it('UT-LOG-004 レベルと出力先の対応', () => {
    emitAll();
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(parse(logSpy, 0).level).toBe('DEBUG');
    expect(parse(logSpy, 1).level).toBe('INFO');
    expect(parse(warnSpy).level).toBe('WARN');
    expect(parse(errorSpy, 0).level).toBe('ERROR');
    expect(parse(errorSpy, 1).level).toBe('CRITICAL');
  });

  it('UT-LOG-005 最小レベル WARN のとき DEBUG / INFO は出力しない', () => {
    setMinLogLevel('WARN');
    emitAll();
    expect(logSpy).toHaveBeenCalledTimes(0);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });

  it('UT-LOG-006 最小レベルの境界（ちょうど同じレベルは出力）', () => {
    const emit = () => {
      logger.warn('m', { event: 'e' });
      logger.error('m', { event: 'e' });
      logger.critical('m', { event: 'e' });
    };
    setMinLogLevel('ERROR');
    emit();
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledTimes(0);

    errorSpy.mockClear();
    warnSpy.mockClear();
    setMinLogLevel('CRITICAL');
    emit();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(parse(errorSpy).level).toBe('CRITICAL');
  });

  it('UT-LOG-007 機微なキーのマスク', () => {
    const ctx = {
      event: 'e',
      url: 'https://example.com/secret-url',
      token: 'token-abc',
      idToken: 'id-abc',
      accessToken: 'access-abc',
      refreshToken: 'refresh-abc',
      credentials: 'cred-abc',
      email: 'user@example.com',
      Authorization: 'Bearer abc',
    };
    logger.info('x', ctx);
    const line = logSpy.mock.calls[0][0] as string;
    const out = parse(logSpy);
    for (const k of [
      'url',
      'token',
      'idToken',
      'accessToken',
      'refreshToken',
      'credentials',
      'email',
      'Authorization',
    ]) {
      expect(out[k]).toBe('***');
    }
    for (const v of [
      'secret-url',
      'token-abc',
      'id-abc',
      'access-abc',
      'refresh-abc',
      'cred-abc',
      'user@example.com',
      'Bearer abc',
    ]) {
      expect(line).not.toContain(v);
    }
  });

  it('UT-LOG-008 キー名の大文字小文字を区別しない', () => {
    logger.info('x', {
      event: 'e',
      EMAIL: 'user@example.com',
      authorization: 'Bearer abc',
      IdToken: 'abc',
    });
    const out = parse(logSpy);
    expect(out.EMAIL).toBe('***');
    expect(out.authorization).toBe('***');
    expect(out.IdToken).toBe('***');
  });

  it('UT-LOG-015 stack など文字列中の「名前=値」の値をマスク', () => {
    const stack =
      'Error: failed accessKeyId=AKIAZZZZZZZZZZZZZZZZ secretAccessKey=secret-abc sessionToken=session-abc\n' +
      '  at idToken=id-abc token=tok-abc password=pass-abc\n' +
      '  Authorization: Bearer bearer-abc';
    logger.error('x', { event: 'e', stack });
    const out = parse(errorSpy);
    for (const v of [
      'AKIAZZZZZZZZZZZZZZZZ',
      'secret-abc',
      'session-abc',
      'id-abc',
      'tok-abc',
      'pass-abc',
      'bearer-abc',
    ]) {
      expect(JSON.stringify(out)).not.toContain(v);
    }
    expect(out.stack).toContain('accessKeyId=***');
    expect(out.stack).toContain('secretAccessKey=***');
    expect(out.stack).toContain('sessionToken=***');
    expect(out.stack).toContain('idToken=***');
    expect(out.stack).toContain('token=***');
    expect(out.stack).toContain('password=***');
    expect(out.stack).toContain('Error: failed');
  });

  it('UT-LOG-016 AWS アクセスキー ID（AKIA / ASIA + 16 桁）をマスク', () => {
    const r = mask({
      a: 'key AKIAIOSFODNN7EXAMPLE end',
      b: 'tmp ASIAIOSFODNN7EXAMPLE end',
      c: 'AKIASHORT',
    }) as Record<string, string>;
    expect(r.a).toBe('key *** end');
    expect(r.b).toBe('tmp *** end');
    expect(r.c).toBe('AKIASHORT');
  });

  it('UT-LOG-017 JWT（eyJ… の 3 区切り）をマスク', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln-dummy_x';
    const r = mask({ detail: `token is ${jwt} here`, list: [jwt] }) as {
      detail: string;
      list: string[];
    };
    expect(r.detail).toBe('token is *** here');
    expect(r.list).toEqual(['***']);
    expect(JSON.stringify(r)).not.toContain('eyJ');
  });

  it('UT-LOG-018 message 内の秘密もマスク', () => {
    logger.warn(
      'refresh failed password=pass-abc AKIAIOSFODNN7EXAMPLE eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln-dummy_x',
      { event: 'e' },
    );
    const out = parse(warnSpy);
    expect(out.message).toBe('refresh failed password=*** *** ***');
  });

  it('UT-LOG-019 追加キー名（accessKeyId / secretAccessKey / sessionToken / password）をマスク', () => {
    logger.info('x', {
      event: 'e',
      accessKeyId: 'ak-abc',
      secretAccessKey: 'sk-abc',
      sessionToken: 'st-abc',
      Password: 'pw-abc',
    });
    const line = logSpy.mock.calls[0][0] as string;
    const out = parse(logSpy);
    expect(out.accessKeyId).toBe('***');
    expect(out.secretAccessKey).toBe('***');
    expect(out.sessionToken).toBe('***');
    expect(out.Password).toBe('***');
    for (const v of ['ak-abc', 'sk-abc', 'st-abc', 'pw-abc']) {
      expect(line).not.toContain(v);
    }
  });
});

describe('mask', () => {
  it('UT-LOG-009 入れ子オブジェクト・配列内のマスク', () => {
    expect(mask({ a: { token: 't', ok: 1 }, list: [{ email: 'e', n: 2 }] })).toEqual({
      a: { token: '***', ok: 1 },
      list: [{ email: '***', n: 2 }],
    });
  });

  it('UT-LOG-010 署名付き URL 文字列の ? 以降を削除', () => {
    const r = mask({ detail: 'https://example.com/f.txt?X-Amz-Signature=zzz&X-Amz-Date=1' });
    expect(r).toEqual({ detail: 'https://example.com/f.txt?***' });
    expect(JSON.stringify(r)).not.toContain('zzz');
  });

  it('UT-LOG-011 署名を含まない文字列・非文字列はそのまま', () => {
    expect(mask('a?b=1')).toBe('a?b=1');
    expect(mask(5)).toBe(5);
    expect(mask(true)).toBe(true);
    expect(mask(null)).toBeNull();
    expect(mask(undefined)).toBeUndefined();
  });

  it('UT-LOG-012 マスクは元のオブジェクトを変更しない', () => {
    const o = { token: 't' };
    mask(o);
    expect(o.token).toBe('t');
  });
});

describe('stackOf / errorNameOf', () => {
  it('UT-LOG-013 stackOf', () => {
    expect(stackOf(new Error('x'))).toContain('Error: x');
    expect(stackOf('x')).toBeUndefined();
    expect(stackOf(null)).toBeUndefined();
  });

  it('UT-LOG-014 errorNameOf', () => {
    expect(errorNameOf(new TypeError('x'))).toBe('TypeError');
    expect(errorNameOf({ name: 'Foo' })).toBe('Unknown');
    expect(errorNameOf('x')).toBe('Unknown');
  });
});
