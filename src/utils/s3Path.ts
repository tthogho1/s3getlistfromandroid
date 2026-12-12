// S3 オブジェクトキーとフォルダのパスの組み立て・分解はここに集約する（詳細設計 3-3 の禁止事項）
// フォルダのパス（prefix）は、ルートが ''、それ以外は末尾が '/'（例: 'a/b/'）。

import { ROOT_PREFIX } from '@/config/constants';
import type { PathSegment } from '@/types';

export { ROOT_PREFIX };

const DELIMITER = '/';

export function toObjectKey(prefix: string, name: string): string {
  return prefix + name;
}

/** キーから現在のフォルダのパスを除いた表示名。prefix で始まらなければそのまま返す */
export function toDisplayName(key: string, prefix: string): string {
  return key.startsWith(prefix) ? key.slice(prefix.length) : key;
}

/** フォルダ相当のキー（末尾が '/'） */
export function isFolderKey(key: string): boolean {
  return key.endsWith(DELIMITER);
}

function splitPrefix(prefix: string): string[] {
  return prefix.split(DELIMITER).slice(0, -1);
}

/** 'a/b/' → 'b'。ルート（''）は '' */
export function folderNameOf(prefix: string): string {
  return splitPrefix(prefix).at(-1) ?? '';
}

/** 'a/b/' → 'a/'、'a/' → ''、'' → '' */
export function parentPrefix(prefix: string): string {
  const parts = splitPrefix(prefix);
  return parts.length <= 1 ? ROOT_PREFIX : parts.slice(0, -1).join(DELIMITER) + DELIMITER;
}

/** パスバー用。'a/b/' → [{ rootLabel, '' }, { 'a', 'a/' }, { 'b', 'a/b/' }] */
export function toPathSegments(prefix: string, rootLabel: string): PathSegment[] {
  const segments: PathSegment[] = [{ label: rootLabel, prefix: ROOT_PREFIX }];
  let acc = ROOT_PREFIX;
  for (const part of splitPrefix(prefix)) {
    acc += part + DELIMITER;
    segments.push({ label: part, prefix: acc });
  }
  return segments;
}
