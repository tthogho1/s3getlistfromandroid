// S3 オブジェクトキーの組み立てと分解はここに集約する（詳細設計 3-3 の禁止事項）

import { FILES_PREFIX } from '@/config/constants';

export { FILES_PREFIX };

export function toObjectKey(name: string): string {
  return FILES_PREFIX + name;
}

export function toDisplayName(key: string): string {
  return key.startsWith(FILES_PREFIX) ? key.slice(FILES_PREFIX.length) : key;
}

/** フォルダ相当のキー（末尾が '/'。'files/' 自体を含む） */
export function isFolderKey(key: string): boolean {
  return key.endsWith('/');
}
