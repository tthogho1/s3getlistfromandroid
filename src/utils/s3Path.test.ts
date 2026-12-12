import {
  folderNameOf,
  isFolderKey,
  parentPrefix,
  ROOT_PREFIX,
  toDisplayName,
  toObjectKey,
  toPathSegments,
} from './s3Path';

describe('s3Path', () => {
  it('UT-S3P-001 ROOT_PREFIX の値', () => {
    expect(ROOT_PREFIX).toBe('');
  });

  it('UT-S3P-002 キーの組み立て（ルート・フォルダ内）', () => {
    expect(toObjectKey('', 'a.txt')).toBe('a.txt');
    expect(toObjectKey('docs/sub/', 'a.txt')).toBe('docs/sub/a.txt');
  });

  it('UT-S3P-003 キーの組み立て（日本語・スペース・記号）', () => {
    expect(toObjectKey('資料/', '報告 書(1)#.pdf')).toBe('資料/報告 書(1)#.pdf');
    expect(toObjectKey('', 'a/b.txt')).toBe('a/b.txt');
  });

  it('UT-S3P-004 キーの組み立て（空文字）', () => {
    expect(toObjectKey('', '')).toBe('');
    expect(toObjectKey('a/', '')).toBe('a/');
  });

  it('UT-S3P-005 表示名への変換（通常）', () => {
    expect(toDisplayName('a.txt', '')).toBe('a.txt');
    expect(toDisplayName('docs/b.txt', 'docs/')).toBe('b.txt');
  });

  it('UT-S3P-006 表示名への変換（プレフィックスで始まらない・プレフィックスのみ）', () => {
    expect(toDisplayName('other/a.txt', 'docs/')).toBe('other/a.txt');
    expect(toDisplayName('docs/', 'docs/')).toBe('');
    expect(toDisplayName('', '')).toBe('');
  });

  it.each([
    ['', 'a.txt'],
    ['docs/', '日本語.txt'],
    ['a/b/', 'x'],
  ])('UT-S3P-007 往復で元の名前に戻る (%s, %s)', (prefix, name) => {
    expect(toDisplayName(toObjectKey(prefix, name), prefix)).toBe(name);
  });

  it('UT-S3P-008 フォルダキーの判定（真）', () => {
    expect(isFolderKey('docs/')).toBe(true);
    expect(isFolderKey('docs/sub/')).toBe(true);
  });

  it('UT-S3P-009 フォルダキーの判定（偽）', () => {
    expect(isFolderKey('docs/a.txt')).toBe(false);
    expect(isFolderKey('docs')).toBe(false);
    expect(isFolderKey('')).toBe(false);
  });

  it('UT-S3P-010 フォルダ名の取り出し', () => {
    expect(folderNameOf('a/')).toBe('a');
    expect(folderNameOf('a/b/')).toBe('b');
    expect(folderNameOf('')).toBe('');
  });

  it('UT-S3P-011 親フォルダのパス', () => {
    expect(parentPrefix('a/b/')).toBe('a/');
    expect(parentPrefix('a/')).toBe('');
    expect(parentPrefix('')).toBe('');
  });

  it('UT-S3P-012 パスバーの要素', () => {
    expect(toPathSegments('', 'bkt')).toEqual([{ label: 'bkt', prefix: '' }]);
    expect(toPathSegments('a/b/', 'bkt')).toEqual([
      { label: 'bkt', prefix: '' },
      { label: 'a', prefix: 'a/' },
      { label: 'b', prefix: 'a/b/' },
    ]);
  });

  it('UT-S3P-013 フォルダ名・親パスの深い階層と日本語', () => {
    expect(folderNameOf('資料/報告 書(1)/2026/')).toBe('2026');
    expect(parentPrefix('資料/報告 書(1)/2026/')).toBe('資料/報告 書(1)/');
    expect(parentPrefix('資料/報告 書(1)/')).toBe('資料/');
  });

  it('UT-S3P-014 パスバーの要素（深い階層・日本語・ルートラベルが空）', () => {
    expect(toPathSegments('資料/2026/12/', 'bkt')).toEqual([
      { label: 'bkt', prefix: '' },
      { label: '資料', prefix: '資料/' },
      { label: '2026', prefix: '資料/2026/' },
      { label: '12', prefix: '資料/2026/12/' },
    ]);
    expect(toPathSegments('a/', '')).toEqual([
      { label: '', prefix: '' },
      { label: 'a', prefix: 'a/' },
    ]);
  });

  it.each(['a/', 'a/b/', 'a/b/c/'])(
    'UT-S3P-015 パスバーの最後の要素と parentPrefix の整合 (%s)',
    (prefix) => {
      const segs = toPathSegments(prefix, 'bkt');
      expect(segs.at(-2)?.prefix).toBe(parentPrefix(prefix));
      expect(segs.at(-1)?.prefix).toBe(prefix);
    },
  );

  it('UT-S3P-016 規約外の入力（末尾が / でないパス）', () => {
    expect(() => folderNameOf('a')).not.toThrow();
    expect(() => parentPrefix('a')).not.toThrow();
    expect(() => toPathSegments('a', 'bkt')).not.toThrow();
    expect(folderNameOf('a')).toBe('');
    expect(parentPrefix('a')).toBe('');
    expect(toPathSegments('a', 'bkt')).toEqual([{ label: 'bkt', prefix: '' }]);
  });
});
