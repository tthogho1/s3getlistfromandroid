// 一覧の取得、現在のフォルダ、状態（F-04、SEQ-02）

import * as Crypto from 'expo-crypto';
import { create } from 'zustand';

import { getEnv } from '@/config/env';
import { isConnected } from '@/services/networkService';
import * as s3Service from '@/services/s3Service';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { FetchMode, ListEntry, ListStatus } from '@/types';
import { AppError, awsRequestIdOf, classifyError } from '@/utils/errors';
import { logger, stackOf } from '@/utils/logger';
import { parentPrefix, ROOT_PREFIX } from '@/utils/s3Path';

interface FileListState {
  status: ListStatus;
  /** 現在のフォルダのパス。ルートは ''、それ以外は末尾が '/'。アプリ実行中のメモリだけに持つ */
  prefix: string;
  /** 最後に取得を始めたバケット名（パスバーの表示用）。未設定なら null */
  bucketName: string | null;
  items: ListEntry[];
  error: AppError | null;
  /** 現在のフォルダを取得する */
  fetch: (mode: FetchMode) => Promise<void>;
  /** 指定のフォルダへ移動して取得する */
  goTo: (prefix: string) => Promise<void>;
  /** ひとつ上のフォルダへ移動して取得する。ルートでは何もしない */
  goUp: () => Promise<void>;
  /** 現在のフォルダをルートに戻す（取得はしない。バケットや認証の変更時に fetch の前に呼ぶ） */
  resetToRoot: () => void;
}

// 最新の要求番号。古い要求の結果は捨てる（途中でバケットや認証が変わった場合）
let requestSeq = 0;

export const useFileListStore = create<FileListState>((set, get) => ({
  status: 'idle',
  prefix: ROOT_PREFIX,
  bucketName: null,
  items: [],
  error: null,
  fetch: async (mode) => {
    const seq = ++requestSeq;
    const opId = Crypto.randomUUID();
    const { status: authStatus } = useAuthStore.getState();
    const { guestBucket, userBucket } = useSettingsStore.getState();
    const { prefix } = get();
    const bucket = s3Service.resolveBucket(
      authStatus,
      { guestBucket, userBucket },
      getEnv().region,
    );
    if (!bucket) {
      set({
        status: 'bucketNotSet',
        bucketName: null,
        items: [],
        error: new AppError('BUCKET_NOT_SET'),
      });
      return;
    }
    set({
      status: mode === 'refresh' ? 'refreshing' : 'loading',
      bucketName: bucket.bucketName,
      error: null,
    });
    try {
      const items = await s3Service.listFolder(bucket, prefix);
      if (seq !== requestSeq) return;
      logger.debug('一覧を取得しました', { opId, event: 'list.fetched', count: items.length });
      set({ status: 'success', items, error: null });
    } catch (e) {
      const err = classifyError(e, await isConnected());
      if (seq !== requestSeq) return;
      const ctx = {
        opId,
        event: 'list.failed',
        errorType: err.type,
        errorCode: err.code,
        awsRequestId: awsRequestIdOf(e),
      };
      if (err.type === 'UNKNOWN')
        logger.error('一覧の取得に失敗しました', { ...ctx, stack: stackOf(e) });
      else logger.warn('一覧の取得に失敗しました', ctx);
      set({ status: 'error', items: [], error: err });
    }
  },
  goTo: async (prefix) => {
    // 前のフォルダの一覧を残さない（loading 表示にする）
    set({ prefix, items: [] });
    await get().fetch('initial');
  },
  goUp: async () => {
    const { prefix, goTo } = get();
    if (prefix === ROOT_PREFIX) return;
    await goTo(parentPrefix(prefix));
  },
  resetToRoot: () => set({ prefix: ROOT_PREFIX }),
}));

/** テスト用: 要求番号を初期化する */
export function __resetRequestSeq(): void {
  requestSeq = 0;
}
