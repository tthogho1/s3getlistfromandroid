// 結合テスト: 一覧取得時のエラー表示（ERR）。docs/tests/integration/foundation-and-file-list.md
import {
  awsError,
  captureConsole,
  inputValue,
  launchApp,
  mocks,
  press,
  pullToRefresh,
  rowNames,
  s3Item,
  seedSettings,
} from '@/test/integration';

const SETTINGS = { guestBucket: 'bucket-a-test', userBucket: 'bucket-u-test' };
const accessDenied = () => awsError('AccessDenied', { $metadata: { httpStatusCode: 403 } });

describe('ERR 一覧のエラー表示（classifyError ↔ 画面）', () => {
  beforeEach(() => {
    seedSettings(SETTINGS);
  });

  it('IT-ERR-001 NetInfo 未接続の失敗は NETWORK と表示され、再試行で回復する', async () => {
    captureConsole();
    mocks.netInfoFetch.mockResolvedValue({ isConnected: false });
    mocks.list
      .mockRejectedValueOnce(awsError('NetworkError'))
      .mockResolvedValueOnce({ items: [s3Item('back.txt')] });

    const app = await launchApp();

    expect(await app.screen.findByText('ネットワークに接続できません')).toBeTruthy();
    expect(app.screen.getByText('再試行')).toBeTruthy();
    expect(app.screen.queryByText('バケット設定へ')).toBeNull();

    // 接続を戻して再試行。loading を経て success になる
    mocks.netInfoFetch.mockResolvedValue({ isConnected: true });
    const seen: string[] = [];
    const unsubscribe = app.useFileListStore.subscribe((s) => seen.push(s.status));
    await press(app, 'list-state-retry');
    await app.screen.findByText('back.txt');
    unsubscribe();

    expect(seen).toContain('loading');
    expect(seen[seen.length - 1]).toBe('success');
    expect(app.useFileListStore.getState().status).toBe('success');
    expect(app.screen.queryByText('ネットワークに接続できません')).toBeNull();
  });

  it('IT-ERR-002 接続中でも Network request failed の例外は NETWORK と表示される', async () => {
    captureConsole();
    mocks.list.mockRejectedValue(new Error('Network request failed'));

    const app = await launchApp();

    expect(await app.screen.findByText('ネットワークに接続できません')).toBeTruthy();
    expect(app.screen.getByText('再試行')).toBeTruthy();
  });

  it('IT-ERR-003 403 は ACCESS_DENIED と表示され、設定導線から保存済みの値入りの設定画面へ進める', async () => {
    captureConsole();
    mocks.list.mockRejectedValue(accessDenied());

    const app = await launchApp();

    expect(
      await app.screen.findByText(
        'この操作は許可されていません。バケット名が正しいか確認してください',
      ),
    ).toBeTruthy();
    expect(app.screen.getByText('再試行')).toBeTruthy();
    expect(app.screen.getByText('バケット設定へ')).toBeTruthy();

    await press(app, 'list-state-settings');
    await app.screen.findByTestId('settings-save');
    expect(inputValue(app, 'settings-guest-input')).toBe('bucket-a-test');
    expect(inputValue(app, 'settings-user-input')).toBe('bucket-u-test');
  });

  it('IT-ERR-004 NoSuchBucket は BUCKET_NOT_FOUND と表示され、設定導線が出る', async () => {
    captureConsole();
    mocks.list.mockRejectedValue(awsError('NoSuchBucket'));

    const app = await launchApp();

    expect(await app.screen.findByText('バケットが見つかりません')).toBeTruthy();
    expect(app.screen.getByText('再試行')).toBeTruthy();
    expect(app.screen.getByText('バケット設定へ')).toBeTruthy();
  });

  it('IT-ERR-005 分類できない例外は、例外名をコードとして表示し、ERROR ログが 1 件出る', async () => {
    const out = captureConsole();
    mocks.list.mockRejectedValue(awsError('SlowDown'));

    const app = await launchApp();

    expect(await app.screen.findByText('エラーが発生しました（SlowDown）')).toBeTruthy();
    expect(app.screen.getByText('再試行')).toBeTruthy();
    expect(app.screen.queryByText('バケット設定へ')).toBeNull();

    const errorLogs = out.lines.error
      .map((l) => {
        try {
          return JSON.parse(l) as { level?: string; event?: string };
        } catch {
          return null;
        }
      })
      .filter((r) => r?.level === 'ERROR');
    expect(errorLogs).toHaveLength(1);
    expect(errorLogs[0]?.event).toBe('list.failed');
  });

  it('IT-ERR-006 再取得が失敗したとき、古い一覧を残さずエラー表示になる', async () => {
    captureConsole();
    mocks.list
      .mockResolvedValueOnce({ items: [s3Item('one.txt'), s3Item('two.txt')] })
      .mockRejectedValueOnce(accessDenied());

    const app = await launchApp();
    await app.screen.findByText('one.txt');
    expect(rowNames(app)).toHaveLength(2);

    await pullToRefresh(app);

    expect(
      await app.screen.findByText(
        'この操作は許可されていません。バケット名が正しいか確認してください',
      ),
    ).toBeTruthy();
    expect(rowNames(app)).toEqual([]);
    expect(app.screen.queryByText('one.txt')).toBeNull();
    expect(app.useFileListStore.getState().items).toEqual([]);
  });

  it('IT-ERR-007 認証初期化でネットワーク不達でも、ゲストで起動して NETWORK と表示し、復旧後に再試行できる', async () => {
    captureConsole();
    mocks.fetchAuthSession.mockRejectedValue(awsError('NetworkError'));
    mocks.list.mockRejectedValueOnce(awsError('NetworkError'));

    const app = await launchApp();

    expect(await app.screen.findByText('ネットワークに接続できません')).toBeTruthy();
    expect(app.useAuthStore.getState().status).toBe('guest');
    expect(mocks.hideSplash).toHaveBeenCalledTimes(1);

    // 復旧させて再試行
    mocks.fetchAuthSession.mockResolvedValue({});
    mocks.list.mockResolvedValue({ items: [s3Item('recovered.txt')] });
    await press(app, 'list-state-retry');
    expect(await app.screen.findByText('recovered.txt')).toBeTruthy();
  });

  it('IT-ERR-008 エラーログにトークン・資格情報・署名付き URL を出さない（production / development 相当）', async () => {
    const secrets = [
      'AKIAIOSFODNN7EXAMPLE',
      'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      'FwoGZXIvYXdzEXAMPLESESSIONTOKEN',
      'eyJhbGciOiJIUzI1NiJ9.EXAMPLEIDTOKEN.signature',
      'X-Amz-Signature=0123456789abcdef',
    ];
    const signedUrl = `https://bucket-a-test.s3.amazonaws.com/files/a.txt?X-Amz-Credential=cred&${secrets[4]}`;
    // 例外のメッセージ（stack にも入る）とプロパティの両方に機密文字列を含める
    const makeError = () =>
      Object.assign(
        new Error(
          `failed accessKeyId=${secrets[0]} secretAccessKey=${secrets[1]} sessionToken=${secrets[2]} idToken=${secrets[3]} url=${signedUrl}`,
        ),
        {
          name: 'SlowDown',
          accessKeyId: secrets[0],
          secretAccessKey: secrets[1],
          sessionToken: secrets[2],
          idToken: secrets[3],
          url: signedUrl,
          credentials: { accessKeyId: secrets[0], secretAccessKey: secrets[1] },
        },
      );

    for (const level of ['WARN', 'DEBUG'] as const) {
      const out = captureConsole();
      mocks.list.mockReset();
      mocks.list.mockRejectedValue(makeError());

      const app = await launchApp({ logLevel: level });
      await app.screen.findByText('エラーが発生しました（SlowDown）');

      // production 相当では console.log が出ない
      if (level === 'WARN') expect(out.lines.log).toEqual([]);

      // いずれの環境でも機密文字列が出力に含まれない
      const joined = out.all().join('\n');
      for (const s of secrets) {
        expect(joined).not.toContain(s);
      }

      // ERROR ログは JSON 1 行で、エラー種別とコードを含む
      const errorLine = out.lines.error.find((l) => l.includes('"level":"ERROR"'));
      expect(errorLine).toBeDefined();
      expect(errorLine).not.toContain('\n');
      const parsed = JSON.parse(errorLine ?? '{}') as Record<string, unknown>;
      expect(parsed.errorType).toBe('UNKNOWN');
      expect(parsed.errorCode).toBe('SlowDown');

      await app.unmount();
      jest.restoreAllMocks();
    }
  });
});
