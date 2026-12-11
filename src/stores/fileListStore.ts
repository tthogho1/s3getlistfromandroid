// 一覧の取得と状態（F-04、SEQ-02）

import * as Crypto from 'expo-crypto';
import { create } from 'zustand';

import { getEnv } from '@/config/env';
import { isConnected } from '@/services/networkService';
import * as s3Service from '@/services/s3Service';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { FetchMode, FileItem, ListStatus } from '@/types';
import { AppError, awsRequestIdOf, classifyError } from '@/utils/errors';
import { logger, stackOf } from '@/utils/logger';

interface FileListState {
  status: ListStatus;
  items: FileItem[];
  error: AppError | null;
  fetch: (mode: FetchMode) => Promise<void>;
}

// 最新の要求番号。古い要求の結果は捨てる（途中でバケットや認証が変わった場合）
let requestSeq = 0;

export const useFileListStore = create<FileListState>((set) => ({
  status: 'idle',
  items: [],
  error: null,
  fetch: async (mode) => {
    const seq = ++requestSeq;
    const opId = Crypto.randomUUID();
    const { status: authStatus } = useAuthStore.getState();
    const { guestBucket, userBucket } = useSettingsStore.getState();
    const bucket = s3Service.resolveBucket(
      authStatus,
      { guestBucket, userBucket },
      getEnv().region,
    );
    if (!bucket) {
      set({ status: 'bucketNotSet', items: [], error: new AppError('BUCKET_NOT_SET') });
      return;
    }
    set({ status: mode === 'refresh' ? 'refreshing' : 'loading', error: null });
    try {
      const items = await s3Service.listFiles(bucket);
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
}));

/** テスト用: 要求番号を初期化する */
export function __resetRequestSeq(): void {
  requestSeq = 0;
}
