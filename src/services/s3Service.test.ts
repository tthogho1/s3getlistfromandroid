import { list } from 'aws-amplify/storage';

import type { BucketSettings, FileItem, FolderItem, ListEntry } from '@/types';
import { listFolder, resolveBucket, sortEntries } from './s3Service';

jest.mock('aws-amplify/storage', () => ({ list: jest.fn() }));

const listMock = list as jest.Mock;
const settings: BucketSettings = { guestBucket: 'guest-bucket', userBucket: 'user-bucket' };
const bucket = { bucketName: 'guest-bucket', region: 'ap-northeast-1' };

const item = (name: string, iso: string): FileItem => ({
  kind: 'file',
  key: name,
  name,
  size: 1,
  lastModified: new Date(iso),
});

const folder = (name: string): FolderItem => ({ kind: 'folder', key: `${name}/`, name });
const names = (r: ListEntry[]) => r.map((e) => e.name);

afterEach(() => jest.clearAllMocks());

describe('resolveBucket', () => {
  it('UT-S3S-001 signedIn はログインユーザー用バケット', () => {
    expect(resolveBucket('signedIn', settings, 'ap-northeast-1')).toEqual({
      bucketName: 'user-bucket',
      region: 'ap-northeast-1',
    });
  });

  it('UT-S3S-002 guest はゲスト用バケット', () => {
    expect(resolveBucket('guest', settings, 'ap-northeast-1')).toEqual({
      bucketName: 'guest-bucket',
      region: 'ap-northeast-1',
    });
  });

  it('UT-S3S-003 initializing もゲスト用バケット', () => {
    expect(resolveBucket('initializing', settings, 'r')).toEqual({
      bucketName: 'guest-bucket',
      region: 'r',
    });
  });

  it('UT-S3S-004 該当バケットが空文字なら null', () => {
    expect(resolveBucket('guest', { guestBucket: '', userBucket: 'user-bucket' }, 'r')).toBeNull();
    expect(
      resolveBucket('signedIn', { guestBucket: 'guest-bucket', userBucket: '' }, 'r'),
    ).toBeNull();
  });

  it('UT-S3S-005 空白のみは null、前後の空白は除去', () => {
    expect(resolveBucket('guest', { guestBucket: '   ', userBucket: '' }, 'r')).toBeNull();
    expect(resolveBucket('guest', { guestBucket: ' guest-bucket ', userBucket: '' }, 'r')).toEqual({
      bucketName: 'guest-bucket',
      region: 'r',
    });
  });
});

describe('sortEntries', () => {
  it('UT-S3S-006 並べ替え（ファイルは更新日時の降順）', () => {
    const items = [
      item('a', '2026-12-01T00:00:00Z'),
      item('b', '2026-12-03T00:00:00Z'),
      item('c', '2026-12-02T00:00:00Z'),
    ];
    expect(names(sortEntries(items))).toEqual(['b', 'c', 'a']);
  });

  it('UT-S3S-007 同時刻はファイル名の昇順', () => {
    const t = '2026-12-01T00:00:00Z';
    const items = [item('c.txt', t), item('a.txt', t), item('b.txt', t)];
    expect(names(sortEntries(items))).toEqual(['a.txt', 'b.txt', 'c.txt']);
  });

  it('UT-S3S-008 並べ替えは元の配列を変更しない', () => {
    const items = [
      item('a', '2026-12-01T00:00:00Z'),
      item('b', '2026-12-03T00:00:00Z'),
      item('c', '2026-12-02T00:00:00Z'),
    ];
    const before = names(items);
    const r = sortEntries(items);
    expect(r).not.toBe(items);
    expect(names(items)).toEqual(before);
    expect(sortEntries([])).toEqual([]);
    expect(sortEntries(items.slice(0, 1))).toEqual(items.slice(0, 1));
  });

  it('UT-S3S-017 フォルダが先（名前の昇順）、その後にファイル', () => {
    const r = sortEntries([
      item('new.txt', '2026-12-03T00:00:00Z'),
      folder('zeta'),
      item('old.txt', '2026-12-01T00:00:00Z'),
      folder('alpha'),
    ]);
    expect(names(r)).toEqual(['alpha', 'zeta', 'new.txt', 'old.txt']);
  });
});

describe('listFolder', () => {
  it('UT-S3S-009 listFolder は list を正しい引数で呼ぶ（ルート・フォルダ内）', async () => {
    listMock.mockResolvedValue({ items: [] });
    const r = await listFolder(bucket, '');
    expect(listMock).toHaveBeenCalledTimes(1);
    expect(listMock).toHaveBeenCalledWith({
      path: '',
      options: {
        listAll: true,
        bucket: { bucketName: 'guest-bucket', region: 'ap-northeast-1' },
        subpathStrategy: { strategy: 'exclude' },
      },
    });
    expect(r).toEqual([]);

    await listFolder(bucket, 'docs/');
    expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ path: 'docs/' }));
  });

  it('UT-S3S-010 フォルダ相当のキー（現在のフォルダ自身を含む）をファイルから除外する', async () => {
    listMock.mockResolvedValue({
      items: [{ path: 'docs/' }, { path: 'docs/x/' }, { path: 'docs/a.txt' }],
    });
    const r = await listFolder(bucket, 'docs/');
    expect(r).toHaveLength(1);
    expect(r[0]?.key).toBe('docs/a.txt');
  });

  it('UT-S3S-011 FileItem への変換（表示名は現在のフォルダを除く）', async () => {
    const lastModified = new Date('2026-12-01T00:00:00Z');
    listMock.mockResolvedValue({
      items: [{ path: '資料/報告 書.pdf', size: 2048, lastModified }],
    });
    await expect(listFolder(bucket, '資料/')).resolves.toEqual([
      { kind: 'file', key: '資料/報告 書.pdf', name: '報告 書.pdf', size: 2048, lastModified },
    ]);
  });

  it('UT-S3S-012 size / lastModified が欠けている場合の既定値', async () => {
    listMock.mockResolvedValue({ items: [{ path: 'a.txt' }] });
    const r = (await listFolder(bucket, '')) as FileItem[];
    expect(r[0]?.size).toBe(0);
    expect(r[0]?.lastModified.getTime()).toBe(0);
  });

  it('UT-S3S-013 結果がフォルダ→ファイル（更新日時の降順）に並ぶ', async () => {
    listMock.mockResolvedValue({
      items: [
        { path: 'a.txt', lastModified: new Date('2026-12-01T00:00:00Z') },
        { path: 'b.txt' },
        { path: 'c.txt', lastModified: new Date('2026-12-03T00:00:00Z') },
      ],
      excludedSubpaths: ['z/', 'm/'],
    });
    const r = await listFolder(bucket, '');
    expect(names(r)).toEqual(['m', 'z', 'c.txt', 'a.txt', 'b.txt']);
  });

  it('UT-S3S-014 0 件・フォルダ自身のみ・excludedSubpaths なし', async () => {
    listMock.mockResolvedValue({ items: [] });
    await expect(listFolder(bucket, '')).resolves.toEqual([]);
    listMock.mockResolvedValue({ items: [{ path: 'docs/' }] });
    await expect(listFolder(bucket, 'docs/')).resolves.toEqual([]);
  });

  it('UT-S3S-015 excludedSubpaths を FolderItem に変換する', async () => {
    listMock.mockResolvedValue({ items: [], excludedSubpaths: ['docs/sub/', 'docs/日本語/'] });
    await expect(listFolder(bucket, 'docs/')).resolves.toEqual([
      { kind: 'folder', key: 'docs/sub/', name: 'sub' },
      { kind: 'folder', key: 'docs/日本語/', name: '日本語' },
    ]);
  });

  it('UT-S3S-016 list の例外はそのまま伝播する', async () => {
    const err = new Error('denied');
    err.name = 'AccessDenied';
    listMock.mockRejectedValue(err);
    await expect(listFolder(bucket, '')).rejects.toBe(err);
  });

  it('UT-S3S-018 フォルダ名が取り出せない場合はパスをそのまま名前にする', async () => {
    listMock.mockResolvedValue({ items: [], excludedSubpaths: ['/', 'x'] });
    const r = await listFolder(bucket, '');
    const slash = r.find((e) => e.key === '/');
    const x = r.find((e) => e.key === 'x');
    expect(slash).toMatchObject({ kind: 'folder', key: '/', name: '/' });
    expect(x).toMatchObject({ kind: 'folder', key: 'x', name: 'x' });
    expect(r.every((e) => e.name !== '')).toBe(true);
  });

  it('UT-S3S-019 多数件とフォルダ混在', async () => {
    const lastModified = new Date('2026-12-01T00:00:00Z');
    listMock.mockResolvedValue({
      items: Array.from({ length: 1000 }, (_, i) => ({
        path: `f${i}.txt`,
        size: 1,
        lastModified,
      })),
      excludedSubpaths: ['c/', 'a/', 'b/'],
    });
    const r = await listFolder(bucket, '');
    expect(r).toHaveLength(1003);
    expect(r.slice(0, 3).map((e) => [e.kind, e.name])).toEqual([
      ['folder', 'a'],
      ['folder', 'b'],
      ['folder', 'c'],
    ]);
    expect(r.slice(3).every((e) => e.kind === 'file')).toBe(true);
  });

  it('UT-S3S-020 同名のフォルダとファイルが混在してもそれぞれ保持する', async () => {
    listMock.mockResolvedValue({ items: [{ path: 'a' }], excludedSubpaths: ['a/'] });
    const r = await listFolder(bucket, '');
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({ kind: 'folder', key: 'a/', name: 'a' });
    expect(r[1]).toMatchObject({ kind: 'file', key: 'a', name: 'a' });
  });
});
