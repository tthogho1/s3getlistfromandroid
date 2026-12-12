// S3 操作（詳細設計 2-2）。今回はバケットの決定と一覧取得を実装する。

import { list } from 'aws-amplify/storage';

import type {
  AuthStatus,
  BucketRef,
  BucketSettings,
  FileItem,
  FolderItem,
  ListEntry,
} from '@/types';
import { folderNameOf, isFolderKey, toDisplayName } from '@/utils/s3Path';

/** 使用バケットを決める唯一の場所。signedIn ならログインユーザー用、それ以外はゲスト用。未設定なら null */
export function resolveBucket(
  status: AuthStatus,
  settings: BucketSettings,
  region: string,
): BucketRef | null {
  const name = (status === 'signedIn' ? settings.userBucket : settings.guestBucket).trim();
  return name.length > 0 ? { bucketName: name, region } : null;
}

/** フォルダ（名前の昇順）→ ファイル（更新日時の降順。同時刻は名前の昇順）。元の配列は変えない */
export function sortEntries(entries: ListEntry[]): ListEntry[] {
  return [...entries].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    if (a.kind === 'file' && b.kind === 'file') {
      const byDate = b.lastModified.getTime() - a.lastModified.getTime();
      if (byDate !== 0) return byDate;
    }
    return a.name.localeCompare(b.name);
  });
}

/** 現在のフォルダ（prefix。ルートは ''、それ以外は末尾が '/'）直下のフォルダとファイルを返す */
export async function listFolder(bucket: BucketRef, prefix: string): Promise<ListEntry[]> {
  const { items, excludedSubpaths } = await list({
    path: prefix,
    options: { listAll: true, bucket, subpathStrategy: { strategy: 'exclude' } },
  });
  const folders = (excludedSubpaths ?? []).map((path): FolderItem => ({
    kind: 'folder',
    key: path,
    name: folderNameOf(path) || path,
  }));
  // 現在のフォルダ自身（キー = prefix）などのフォルダ相当のキーは、ファイルとして表示しない
  const files = items
    .filter((it) => !isFolderKey(it.path))
    .map((it): FileItem => ({
      kind: 'file',
      key: it.path,
      name: toDisplayName(it.path, prefix),
      size: it.size ?? 0,
      lastModified: it.lastModified ?? new Date(0),
    }));
  return sortEntries([...folders, ...files]);
}
