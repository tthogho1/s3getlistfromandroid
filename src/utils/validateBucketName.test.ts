import { BUCKET_NAME_ERROR_MESSAGE, validateBucketName } from './validateBucketName';

const err = (error: string) => ({ ok: false, error });

describe('validateBucketName', () => {
  it.each(['my-bucket', 'my.bucket-01', 'abc'])('UT-BKT-001 正常なバケット名 (%s)', (name) => {
    expect(validateBucketName(name)).toEqual({ ok: true, value: name });
  });

  it('UT-BKT-002 前後の空白は trim して成功', () => {
    expect(validateBucketName('  my-bucket \t')).toEqual({ ok: true, value: 'my-bucket' });
  });

  it('UT-BKT-003 空文字は REQUIRED', () => {
    expect(validateBucketName('')).toEqual(err('REQUIRED'));
  });

  it.each(['   ', '\t\n'])('UT-BKT-004 空白のみは REQUIRED (%j)', (name) => {
    expect(validateBucketName(name)).toEqual(err('REQUIRED'));
  });

  it('UT-BKT-005 2 文字は LENGTH（下限の 1 つ手前）', () => {
    expect(validateBucketName('ab')).toEqual(err('LENGTH'));
  });

  it('UT-BKT-006 3 文字は成功（下限）', () => {
    expect(validateBucketName('abc')).toEqual({ ok: true, value: 'abc' });
  });

  it('UT-BKT-007 63 文字は成功（上限）', () => {
    const v = 'a'.repeat(63);
    expect(validateBucketName(v)).toEqual({ ok: true, value: v });
  });

  it('UT-BKT-008 64 文字は LENGTH（上限の 1 つ上）', () => {
    expect(validateBucketName('a'.repeat(64))).toEqual(err('LENGTH'));
  });

  it('UT-BKT-009 長さは trim 後で判定', () => {
    const v = 'a'.repeat(63);
    expect(validateBucketName(' ' + v)).toEqual({ ok: true, value: v });
    expect(validateBucketName('  ab  ')).toEqual(err('LENGTH'));
  });

  it('UT-BKT-010 大文字は CHARSET', () => {
    expect(validateBucketName('My-Bucket')).toEqual(err('CHARSET'));
  });

  it.each(['my_bucket', 'my bucket', 'my/bucket', '<b>abc</b>', 'バケット名', 'abc😀'])(
    'UT-BKT-011 使用できない記号・空白は CHARSET (%s)',
    (name) => {
      expect(validateBucketName(name)).toEqual(err('CHARSET'));
    },
  );

  it.each(['-bucket', '.bucket'])('UT-BKT-012 先頭がハイフン・ドットは FORMAT (%s)', (name) => {
    expect(validateBucketName(name)).toEqual(err('FORMAT'));
  });

  it.each(['bucket-', 'bucket.'])('UT-BKT-013 末尾がハイフン・ドットは FORMAT (%s)', (name) => {
    expect(validateBucketName(name)).toEqual(err('FORMAT'));
  });

  it('UT-BKT-014 連続するドットは FORMAT', () => {
    expect(validateBucketName('my..bucket')).toEqual(err('FORMAT'));
  });

  it.each(['192.168.0.1', '999.999.999.999'])(
    'UT-BKT-015 IP アドレス形式は IP_ADDRESS (%s)',
    (name) => {
      expect(validateBucketName(name)).toEqual(err('IP_ADDRESS'));
    },
  );

  it.each(['192.168.0', '1.2.3.4.5', '1234.1.1.1', '192.168.0.a'])(
    'UT-BKT-016 IP アドレスに似ているが形式が違う名前は成功 (%s)',
    (name) => {
      expect(validateBucketName(name)).toEqual({ ok: true, value: name });
    },
  );

  it('UT-BKT-017 判定の優先順位（REQUIRED > LENGTH > CHARSET > FORMAT > IP）', () => {
    expect(validateBucketName('A')).toEqual(err('LENGTH'));
    expect(validateBucketName('A'.repeat(3))).toEqual(err('CHARSET'));
    expect(validateBucketName('-a-')).toEqual(err('FORMAT'));
  });

  it('UT-BKT-018 エラーとメッセージ ID の対応', () => {
    expect(BUCKET_NAME_ERROR_MESSAGE).toEqual({
      REQUIRED: 'MSG-V01',
      LENGTH: 'MSG-V02',
      CHARSET: 'MSG-V03',
      FORMAT: 'MSG-V04',
      IP_ADDRESS: 'MSG-V05',
    });
  });
});
