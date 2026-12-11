import { FILES_PREFIX, isFolderKey, toDisplayName, toObjectKey } from './s3Path';

describe('s3Path', () => {
  it('UT-S3P-001 FILES_PREFIX の値', () => {
    expect(FILES_PREFIX).toBe('files/');
  });

  it('UT-S3P-002 キーの組み立て（通常名）', () => {
    expect(toObjectKey('a.txt')).toBe('files/a.txt');
  });

  it('UT-S3P-003 キーの組み立て（日本語・スペース・記号）', () => {
    expect(toObjectKey('報告 書(1)#.pdf')).toBe('files/報告 書(1)#.pdf');
    expect(toObjectKey('a/b.txt')).toBe('files/a/b.txt');
  });

  it('UT-S3P-004 キーの組み立て（空文字）', () => {
    expect(toObjectKey('')).toBe('files/');
  });

  it('UT-S3P-005 表示名への変換（通常）', () => {
    expect(toDisplayName('files/a.txt')).toBe('a.txt');
    expect(toDisplayName('files/dir/b.txt')).toBe('dir/b.txt');
  });

  it('UT-S3P-006 表示名への変換（プレフィックスなし・プレフィックスのみ）', () => {
    expect(toDisplayName('other/a.txt')).toBe('other/a.txt');
    expect(toDisplayName('files/')).toBe('');
    expect(toDisplayName('')).toBe('');
  });

  it.each(['a.txt', '日本語.txt', 'files/x'])('UT-S3P-007 往復で元の名前に戻る (%s)', (name) => {
    expect(toDisplayName(toObjectKey(name))).toBe(name);
  });

  it('UT-S3P-008 フォルダキーの判定（真）', () => {
    expect(isFolderKey('files/')).toBe(true);
    expect(isFolderKey('files/dir/')).toBe(true);
  });

  it('UT-S3P-009 フォルダキーの判定（偽）', () => {
    expect(isFolderKey('files/a.txt')).toBe(false);
    expect(isFolderKey('files')).toBe(false);
    expect(isFolderKey('')).toBe(false);
  });
});
