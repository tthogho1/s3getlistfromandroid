// S3 操作（詳細設計 2-2）。今回はバケットの決定と一覧取得を実装する。

import { list } from 'aws-amplify/storage';

import type { AuthStatus, BucketRef, BucketSettings, FileItem } from '@/types';
import { FILES_PREFIX, isFolderKey, toDisplayName } from '@/utils/s3Path';

/** 使用バケットを決める唯一の場所。signedIn ならログインユーザー用、それ以外はゲスト用。未設定なら null */
export function resolveBucket(
  status: AuthStatus,
  settings: BucketSettings,
  region: string,
): BucketRef | null {
  const name = (status === 'signedIn' ? settings.userBucket : settings.guestBucket).trim();
  return name.length > 0 ? { bucketName: name, region } : null;
}

/** 更新日時の降順。同時刻ならファイル名の昇順にして順序を安定させる */
export function sortByLastModifiedDesc(items: FileItem[]): FileItem[] {
  return [...items].sort(
    (a, b) => b.lastModified.getTime() - a.lastModified.getTime() || a.name.localeCompare(b.name),
  );
}

export async function listFiles(bucket: BucketRef): Promise<FileItem[]> {
  const { items } = await list({
    path: FILES_PREFIX,
    options: { listAll: true, bucket },
  });
  const files = items
    .filter((it) => !isFolderKey(it.path))
    .map((it): FileItem => ({
      key: it.path,
      name: toDisplayName(it.path),
      size: it.size ?? 0,
      lastModified: it.lastModified ?? new Date(0),
    }));
  return sortByLastModifiedDesc(files);
}
