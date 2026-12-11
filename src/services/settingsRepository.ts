// バケット設定の永続化（詳細設計 4-2）

import AsyncStorage from '@react-native-async-storage/async-storage';

import { SETTINGS_STORAGE_KEY } from '@/config/constants';
import type { BucketSettings } from '@/types';
import { errorNameOf, logger } from '@/utils/logger';
import { validateBucketName } from '@/utils/validateBucketName';

export const EMPTY_SETTINGS: BucketSettings = { guestBucket: '', userBucket: '' };

function isStoredBucketValid(name: string): boolean {
  if (name === '') return true;
  const r = validateBucketName(name);
  return r.ok && r.value === name;
}

function parse(raw: string): BucketSettings | null {
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const { guestBucket, userBucket } = v as Record<string, unknown>;
    if (typeof guestBucket !== 'string' || typeof userBucket !== 'string') return null;
    // 保存後に改ざんされた値をそのまま S3 呼び出しに使わないよう、読み込み時も検証する（空は未設定として許可）
    if (!isStoredBucketValid(guestBucket) || !isStoredBucketValid(userBucket)) return null;
    return { guestBucket, userBucket };
  } catch {
    return null;
  }
}

/** 未保存・不正な値は空の設定として扱う */
export async function load(): Promise<BucketSettings> {
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
  } catch (e) {
    logger.error('バケット設定を読み込めませんでした', {
      event: 'settings.loadFailed',
      errorCode: errorNameOf(e),
    });
    return { ...EMPTY_SETTINGS };
  }
  if (raw === null) return { ...EMPTY_SETTINGS };
  const parsed = parse(raw);
  if (!parsed) {
    logger.warn('保存済みのバケット設定が不正なため、未設定として扱います', {
      event: 'settings.invalid',
    });
    return { ...EMPTY_SETTINGS };
  }
  return parsed;
}

export async function save(s: BucketSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ guestBucket: s.guestBucket, userBucket: s.userBucket }),
    );
  } catch (e) {
    logger.error('バケット設定を保存できませんでした', {
      event: 'settings.saveFailed',
      errorCode: errorNameOf(e),
    });
    throw e;
  }
}
