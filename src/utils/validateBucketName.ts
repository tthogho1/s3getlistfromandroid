// S3 バケット名の検証（詳細設計 ACT-03）。最初に違反した 1 件だけを返す。

import type { MessageId } from '@/constants/messages';

export type BucketNameError = 'REQUIRED' | 'LENGTH' | 'CHARSET' | 'FORMAT' | 'IP_ADDRESS';

export type BucketNameResult = { ok: true; value: string } | { ok: false; error: BucketNameError };

export const BUCKET_NAME_ERROR_MESSAGE: Record<BucketNameError, MessageId> = {
  REQUIRED: 'MSG-V01',
  LENGTH: 'MSG-V02',
  CHARSET: 'MSG-V03',
  FORMAT: 'MSG-V04',
  IP_ADDRESS: 'MSG-V05',
};

export function validateBucketName(raw: string): BucketNameResult {
  const v = raw.trim();
  if (v.length === 0) return { ok: false, error: 'REQUIRED' };
  if (v.length < 3 || v.length > 63) return { ok: false, error: 'LENGTH' };
  if (!/^[a-z0-9.-]+$/.test(v)) return { ok: false, error: 'CHARSET' };
  if (!/^[a-z0-9](.*[a-z0-9])?$/.test(v) || v.includes('..')) {
    return { ok: false, error: 'FORMAT' };
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) return { ok: false, error: 'IP_ADDRESS' };
  return { ok: true, value: v };
}
