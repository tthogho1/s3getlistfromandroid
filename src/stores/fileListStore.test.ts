import * as Crypto from 'expo-crypto';

import { isConnected } from '@/services/networkService';
import * as s3Service from '@/services/s3Service';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { FileItem, ListEntry } from '@/types';
import { logger } from '@/utils/logger';
import { __resetRequestSeq, useFileListStore } from './fileListStore';

jest.mock('aws-amplify/storage', () => ({ list: jest.fn() }));
jest.mock('@/services/s3Service', () => ({
  ...jest.requireActual('@/services/s3Service'),
  listFolder: jest.fn(),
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

const listFolder = s3Service.listFolder as jest.Mock;
const isConnectedMock = isConnected as jest.Mock;
const randomUUID = Crypto.randomUUID as jest.Mock;
const st = () => useFileListStore.getState();

const file = (name: string): FileItem => ({
  kind: 'file',
  key: name,
  name,
  size: 10,
  lastModified: new Date('2026-12-01T00:00:00Z'),
});
const itemA = file('a.txt');
const itemB = file('b.txt');
const entryX: ListEntry = { kind: 'folder', key: 'x/', name: 'x' };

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
  listFolder.mockReset();
  isConnectedMock.mockReset();
  isConnectedMock.mockResolvedValue(true);
  let n = 0;
  randomUUID.mockReset();
  randomUUID.mockImplementation(() => {
    n += 1;
    return `op-${n}`;
  });
  __resetRequestSeq();
  useFileListStore.setState({
    status: 'idle',
    prefix: '',
    bucketName: null,
    items: [],
    error: null,
  });
  useAuthStore.setState({ status: 'guest', email: null });
  useSettingsStore.setState({ guestBucket: 'guest-bucket', userBucket: 'user-bucket' });
});

describe('useFileListStore.fetch', () => {
  it('UT-LIST-001 初期状態', () => {
    expect(st().status).toBe('idle');
    expect(st().prefix).toBe('');
    expect(st().bucketName).toBeNull();
    expect(st().items).toEqual([]);
    expect(st().error).toBeNull();
  });

  it('UT-LIST-002 initial 取得の成功', async () => {
    const d = deferred<FileItem[]>();
    listFolder.mockReturnValue(d.promise);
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
    listFolder.mockReturnValue(d.promise);
    const p = st().fetch('refresh');
    expect(st().status).toBe('refreshing');
    expect(st().items).toEqual([itemA]);
    d.resolve([itemB]);
    await p;
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemB]);
  });

  it('UT-LIST-004 取得結果が 0 件', async () => {
    listFolder.mockResolvedValue([]);
    await st().fetch('initial');
    expect(st().status).toBe('success');
    expect(st().items).toEqual([]);
    expect(st().error).toBeNull();
  });

  it('UT-LIST-005 ゲストはゲスト用バケットで一覧を取得', async () => {
    useAuthStore.setState({ status: 'guest' });
    listFolder.mockResolvedValue([]);
    await st().fetch('initial');
    expect(listFolder).toHaveBeenCalledTimes(1);
    expect(listFolder).toHaveBeenCalledWith(
      { bucketName: 'guest-bucket', region: 'ap-northeast-1' },
      '',
    );
  });

  it('UT-LIST-006 signedIn はログインユーザー用バケットで取得', async () => {
    useAuthStore.setState({ status: 'signedIn' });
    listFolder.mockResolvedValue([]);
    await st().fetch('initial');
    expect(listFolder).toHaveBeenCalledWith(
      { bucketName: 'user-bucket', region: 'ap-northeast-1' },
      '',
    );
  });

  it('UT-LIST-007 initializing もゲスト用バケットで取得', async () => {
    useAuthStore.setState({ status: 'initializing' });
    listFolder.mockResolvedValue([]);
    await st().fetch('initial');
    expect(listFolder).toHaveBeenCalledWith(
      expect.objectContaining({ bucketName: 'guest-bucket' }),
      '',
    );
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
    expect(listFolder).not.toHaveBeenCalled();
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
    expect(listFolder).not.toHaveBeenCalled();
  });

  it('UT-LIST-011 失敗 → error（items は空）', async () => {
    useFileListStore.setState({ status: 'success', items: [itemA] });
    listFolder.mockRejectedValue({ name: 'AccessDenied', message: 'denied' });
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
    listFolder.mockRejectedValue(err);
    await st().fetch('initial');
    expect(st().status).toBe('error');
    expect(st().error?.type).toBe(type);
  });

  it('UT-LIST-013 未接続なら NETWORK として分類', async () => {
    isConnectedMock.mockResolvedValue(false);
    listFolder.mockRejectedValue({ name: 'Foo' });
    await st().fetch('initial');
    expect(st().error?.type).toBe('NETWORK');
  });

  it('UT-LIST-014 接続状態が判定不能（null）の場合は例外内容で分類', async () => {
    isConnectedMock.mockResolvedValue(null);
    listFolder.mockRejectedValue({ name: 'Foo' });
    await st().fetch('initial');
    expect(st().error?.type).toBe('UNKNOWN');
  });

  it('UT-LIST-015 想定内のエラーは WARN ログ', async () => {
    listFolder.mockRejectedValue({
      name: 'AccessDenied',
      $metadata: { requestId: 'REQ-TEST-001' },
    });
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
    listFolder.mockRejectedValue({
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
    listFolder.mockRejectedValue('string error');
    await st().fetch('initial');
    expect(st().error?.type).toBe('UNKNOWN');
    expect(st().error?.code).toBe('Unknown');
    const ctx = (logger.error as jest.Mock).mock.calls[0][1] as Record<string, unknown>;
    expect(ctx.awsRequestId).toBeNull();
  });

  it('UT-LIST-018 成功時の DEBUG ログ（件数と opId）', async () => {
    listFolder.mockResolvedValue([itemA, itemB, file('c.txt')]);
    await st().fetch('initial');
    expect(logger.debug).toHaveBeenCalledTimes(1);
    expect(logger.debug).toHaveBeenCalledWith(expect.any(String), {
      opId: 'op-1',
      event: 'list.fetched',
      count: 3,
    });
  });

  it('UT-LIST-019 操作ごとに新しい opId を採番', async () => {
    listFolder.mockResolvedValue([]);
    await st().fetch('initial');
    await st().fetch('refresh');
    expect(randomUUID).toHaveBeenCalledTimes(2);
    const ids = (logger.debug as jest.Mock).mock.calls.map((c) => (c[1] as { opId: string }).opId);
    expect(ids).toEqual(['op-1', 'op-2']);
  });

  it('UT-LIST-020 エラーからの再試行で loading → success', async () => {
    listFolder.mockRejectedValueOnce({ name: 'AccessDenied' });
    await st().fetch('initial');
    expect(st().status).toBe('error');
    expect(st().error).not.toBeNull();

    const d = deferred<FileItem[]>();
    listFolder.mockReturnValueOnce(d.promise);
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
    listFolder.mockResolvedValue([itemA]);
    await st().fetch('initial');
    expect(st().status).toBe('success');
    expect(st().error).toBeNull();
  });

  it('UT-LIST-022 古い成功結果は破棄される（後発の要求が先に完了）', async () => {
    const dA = deferred<FileItem[]>();
    const dB = deferred<FileItem[]>();
    listFolder.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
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
    listFolder.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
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
    listFolder.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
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
    listFolder.mockReturnValueOnce(dA.promise);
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
    listFolder.mockResolvedValue([itemA]);
    await st().fetch('initial');
    await st().fetch('initial');
    __resetRequestSeq();
    await st().fetch('initial');
    expect(st().status).toBe('success');
  });

  it('UT-LIST-027 失敗時の再接続判定は失敗時のみ', async () => {
    listFolder.mockResolvedValue([itemA]);
    await st().fetch('initial');
    expect(isConnectedMock).toHaveBeenCalledTimes(0);
  });

  it('UT-LIST-028 古い要求の失敗でも接続確認中に新しい要求が完了した場合は破棄される', async () => {
    const conn = deferred<boolean>();
    const dB = deferred<FileItem[]>();
    isConnectedMock.mockReturnValue(conn.promise);
    listFolder.mockRejectedValueOnce({ name: 'Foo' }).mockReturnValueOnce(dB.promise);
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

describe('useFileListStore.goTo / goUp / resetToRoot', () => {
  const bucketRef = { bucketName: 'guest-bucket', region: 'ap-northeast-1' };

  it('UT-LIST-029 現在のフォルダ内の取得は prefix を listFolder に渡す', async () => {
    useFileListStore.setState({ prefix: 'docs/sub/' });
    listFolder.mockResolvedValue([]);
    await st().fetch('initial');
    await st().fetch('refresh');
    expect(listFolder).toHaveBeenCalledTimes(2);
    expect(listFolder).toHaveBeenNthCalledWith(1, bucketRef, 'docs/sub/');
    expect(listFolder).toHaveBeenNthCalledWith(2, bucketRef, 'docs/sub/');
    expect(st().prefix).toBe('docs/sub/');
  });

  it.each([
    ['guest', 'guest-bucket'],
    ['signedIn', 'user-bucket'],
  ] as const)('UT-LIST-030 fetch で bucketName が設定される (%s)', async (auth, expected) => {
    useAuthStore.setState({ status: auth });
    const d = deferred<ListEntry[]>();
    listFolder.mockReturnValue(d.promise);
    const p = st().fetch('initial');
    expect(st().bucketName).toBe(expected);
    d.resolve([]);
    await p;
    expect(st().bucketName).toBe(expected);

    listFolder.mockRejectedValue({ name: 'AccessDenied' });
    useFileListStore.setState({ bucketName: null });
    await st().fetch('initial');
    expect(st().status).toBe('error');
    expect(st().bucketName).toBe(expected);
  });

  it('UT-LIST-031 バケット未設定では bucketName が null になる', async () => {
    useFileListStore.setState({ bucketName: 'guest-bucket' });
    useSettingsStore.setState({ guestBucket: '' });
    await st().fetch('initial');
    expect(st().status).toBe('bucketNotSet');
    expect(st().bucketName).toBeNull();
  });

  it('UT-LIST-032 goTo は prefix を更新し一覧を消して取得する', async () => {
    useFileListStore.setState({ prefix: '', status: 'success', items: [itemA, itemB] });
    const d = deferred<ListEntry[]>();
    listFolder.mockReturnValue(d.promise);
    const p = st().goTo('docs/');
    expect(st().prefix).toBe('docs/');
    expect(st().items).toEqual([]);
    expect(st().status).toBe('loading');
    expect(st().error).toBeNull();
    expect(listFolder).toHaveBeenCalledTimes(1);
    expect(listFolder).toHaveBeenCalledWith(bucketRef, 'docs/');
    d.resolve([entryX]);
    await p;
    expect(st().status).toBe('success');
    expect(st().items).toEqual([entryX]);
  });

  it('UT-LIST-033 goTo は日本語・深い階層でもそのまま渡す', async () => {
    listFolder.mockResolvedValue([]);
    await st().goTo('資料/報告 書(1)/2026/');
    expect(st().prefix).toBe('資料/報告 書(1)/2026/');
    expect(listFolder).toHaveBeenCalledWith(bucketRef, '資料/報告 書(1)/2026/');
  });

  it('UT-LIST-034 goTo 先の取得失敗', async () => {
    isConnectedMock.mockResolvedValue(true);
    listFolder.mockRejectedValueOnce({ name: 'AccessDenied' });
    await st().goTo('docs/');
    expect(st().status).toBe('error');
    expect(st().prefix).toBe('docs/');
    expect(st().items).toEqual([]);
    expect(st().error?.type).toBe('ACCESS_DENIED');

    listFolder.mockResolvedValueOnce([itemA]);
    await st().fetch('initial');
    expect(listFolder).toHaveBeenCalledTimes(2);
    expect(listFolder).toHaveBeenLastCalledWith(bucketRef, 'docs/');
    expect(st().status).toBe('success');
  });

  it('UT-LIST-035 goUp は親フォルダへ移動して取得する', async () => {
    useFileListStore.setState({ prefix: 'a/b/' });
    listFolder.mockResolvedValue([]);
    await st().goUp();
    expect(st().prefix).toBe('a/');
    expect(listFolder).toHaveBeenLastCalledWith(bucketRef, 'a/');
    await st().goUp();
    expect(st().prefix).toBe('');
    expect(listFolder).toHaveBeenLastCalledWith(bucketRef, '');
  });

  it('UT-LIST-036 ルートでの goUp は何もしない', async () => {
    useFileListStore.setState({ prefix: '', status: 'success', items: [itemA] });
    await st().goUp();
    expect(st().prefix).toBe('');
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemA]);
    expect(listFolder).not.toHaveBeenCalled();
    expect(randomUUID).not.toHaveBeenCalled();
  });

  it('UT-LIST-037 resetToRoot は prefix だけをルートに戻す', () => {
    useFileListStore.setState({
      prefix: 'a/b/',
      status: 'success',
      items: [itemA],
      bucketName: 'guest-bucket',
    });
    st().resetToRoot();
    expect(st().prefix).toBe('');
    expect(listFolder).not.toHaveBeenCalled();
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemA]);
    expect(st().bucketName).toBe('guest-bucket');
    st().resetToRoot();
    expect(st().prefix).toBe('');
  });

  it('UT-LIST-038 resetToRoot → fetch で新しいバケットのルートを取得する', async () => {
    useFileListStore.setState({ prefix: 'a/b/' });
    useAuthStore.setState({ status: 'signedIn' });
    listFolder.mockResolvedValue([]);
    st().resetToRoot();
    await st().fetch('initial');
    expect(listFolder).toHaveBeenCalledWith(
      { bucketName: 'user-bucket', region: 'ap-northeast-1' },
      '',
    );
  });

  it('UT-LIST-039 goTo 中の古いフォルダの取得結果は破棄される', async () => {
    // B が先に完了する順
    const dA = deferred<ListEntry[]>();
    const dB = deferred<ListEntry[]>();
    listFolder.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
    const pA = st().goTo('a/');
    const pB = st().goTo('b/');
    dB.resolve([itemB]);
    dA.resolve([itemA]);
    await Promise.all([pA, pB]);
    expect(st().prefix).toBe('b/');
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemB]);
  });

  it('UT-LIST-039 goTo 中の古いフォルダの取得結果は破棄される（A が先に完了）', async () => {
    const dA = deferred<ListEntry[]>();
    const dB = deferred<ListEntry[]>();
    listFolder.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
    const pA = st().goTo('a/');
    const pB = st().goTo('b/');
    dA.resolve([itemA]);
    await pA;
    expect(st().items).toEqual([]);
    expect(st().status).toBe('loading');
    dB.resolve([itemB]);
    await pB;
    expect(st().prefix).toBe('b/');
    expect(st().items).toEqual([itemB]);
  });

  it('UT-LIST-040 goTo 中の古いフォルダの取得失敗は破棄される', async () => {
    const dA = deferred<ListEntry[]>();
    const dB = deferred<ListEntry[]>();
    listFolder.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
    const pA = st().goTo('a/');
    const pB = st().goTo('b/');
    dB.resolve([itemB]);
    await pB;
    dA.reject({ name: 'AccessDenied' });
    await pA;
    expect(st().prefix).toBe('b/');
    expect(st().status).toBe('success');
    expect(st().items).toEqual([itemB]);
    expect(st().error).toBeNull();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('UT-LIST-041 goUp 中の取得も最新のみ反映される', async () => {
    useFileListStore.setState({ prefix: 'a/b/' });
    const dA = deferred<ListEntry[]>();
    const dB = deferred<ListEntry[]>();
    listFolder.mockReturnValueOnce(dA.promise).mockReturnValueOnce(dB.promise);
    const pA = st().goUp();
    const pB = st().goUp();
    dB.resolve([itemB]);
    await pB;
    dA.resolve([itemA]);
    await pA;
    expect(st().prefix).toBe('');
    expect(st().items).toEqual([itemB]);
    expect(st().status).toBe('success');
  });
});
