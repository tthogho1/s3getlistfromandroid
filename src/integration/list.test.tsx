// 結合テスト: 一覧表示（LIST）。docs/tests/integration/foundation-and-file-list.md
import {
  deferred,
  fillSettings,
  launchApp,
  listArgs,
  listBuckets,
  mocks,
  openSettingsViaMenu,
  press,
  pressSave,
  pullToRefresh,
  entryNames,
  rowNames,
  s3Item,
  seedSettings,
  awsError,
  goBack,
  captureConsole,
  emitAppState,
} from '@/test/integration';

const SETTINGS = { guestBucket: 'bucket-a-test', userBucket: 'bucket-u-test' };

describe('LIST 一覧画面 ↔ fileListStore ↔ s3Service ↔ Amplify Storage', () => {
  beforeEach(() => {
    seedSettings(SETTINGS);
  });

  it('IT-LIST-001 list の戻り値が、フォルダ行・フォルダキー除外・更新日時の降順を経て行になる', async () => {
    mocks.list.mockResolvedValue({
      items: [
        s3Item('b.txt', { size: 2048, lastModified: new Date(2024, 0, 2, 3, 4) }),
        s3Item('a.pdf', { size: 1536, lastModified: new Date(2025, 5, 7, 8, 9) }),
      ],
      excludedSubpaths: ['sub/', 'emptydir/'],
    });

    const app = await launchApp();
    await app.screen.findByText('a.pdf');

    // フォルダ（名前の昇順）→ ファイル（更新日時の降順）
    expect(entryNames(app)).toEqual(['emptydir', 'sub', 'a.pdf', 'b.txt']);
    expect(app.screen.getByTestId('list-folder-emptydir')).toBeTruthy();
    expect(app.screen.getByTestId('list-folder-sub')).toBeTruthy();
    // フォルダ行の表示名に末尾の / が含まれない。フォルダ内のファイルはルートに出ない
    expect(app.screen.queryByText('emptydir/')).toBeNull();
    expect(app.screen.queryByText('sub/')).toBeNull();
    expect(app.screen.queryByText('sub/c.txt')).toBeNull();
    expect(app.screen.getByText('2025/06/07 08:09')).toBeTruthy();
    expect(app.screen.getByText('2024/01/02 03:04')).toBeTruthy();
    expect(app.screen.getByText('1.5 KB')).toBeTruthy();
    expect(app.screen.getByText('2.0 KB')).toBeTruthy();
    expect(app.screen.queryByRole('progressbar')).toBeNull();
  });

  it('IT-LIST-002 取得のたびに path・listAll・bucket（名前とリージョン）を組み立てる', async () => {
    const app = await launchApp();
    await app.screen.findByTestId('list-flatlist');

    // 設定画面でゲスト用を変更して保存 → 一覧へ戻って再取得
    await openSettingsViaMenu(app);
    await fillSettings(app, { guest: 'bucket-b-test' });
    await pressSave(app);
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
    await app.screen.findByTestId('list-flatlist');

    // プル・トゥ・リフレッシュ
    await pullToRefresh(app);
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(3));

    const calls = listArgs();
    for (const c of calls) {
      expect(c.path).toBe('');
      expect(c.options.subpathStrategy).toEqual({ strategy: 'exclude' });
      expect(c.options.listAll).toBe(true);
      expect(c.options.bucket.region).toBe('ap-northeast-1');
      expect(c.options.bucket.bucketName).not.toBe('s3access-placeholder');
    }
    expect(listBuckets()).toEqual(['bucket-a-test', 'bucket-b-test', 'bucket-b-test']);
  });

  it('IT-LIST-003 取得成功かつ 0 件のとき「ファイルがありません」を表示する', async () => {
    // 1. 空配列
    mocks.list.mockResolvedValue({ items: [], excludedSubpaths: [] });
    const app1 = await launchApp();
    expect(await app1.screen.findByText('ファイルがありません')).toBeTruthy();
    expect(app1.screen.queryByText('再試行')).toBeNull();
    expect(app1.useFileListStore.getState().status).toBe('success');
    await app1.unmount();

    // 2. 現在のフォルダ自身を表す末尾 / のキーのみ（excludedSubpaths は空）
    mocks.list.mockResolvedValue({ items: [s3Item('x/')], excludedSubpaths: [] });
    const app2 = await launchApp();
    expect(await app2.screen.findByText('ファイルがありません')).toBeTruthy();
    expect(app2.screen.queryByText('再試行')).toBeNull();
    expect(app2.screen.queryByTestId('list-state-retry')).toBeNull();
    expect(app2.useFileListStore.getState().status).toBe('success');
  });

  it('IT-LIST-004 使用するバケット名が空のときは S3 を呼ばず、未設定表示から設定画面へ進める', async () => {
    seedSettings({ guestBucket: '', userBucket: 'bucket-u-test' });

    const app = await launchApp();

    expect(await app.screen.findByText('バケット名を設定してください')).toBeTruthy();
    expect(app.screen.getByText('バケット設定へ')).toBeTruthy();
    expect(mocks.list).not.toHaveBeenCalled();
    expect(app.useFileListStore.getState().status).toBe('bucketNotSet');

    await press(app, 'list-state-settings');
    expect(await app.screen.findByTestId('settings-save')).toBeTruthy();
    expect(app.routerMock.currentPath()).toBe('/settings');
  });

  it('IT-LIST-005 全件取得したうえで、初回は 50 件だけ描画し、スクロールで追加描画する', async () => {
    const base = new Date(2025, 0, 1, 0, 0, 0).getTime();
    const items = Array.from({ length: 120 }, (_, i) =>
      s3Item(`f${String(i + 1).padStart(3, '0')}.txt`, {
        lastModified: new Date(base + i * 60000),
      }),
    );
    mocks.list.mockResolvedValue({ items });

    const app = await launchApp();
    await app.screen.findByText('f120.txt');

    // 手順 2: 描画は 50 件で、先頭は最新の更新日時
    expect(rowNames(app)).toHaveLength(50);
    expect(rowNames(app)[0]).toBe('f120.txt');

    // 手順 3-4: 末尾付近までスクロールすると行が増え、最終的に 120 件まで描画できる
    await app.user.scrollTo(await app.screen.findByTestId('list-flatlist'), {
      y: 8000,
      contentSize: { width: 360, height: 120 * 72 },
      layoutMeasurement: { width: 360, height: 640 },
    });
    await app.rtl.waitFor(() => expect(rowNames(app).length).toBeGreaterThan(50), {
      timeout: 3000,
    });
    await app.rtl.waitFor(() => expect(rowNames(app)).toHaveLength(120), { timeout: 3000 });

    // 追加描画のための再取得はしない
    expect(mocks.list).toHaveBeenCalledTimes(1);
  });

  it('IT-LIST-006 プル操作で refreshing になり、既存の一覧を保ったまま再取得して更新する', async () => {
    const second = deferred<{ items: ReturnType<typeof s3Item>[] }>();
    mocks.list
      .mockResolvedValueOnce({ items: [s3Item('one.txt'), s3Item('two.txt')] })
      .mockReturnValueOnce(second.promise);

    const app = await launchApp();
    await app.screen.findByText('one.txt');
    expect(rowNames(app)).toHaveLength(2);

    await pullToRefresh(app);
    await app.rtl.waitFor(() => expect(app.useFileListStore.getState().status).toBe('refreshing'));

    // 保留中: 既存の 2 行が残り、全画面の読み込み表示にならない
    expect(rowNames(app)).toEqual(['one.txt', 'two.txt']);
    expect(app.screen.getByTestId('list-flatlist')).toBeTruthy();
    expect(app.screen.queryByRole('progressbar')).toBeNull();

    await app.rtl.act(async () => {
      second.resolve({ items: [s3Item('one.txt'), s3Item('two.txt'), s3Item('three.txt')] });
    });
    await app.screen.findByText('three.txt');
    expect(rowNames(app)).toHaveLength(3);
    expect(app.useFileListStore.getState().status).toBe('success');
  });

  it('IT-LIST-007 一覧が自分で再取得するのは認証状態が変わったときだけ（フォーカス・復帰では取得しない）', async () => {
    mocks.list.mockResolvedValue({ items: [s3Item('x.txt')] });
    const app = await launchApp();
    await app.screen.findByText('x.txt');
    const initial = mocks.list.mock.calls.length;
    expect(initial).toBe(1);

    // 設定画面へ遷移し、保存せず戻る
    await openSettingsViaMenu(app);
    await goBack(app);
    await app.screen.findByText('x.txt');
    expect(mocks.list).toHaveBeenCalledTimes(initial);

    // AppState: background -> active（アプリは購読していないので、何も起きないことを確認する）
    await emitAppState(app, 'background');
    await emitAppState(app, 'active');
    expect(mocks.list).toHaveBeenCalledTimes(initial);

    // authStore の status を signedIn に変更すると 1 回だけ増え、取得先は userBucket
    await app.rtl.act(() => {
      app.useAuthStore.setState({ status: 'signedIn', email: 'user@example.com' });
    });
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(initial + 1));
    expect(listBuckets()).toEqual(['bucket-a-test', 'bucket-u-test']);
  });

  it('IT-LIST-008 取得中に設定が変わって再取得が走ったとき、古い取得結果を画面に反映しない', async () => {
    const run = async (settle: 'resolve' | 'reject') => {
      mocks.list.mockReset();
      seedSettings(SETTINGS);
      const first = deferred<{ items: ReturnType<typeof s3Item>[] }>();
      mocks.list.mockReturnValueOnce(first.promise).mockResolvedValueOnce({
        items: [s3Item('b-only.txt')],
      });

      const app = await launchApp();
      await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(1));

      // 1 回目が保留のまま、guestBucket を保存する（再取得が走る）
      await openSettingsViaMenu(app);
      await fillSettings(app, { guest: 'bucket-b-test' });
      await pressSave(app);
      expect(await app.screen.findByText('b-only.txt')).toBeTruthy();
      expect(listBuckets()).toEqual(['bucket-a-test', 'bucket-b-test']);

      // 保留していた 1 回目を解決（または失敗）させる
      await app.rtl.act(async () => {
        if (settle === 'resolve') first.resolve({ items: [s3Item('a-only.txt')] });
        else first.reject(awsError('AccessDenied', { $metadata: { httpStatusCode: 403 } }));
      });
      await app.rtl.act(async () => {
        await Promise.resolve();
      });

      expect(rowNames(app)).toEqual(['b-only.txt']);
      expect(app.screen.queryByText('a-only.txt')).toBeNull();
      expect(app.useFileListStore.getState().status).toBe('success');
      expect(app.screen.queryByText('再試行')).toBeNull();
      await app.unmount();
    };

    captureConsole();
    await run('resolve');
    await run('reject'); // 古い要求がエラーで終わってもエラー表示に切り替わらない
  });

  it('IT-LIST-009 日時（日付またぐ変換）・サイズ・日本語名を欠落なく表示する', async () => {
    const lastModified = new Date('2025-12-31T15:30:00Z'); // Asia/Tokyo で 2026/01/01 00:30
    const longName = `長い名前${'あいうえお'.repeat(40)}.txt`;
    mocks.list.mockResolvedValue({
      items: [
        s3Item('日本語 ファイル.txt', { size: 0, lastModified }),
        s3Item('sym bol (1)&=+.txt', { size: 1023, lastModified }),
        s3Item('kb.bin', { size: 1024, lastModified }),
        s3Item(longName, { size: 1572864, lastModified }),
      ],
    });

    const app = await launchApp();
    await app.screen.findByText('日本語 ファイル.txt');

    expect(app.screen.getAllByText('2026/01/01 00:30')).toHaveLength(4);
    expect(app.screen.getByText('0 B')).toBeTruthy();
    expect(app.screen.getByText('1023 B')).toBeTruthy();
    expect(app.screen.getByText('1.0 KB')).toBeTruthy();
    expect(app.screen.getByText('1.5 MB')).toBeTruthy();
    expect(app.screen.getByText('sym bol (1)&=+.txt')).toBeTruthy();
    // 長い名前は 1 行で省略表示
    expect(app.screen.getByText(longName).props.numberOfLines).toBe(1);
  });
});
