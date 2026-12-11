import * as Crypto from 'expo-crypto';

import { isConnected } from '@/services/networkService';
import * as s3Service from '@/services/s3Service';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { FileItem } from '@/types';
import { logger } from '@/utils/logger';
import { __resetRequestSeq, useFileListStore } from './fileListStore';

jest.mock('aws-amplify/storage', () => ({ list: jest.fn() }));
jest.mock('@/services/s3Service', () => ({
  ...jest.requireActual('@/services/s3Service'),
  listFiles: jest.fn(),
}));
jest.mock('@/services/networkService', () => ({ isConnected: jest.fn() }));
jest.mock('@/config/env', () => ({ getEnv: () => ({ region: 'ap-northeast-1' }) }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('@/utils/logger', () => ({
  ...jest.requireActual('@/utils/logger'),
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    critical: jest.fn(),
  },
  stackOf: jest.fn(() => 'STACK'),
}));

const listFiles = s3Service.listFiles as jest.Mock;
const isConnectedMock = isConnected as jest.Mock;
const randomUUID = Crypto.randomUUID as jest.Mock;
const st = () => useFileListStore.getState();

const file = (name: string): FileItem => ({
  key: `files/${name}`,
  name,
  size: 10,
  lastModified: new Date('2026-12-01T00:00:00Z'),
});
const itemA = file('a.txt');
const itemB = file('b.txt');

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  jest.clearAllMocks();
  listFiles.mockReset();
  isConnectedMock.mockReset();
  isConnectedMock.mockResolvedValue(true);
  let n = 0;
  randomUUID.mockReset();
  randomUUID.mockImplementation(() => {
    n += 1;
    return `op-${n}`;
  });
  __resetRequestSeq();
  useFileListStore.setState({ status: 'idle', items: [], error: null });
  useAuthStore.setState({ status: 'guest', email: null });
  useSettingsStore.setState({ guestBucket: 'guest-bucket', userBucket: 'user-bucket' });
});

describe('useFileListStore.fetch', () => {
  it('UT-LIST-001 初期状態', () => {
    expect(st().status).toBe('idle');
    expect(st().items).toEqual([]);
    expect(st().error).toBeNull();
  });

  it('UT-LIST-002 initial 取得の成功', async () => {
    const d = deferred<FileItem[]>();
    listFiles.mockReturnValue(d.promise);
    const p = st().fetch('initial');
    expect(st().status).toBe('loading');
    expect(st().error).toBeNull();
    d.resolve([itemA, itemB]);
    await p;
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemA, itemB]);
    expect(st().error).toBeNull();
  });

  it('UT-LIST-003 refresh 取得は refreshing になり既存の一覧を保持', async () => {
    useFileListStore.setState({ status: 'success', items: [itemA] });
    const d = deferred<FileItem[]>();
    listFiles.mockReturnValue(d.promise);
    const p = st().fetch('refresh');
    expect(st().status).toBe('refreshing');
    expect(st().items).toEqual([itemA]);
    d.resolve([itemB]);
    await p;
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemB]);
  });

  it('UT-LIST-004 取得結果が 0 件', async () => {
    listFiles.mockResolvedValue([]);
    await st().fetch('initial');
    expect(st().status).toBe('success');
    expect(st().items).toEqual([]);
    expect(st().error).toBeNull();
  });

  it('UT-LIST-005 ゲストはゲスト用バケットで一覧を取得', async () => {
    useAuthStore.setState({ status: 'guest' });
    listFiles.mockResolvedValue([]);
    await st().fetch('initial');
    expect(listFiles).toHaveBeenCalledTimes(1);
    expect(listFiles).toHaveBeenCalledWith({
      bucketName: 'guest-bucket',
      region: 'ap-northeast-1',
    });
  });

  it('UT-LIST-006 signedIn はログインユーザー用バケットで取得', async () => {
    useAuthStore.setState({ status: 'signedIn' });
    listFiles.mockResolvedValue([]);
    await st().fetch('initial');
    expect(listFiles).toHaveBeenCalledWith({ bucketName: 'user-bucket', region: 'ap-northeast-1' });
  });

  it('UT-LIST-007 initializing もゲスト用バケットで取得', async () => {
    useAuthStore.setState({ status: 'initializing' });
    listFiles.mockResolvedValue([]);
    await st().fetch('initial');
    expect(listFiles).toHaveBeenCalledWith(expect.objectContaining({ bucketName: 'guest-bucket' }));
  });

  it('UT-LIST-008 バケット未設定 → bucketNotSet', async () => {
    useSettingsStore.setState({ guestBucket: '' });
    const seen: string[] = [];
    const unsub = useFileListStore.subscribe((s) => seen.push(s.status));
    await st().fetch('initial');
    unsub();
    expect(st().status).toBe('bucketNotSet');
    expect(st().items).toEqual([]);
    expect(st().error?.type).toBe('BUCKET_NOT_SET');
    expect(listFiles).not.toHaveBeenCalled();
    expect(isConnectedMock).not.toHaveBeenCalled();
    expect(seen).not.toContain('loading');
  });

  it('UT-LIST-009 バケット未設定では既存の一覧を消す', async () => {
    useFileListStore.setState({ status: 'success', items: [itemA, itemB] });
    useSettingsStore.setState({ guestBucket: '' });
    await st().fetch('refresh');
    expect(st().status).toBe('bucketNotSet');
    expect(st().items).toEqual([]);
  });

  it('UT-LIST-010 signedIn でログインユーザー用バケットだけ未設定', async () => {
    useAuthStore.setState({ status: 'signedIn' });
    useSettingsStore.setState({ guestBucket: 'guest-bucket', userBucket: '' });
    await st().fetch('initial');
    expect(st().status).toBe('bucketNotSet');
    expect(listFiles).not.toHaveBeenCalled();
  });

  it('UT-LIST-011 失敗 → error（items は空）', async () => {
    useFileListStore.setState({ status: 'success', items: [itemA] });
    listFiles.mockRejectedValue({ name: 'AccessDenied', message: 'denied' });
    isConnectedMock.mockResolvedValue(true);
    await st().fetch('refresh');
    expect(st().status).toBe('error');
    expect(st().items).toEqual([]);
    expect(st().error?.type).toBe('ACCESS_DENIED');
    expect(st().error?.code).toBe('AccessDenied');
  });

  it.each([
    [{ name: 'NotAuthorizedException' }, 'AUTH_EXPIRED'],
    [{ name: 'NoSuchBucket' }, 'BUCKET_NOT_FOUND'],
    [{ name: 'AccessDenied' }, 'ACCESS_DENIED'],
    [{ name: 'Foo', $metadata: { httpStatusCode: 404 } }, 'OBJECT_NOT_FOUND'],
    [{ name: 'Foo' }, 'UNKNOWN'],
  ])('UT-LIST-012 エラー種別ごとの分類 %j', async (err, type) => {
    isConnectedMock.mockResolvedValue(true);
    listFiles.mockRejectedValue(err);
    await st().fetch('initial');
    expect(st().status).toBe('error');
    expect(st().error?.type).toBe(type);
  });

  it('UT-LIST-013 未接続なら NETWORK として分類', async () => {
    isConnectedMock.mockResolvedValue(false);
    listFiles.mockRejectedValue({ name: 'Foo' });
    await st().fetch('initial');
    expect(st().error?.type).toBe('NETWORK');
  });

  it('UT-LIST-014 接続状態が判定不能（null）の場合は例外内容で分類', async () => {
    isConnectedMock.mockResolvedValue(null);
    listFiles.mockRejectedValue({ name: 'Foo' });
    await st().fetch('initial');
    expect(st().error?.type).toBe('UNKNOWN');
  });

  it('UT-LIST-015 想定内のエラーは WARN ログ', async () => {
    listFiles.mockRejectedValue({ name: 'AccessDenied', $metadata: { requestId: 'REQ-TEST-001' } });
    await st().fetch('initial');
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith('一覧の取得に失敗しました', {
      opId: 'op-1',
      event: 'list.failed',
      errorType: 'ACCESS_DENIED',
      errorCode: 'AccessDenied',
      awsRequestId: 'REQ-TEST-001',
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('UT-LIST-016 UNKNOWN は ERROR ログ（stack 付き）', async () => {
    listFiles.mockRejectedValue({
      name: 'InternalError',
      $metadata: { requestId: 'REQ-TEST-002' },
    });
    await st().fetch('initial');
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        opId: 'op-1',
        event: 'list.failed',
        errorType: 'UNKNOWN',
        errorCode: 'InternalError',
        awsRequestId: 'REQ-TEST-002',
        stack: 'STACK',
      }),
    );
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('UT-LIST-017 リクエスト ID が取れない場合は awsRequestId が null', async () => {
    listFiles.mockRejectedValue('string error');
    await st().fetch('initial');
    expect(st().error?.type).toBe('UNKNOWN');
    expect(st().error?.code).toBe('Unknown');
    const ctx = (logger.error as jest.Mock).mock.calls[0][1] as Record<string, unknown>;
    expect(ctx.awsRequestId).toBeNull();
  });

  it('UT-LIST-018 成功時の DEBUG ログ（件数と opId）', async () => {
    listFiles.mockResolvedValue([itemA, itemB, file('c.txt')]);
    await st().fetch('initial');
    expect(logger.debug).toHaveBeenCalledTimes(1);
    expect(logger.debug).toHaveBeenCalledWith(expect.any(String), {
      opId: 'op-1',
      event: 'list.fetched',
      count: 3,
    });
  });

  it('UT-LIST-019 操作ごとに新しい opId を採番', async () => {
    listFiles.mockResolvedValue([]);
    await st().fetch('initial');
    await st().fetch('refresh');
    expect(randomUUID).toHaveBeenCalledTimes(2);
    const ids = (logger.debug as jest.Mock).mock.calls.map((c) => (c[1] as { opId: string }).opId);
    expect(ids).toEqual(['op-1', 'op-2']);
  });

  it('UT-LIST-020 エラーからの再試行で loading → success', async () => {
    listFiles.mockRejectedValueOnce({ name: 'AccessDenied' });
    await st().fetch('initial');
    expect(st().status).toBe('error');
    expect(st().error).not.toBeNull();

    const d = deferred<FileItem[]>();
    listFiles.mockReturnValueOnce(d.promise);
    const p = st().fetch('initial');
    expect(st().status).toBe('loading');
    expect(st().error).toBeNull();
    d.resolve([itemA]);
    await p;
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemA]);
    expect(st().error).toBeNull();
  });

  it('UT-LIST-021 bucketNotSet からの回復', async () => {
    useSettingsStore.setState({ guestBucket: '' });
    await st().fetch('initial');
    expect(st().status).toBe('bucketNotSet');
    expect(st().error).not.toBeNull();

    useSettingsStore.setState({ guestBucket: 'guest-bucket' });
    listFiles.mockResolvedValue([itemA]);
    await st().fetch('initial');
    expect(st().status).toBe('success');
    expect(st().error).toBeNull();
  });

  it('UT-LIST-022 古い成功結果は破棄される（後発の要求が先に完了）', async () => {
    const dA = deferred<FileItem[]>();
    const dB = deferred<FileItem[]>();
    listFiles.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
    const pA = st().fetch('initial');
    const pB = st().fetch('refresh');
    dB.resolve([itemB]);
    await pB;
    dA.resolve([itemA]);
    await pA;
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemB]);
    expect(logger.debug).toHaveBeenCalledTimes(1);
  });

  it('UT-LIST-023 古い要求が先に完了しても破棄される', async () => {
    const dA = deferred<FileItem[]>();
    const dB = deferred<FileItem[]>();
    listFiles.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
    const pA = st().fetch('initial');
    const pB = st().fetch('initial');
    dA.resolve([itemA]);
    await pA;
    expect(st().status).toBe('loading');
    expect(st().items).toEqual([]);
    dB.resolve([itemB]);
    await pB;
    expect(st().items).toEqual([itemB]);
  });

  it('UT-LIST-024 古い要求の失敗は破棄される', async () => {
    const dA = deferred<FileItem[]>();
    const dB = deferred<FileItem[]>();
    listFiles.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
    const pA = st().fetch('initial');
    const pB = st().fetch('initial');
    dB.resolve([itemB]);
    await pB;
    dA.reject({ name: 'AccessDenied' });
    await pA;
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemB]);
    expect(st().error).toBeNull();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('UT-LIST-025 進行中の要求は bucketNotSet 到達後に破棄される', async () => {
    const dA = deferred<FileItem[]>();
    listFiles.mockReturnValueOnce(dA.promise);
    const pA = st().fetch('initial');
    useSettingsStore.setState({ guestBucket: '' });
    await st().fetch('initial');
    expect(st().status).toBe('bucketNotSet');
    expect(st().items).toEqual([]);
    dA.resolve([itemA]);
    await pA;
    expect(st().status).toBe('bucketNotSet');
    expect(st().items).toEqual([]);
  });

  it('UT-LIST-026 要求番号の初期化', async () => {
    listFiles.mockResolvedValue([itemA]);
    await st().fetch('initial');
    await st().fetch('initial');
    __resetRequestSeq();
    await st().fetch('initial');
    expect(st().status).toBe('success');
  });

  it('UT-LIST-027 失敗時の再接続判定は失敗時のみ', async () => {
    listFiles.mockResolvedValue([itemA]);
    await st().fetch('initial');
    expect(isConnectedMock).toHaveBeenCalledTimes(0);
  });

  it('UT-LIST-028 古い要求の失敗でも接続確認中に新しい要求が完了した場合は破棄される', async () => {
    const conn = deferred<boolean>();
    const dB = deferred<FileItem[]>();
    isConnectedMock.mockReturnValue(conn.promise);
    listFiles.mockRejectedValueOnce({ name: 'Foo' }).mockReturnValueOnce(dB.promise);
    const pA = st().fetch('initial');
    const pB = st().fetch('initial');
    conn.resolve(true);
    await pA;
    expect(st().status).toBe('loading');
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
    dB.resolve([]);
    await pB;
  });
});
