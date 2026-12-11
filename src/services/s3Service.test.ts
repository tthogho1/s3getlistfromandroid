import { list } from 'aws-amplify/storage';

import type { BucketSettings, FileItem } from '@/types';
import { listFiles, resolveBucket, sortByLastModifiedDesc } from './s3Service';

jest.mock('aws-amplify/storage', () => ({ list: jest.fn() }));

const listMock = list as jest.Mock;
const settings: BucketSettings = { guestBucket: 'guest-bucket', userBucket: 'user-bucket' };
const bucket = { bucketName: 'guest-bucket', region: 'ap-northeast-1' };

const item = (name: string, iso: string): FileItem => ({
  key: `files/${name}`,
  name,
  size: 1,
  lastModified: new Date(iso),
});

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

describe('sortByLastModifiedDesc', () => {
  it('UT-S3S-006 並べ替え（更新日時の降順）', () => {
    const items = [
      item('a', '2026-12-01T00:00:00Z'),
      item('b', '2026-12-03T00:00:00Z'),
      item('c', '2026-12-02T00:00:00Z'),
    ];
    expect(sortByLastModifiedDesc(items).map((i) => i.name)).toEqual(['b', 'c', 'a']);
  });

  it('UT-S3S-007 同時刻はファイル名の昇順', () => {
    const t = '2026-12-01T00:00:00Z';
    const items = [item('c.txt', t), item('a.txt', t), item('b.txt', t)];
    expect(sortByLastModifiedDesc(items).map((i) => i.name)).toEqual(['a.txt', 'b.txt', 'c.txt']);
  });

  it('UT-S3S-008 並べ替えは元の配列を変更しない', () => {
    const items = [
      item('a', '2026-12-01T00:00:00Z'),
      item('b', '2026-12-03T00:00:00Z'),
      item('c', '2026-12-02T00:00:00Z'),
    ];
    const before = items.map((i) => i.name);
    const r = sortByLastModifiedDesc(items);
    expect(r).not.toBe(items);
    expect(items.map((i) => i.name)).toEqual(before);
    expect(sortByLastModifiedDesc([])).toEqual([]);
    expect(sortByLastModifiedDesc(items.slice(0, 1))).toEqual(items.slice(0, 1));
  });
});

describe('listFiles', () => {
  it('UT-S3S-009 listFiles は list を正しい引数で呼ぶ', async () => {
    listMock.mockResolvedValue({ items: [] });
    const r = await listFiles(bucket);
    expect(listMock).toHaveBeenCalledTimes(1);
    expect(listMock).toHaveBeenCalledWith({
      path: 'files/',
      options: {
        listAll: true,
        bucket: { bucketName: 'guest-bucket', region: 'ap-northeast-1' },
      },
    });
    expect(r).toEqual([]);
  });

  it('UT-S3S-010 フォルダキーを除外する', async () => {
    listMock.mockResolvedValue({
      items: [{ path: 'files/' }, { path: 'files/dir/' }, { path: 'files/a.txt' }],
    });
    const r = await listFiles(bucket);
    expect(r).toHaveLength(1);
    expect(r[0]?.key).toBe('files/a.txt');
  });

  it('UT-S3S-011 FileItem への変換', async () => {
    const lastModified = new Date('2026-12-01T00:00:00Z');
    listMock.mockResolvedValue({
      items: [{ path: 'files/報告 書.pdf', size: 2048, lastModified }],
    });
    await expect(listFiles(bucket)).resolves.toEqual([
      { key: 'files/報告 書.pdf', name: '報告 書.pdf', size: 2048, lastModified },
    ]);
  });

  it('UT-S3S-012 size / lastModified が欠けている場合の既定値', async () => {
    listMock.mockResolvedValue({ items: [{ path: 'files/a.txt' }] });
    const r = await listFiles(bucket);
    expect(r[0]?.size).toBe(0);
    expect(r[0]?.lastModified.getTime()).toBe(0);

    listMock.mockResolvedValue({ items: [{ path: 'files/a.txt', size: 0 }] });
    expect((await listFiles(bucket))[0]?.size).toBe(0);
  });

  it('UT-S3S-013 結果が更新日時の降順に並ぶ', async () => {
    listMock.mockResolvedValue({
      items: [
        { path: 'files/a.txt', lastModified: new Date('2026-12-01T00:00:00Z') },
        { path: 'files/b.txt' },
        { path: 'files/c.txt', lastModified: new Date('2026-12-03T00:00:00Z') },
      ],
    });
    const r = await listFiles(bucket);
    expect(r.map((f) => f.name)).toEqual(['c.txt', 'a.txt', 'b.txt']);
    expect(r[2]?.lastModified.getTime()).toBe(0);
  });

  it('UT-S3S-014 0 件・フォルダのみ', async () => {
    listMock.mockResolvedValue({ items: [] });
    await expect(listFiles(bucket)).resolves.toEqual([]);
    listMock.mockResolvedValue({ items: [{ path: 'files/' }] });
    await expect(listFiles(bucket)).resolves.toEqual([]);
  });

  it('UT-S3S-015 多数件・サブディレクトリ内のファイル', async () => {
    const items = Array.from({ length: 1000 }, (_, i) => ({ path: `files/f${i}.txt` }));
    items.push({ path: 'files/dir/x.txt' });
    listMock.mockResolvedValue({ items });
    const r = await listFiles(bucket);
    expect(r).toHaveLength(1001);
    expect(r.find((f) => f.key === 'files/dir/x.txt')?.name).toBe('dir/x.txt');
  });

  it('UT-S3S-016 list の例外はそのまま伝播する', async () => {
    const err = new Error('denied');
    err.name = 'AccessDenied';
    listMock.mockRejectedValue(err);
    await expect(listFiles(bucket)).rejects.toBe(err);
  });
});
