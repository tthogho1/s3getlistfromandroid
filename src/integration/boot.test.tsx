// 結合テスト: 起動（BOOT）。docs/tests/integration/foundation-and-file-list.md
import { PLACEHOLDER_BUCKET } from '@/config/constants';
import { LABELS } from '@/constants/messages';
import {
  awsError,
  captureConsole,
  deferred,
  launchApp,
  listArgs,
  listBuckets,
  mocks,
  rowNames,
  s3Item,
  seedRawSettings,
  seedSettings,
  setEnv,
} from '@/test/integration';

const SETTINGS = { guestBucket: 'bucket-a-test', userBucket: 'bucket-u-test' };

describe('BOOT 起動（_layout ↔ ストア ↔ サービス）', () => {
  it('IT-BOOT-001 ゲスト起動で、設定読み込み・認証初期化・スプラッシュ解除・一覧取得がつながる', async () => {
    seedSettings(SETTINGS);
    mocks.list.mockResolvedValue({
      items: [s3Item('a.txt'), s3Item('b.txt'), s3Item('c.txt')],
    });

    const app = await launchApp();
    await app.screen.findByText('a.txt');

    // Amplify.configure は 1 回だけ。Storage の既定バケットは仮の名前
    expect(mocks.configure).toHaveBeenCalledTimes(1);
    expect(mocks.configure.mock.calls[0]?.[0].Storage.S3.bucket).toBe(PLACEHOLDER_BUCKET);

    expect(app.useAuthStore.getState().status).toBe('guest');
    expect(app.useSettingsStore.getState()).toMatchObject(SETTINGS);

    // スプラッシュ解除は、設定読み込みと認証初期化の両方の後に 1 回
    expect(mocks.hideSplash).toHaveBeenCalledTimes(1);
    const hideOrder = mocks.hideSplash.mock.invocationCallOrder[0] ?? 0;
    expect(mocks.asyncGetItem.mock.invocationCallOrder[0]).toBeLessThan(hideOrder);
    expect(mocks.fetchAuthSession.mock.invocationCallOrder[0]).toBeLessThan(hideOrder);

    // 一覧取得はゲスト用バケットで 1 回
    expect(mocks.list).toHaveBeenCalledTimes(1);
    expect(listBuckets()).toEqual(['bucket-a-test']);
    expect(listArgs()[0]?.path).toBe('');

    expect(app.screen.getByText(LABELS.badgeGuest)).toBeTruthy();
    expect(rowNames(app)).toHaveLength(3);
    expect(app.screen.getByText('b.txt')).toBeTruthy();
    expect(app.screen.getByText('c.txt')).toBeTruthy();
  });

  it('IT-BOOT-002 保存済みトークンありで起動すると、ログイン中と判定しログインユーザー用バケットを使う', async () => {
    seedSettings(SETTINGS);
    mocks.fetchAuthSession.mockResolvedValue({
      tokens: { idToken: { payload: { email: 'user@example.com' } } },
    });
    mocks.list.mockResolvedValue({ items: [s3Item('u.txt')] });

    const app = await launchApp();
    await app.screen.findByText('u.txt');

    expect(app.useAuthStore.getState()).toMatchObject({
      status: 'signedIn',
      email: 'user@example.com',
    });
    expect(listBuckets()).toEqual(['bucket-u-test']);
    expect(listBuckets()).not.toContain('bucket-a-test');
    expect(app.screen.getByText(LABELS.badgeSignedIn)).toBeTruthy();
  });

  it('IT-BOOT-003 認証初期化が失敗してもゲストで起動し、Error Boundary が出ない', async () => {
    seedSettings(SETTINGS);
    captureConsole();
    mocks.fetchAuthSession.mockRejectedValue(awsError('NotAuthorizedException'));
    mocks.list.mockResolvedValue({ items: [s3Item('g.txt')] });

    const app = await launchApp();
    await app.screen.findByText('g.txt');

    expect(app.useAuthStore.getState().status).toBe('guest');
    expect(listBuckets()).toEqual(['bucket-a-test']);
    expect(app.screen.queryByText(LABELS.fatalTitle)).toBeNull();
  });

  it('IT-BOOT-004 環境変数が不足していると起動処理に進まず、不足分の名前を表示する', async () => {
    captureConsole();
    setEnv({ EXPO_PUBLIC_IDENTITY_POOL_ID: undefined });

    const app = await launchApp();
    expect(
      await app.screen.findByText('設定が不足しています（EXPO_PUBLIC_IDENTITY_POOL_ID）'),
    ).toBeTruthy();
    expect(mocks.configure).not.toHaveBeenCalled();
    expect(mocks.fetchAuthSession).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();

    // 2 件欠落の入力: 不足分の名前がすべて含まれる
    await app.unmount();
    setEnv({ EXPO_PUBLIC_IDENTITY_POOL_ID: undefined, EXPO_PUBLIC_OAUTH_DOMAIN: undefined });
    const app2 = await launchApp();
    expect(
      await app2.screen.findByText(
        '設定が不足しています（EXPO_PUBLIC_IDENTITY_POOL_ID, EXPO_PUBLIC_OAUTH_DOMAIN）',
      ),
    ).toBeTruthy();
    expect(mocks.configure).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it('IT-BOOT-005 保存済み設定が不正でも、空にフォールバックして未設定表示で起動する', async () => {
    captureConsole();
    const patterns: { name: string; seed: () => void }[] = [
      { name: '(a) キー未保存', seed: () => undefined },
      { name: '(b) 壊れた JSON', seed: () => seedRawSettings('{not json') },
      { name: '(c) 型違い', seed: () => seedRawSettings('{"guestBucket":123}') },
    ];

    for (const p of patterns) {
      mocks.list.mockClear();
      p.seed();
      const app = await launchApp();

      expect(await app.screen.findByText('バケット名を設定してください')).toBeTruthy();
      expect(app.screen.getByText('バケット設定へ')).toBeTruthy();
      expect(app.useSettingsStore.getState().guestBucket).toBe('');
      expect(app.useSettingsStore.getState().userBucket).toBe('');
      expect(mocks.list).not.toHaveBeenCalled();

      await app.unmount();
      mocks.asyncGetItem.mockClear();
    }
  });

  it('IT-BOOT-006 認証初期化が終わるまでスプラッシュを維持し、一覧取得を待つ', async () => {
    seedSettings(SETTINGS);
    const auth = deferred<unknown>();
    mocks.fetchAuthSession.mockReturnValue(auth.promise);
    mocks.list.mockResolvedValue({ items: [s3Item('late.txt')] });

    const app = await launchApp();

    // 手順 2: 保留中は、スプラッシュ解除も一覧取得も行われない
    expect(mocks.fetchAuthSession).toHaveBeenCalled();
    expect(mocks.hideSplash).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();

    // 手順 3-4: 解決すると、それぞれ 1 回だけ
    await app.rtl.act(async () => {
      auth.resolve({});
    });
    await app.screen.findByText('late.txt');
    expect(app.useAuthStore.getState().status).toBe('guest');
    expect(mocks.hideSplash).toHaveBeenCalledTimes(1);
    expect(mocks.list).toHaveBeenCalledTimes(1);
    expect(listArgs()[0]?.options.bucket.bucketName).toBe('bucket-a-test');
  });
});
