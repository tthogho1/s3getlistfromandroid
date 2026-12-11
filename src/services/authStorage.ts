// Amplify の認証情報の保存先（KeyValueStorageInterface）をセキュアストレージで実装する（詳細設計 4-2）。
// SecureStore の制約: キーは英数字と . - _ のみ、値は約 2KB まで。そのためキーを変換し、値を分割する。

import * as SecureStore from 'expo-secure-store';

import { SECURE_CHUNK_SIZE } from '@/config/constants';
import { errorNameOf, logger } from '@/utils/logger';

const PREFIX = 'amp.';
const INDEX_ENTRY = `${PREFIX}__index`;
const CHUNK_MARK = '__chunks:';
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export function encodeKey(k: string): string {
  return PREFIX + k.replace(/[^A-Za-z0-9._-]/g, (c) => `_x${c.charCodeAt(0).toString(16)}_`);
}

const chunkName = (encoded: string, i: number) => `${encoded}.__${i}`;

async function readIndex(): Promise<string[]> {
  const raw = await SecureStore.getItemAsync(INDEX_ENTRY, OPTIONS);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

async function writeIndex(names: string[]): Promise<void> {
  await SecureStore.setItemAsync(INDEX_ENTRY, JSON.stringify(names), OPTIONS);
}

function parseChunkCount(head: string | null): number {
  if (!head?.startsWith(CHUNK_MARK)) return 0;
  const n = Number(head.slice(CHUNK_MARK.length));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

// 断片はヘッダの件数に頼らず、.__0 から連続して存在する限り削除する。
// 書き込み途中で中断され、ヘッダが無いまま断片だけ残った場合も消せるようにするため。
async function removeEncoded(encoded: string): Promise<void> {
  const n = parseChunkCount(await SecureStore.getItemAsync(encoded, OPTIONS));
  for (let i = 0; ; i += 1) {
    const name = chunkName(encoded, i);
    if (i >= n && (await SecureStore.getItemAsync(name, OPTIONS)) === null) break;
    await SecureStore.deleteItemAsync(name, OPTIONS);
  }
  await SecureStore.deleteItemAsync(encoded, OPTIONS);
}

// インデックスの読み出し→書き戻しを直列化する。Amplify が複数のトークンを並行に保存しても項目を失わないため
let indexLock: Promise<unknown> = Promise.resolve();
function updateIndex(fn: (index: string[]) => string[] | null): Promise<void> {
  const run = indexLock.then(async () => {
    const next = fn(await readIndex());
    if (next) await writeIndex(next);
  });
  indexLock = run.catch(() => undefined);
  return run;
}

const addToIndex = (encoded: string) =>
  updateIndex((index) => (index.includes(encoded) ? null : [...index, encoded]));

async function withErrorLog<T>(event: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    logger.error('セキュアストレージの操作に失敗しました', {
      event,
      errorCode: errorNameOf(e),
    });
    throw e;
  }
}

export const authStorage = {
  async setItem(key: string, value: string): Promise<void> {
    await withErrorLog('secureStorage.setFailed', async () => {
      const encoded = encodeKey(key);
      // 先にインデックスへ登録する。途中で中断しても clear() で残骸を消せるようにするため
      await addToIndex(encoded);
      // 古い断片が残らないよう、先に既存値を消す
      await removeEncoded(encoded);
      try {
        if (value.length <= SECURE_CHUNK_SIZE) {
          await SecureStore.setItemAsync(encoded, value, OPTIONS);
        } else {
          const n = Math.ceil(value.length / SECURE_CHUNK_SIZE);
          for (let i = 0; i < n; i += 1) {
            const part = value.slice(i * SECURE_CHUNK_SIZE, (i + 1) * SECURE_CHUNK_SIZE);
            await SecureStore.setItemAsync(chunkName(encoded, i), part, OPTIONS);
          }
          await SecureStore.setItemAsync(encoded, `${CHUNK_MARK}${n}`, OPTIONS);
        }
      } catch (e) {
        // 書きかけの断片を残さない。掃除の失敗は元の例外を優先して握りつぶす
        await removeEncoded(encoded).catch(() => undefined);
        throw e;
      }
    });
  },

  async getItem(key: string): Promise<string | null> {
    return withErrorLog('secureStorage.getFailed', async () => {
      const encoded = encodeKey(key);
      const head = await SecureStore.getItemAsync(encoded, OPTIONS);
      const n = parseChunkCount(head);
      if (n === 0) return head;
      const parts: string[] = [];
      for (let i = 0; i < n; i += 1) {
        const part = await SecureStore.getItemAsync(chunkName(encoded, i), OPTIONS);
        if (part === null) {
          logger.warn('セキュアストレージの断片が欠けています', {
            event: 'secureStorage.chunkMissing',
          });
          return null;
        }
        parts.push(part);
      }
      return parts.join('');
    });
  },

  async removeItem(key: string): Promise<void> {
    await withErrorLog('secureStorage.removeFailed', async () => {
      const encoded = encodeKey(key);
      await removeEncoded(encoded);
      await updateIndex((index) =>
        index.includes(encoded) ? index.filter((k) => k !== encoded) : null,
      );
    });
  },

  async clear(): Promise<void> {
    await withErrorLog('secureStorage.clearFailed', async () => {
      const index = await readIndex();
      for (const encoded of index) {
        await removeEncoded(encoded);
      }
      await SecureStore.deleteItemAsync(INDEX_ENTRY, OPTIONS);
    });
  },
};
