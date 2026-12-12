// 結合テスト: フォルダ閲覧（NAV）。docs/tests/integration/folder-browsing.md
// IT-AWS-*（maestro / manual）はコード化の対象外。
import { msg } from '@/constants/messages';
import {
  type App,
  awsError,
  backHandlerCount,
  captureConsole,
  deferred,
  emitAppState,
  entryNames,
  type FolderResponse,
  fillSettings,
  goBack,
  launchApp,
  listArgs,
  type ListTree,
  mockListTree,
  mocks,
  openFolderRow,
  openSettingsViaMenu,
  press,
  pressHardwareBack,
  pressPathSegment,
  pressSave,
  pullToRefresh,
  s3Item,
  seedSettings,
} from '@/test/integration';

const A = 'bucket-a-test';
const B = 'bucket-b-test';
const U = 'bucket-u-test';
const SETTINGS = { guestBucket: A, userBucket: U };

const at = (y: number, m: number, d: number, h: number, mi: number) => new Date(y, m - 1, d, h, mi);

/** 4 章「jest 用の応答表」。テストごとに作り直す */
function makeTree(): ListTree {
  return {
    [A]: {
      '': {
        items: [
          s3Item('root-new.txt', { lastModified: at(2025, 6, 7, 8, 9) }),
          s3Item('root-old.txt', { lastModified: at(2024, 1, 2, 3, 4) }),
        ],
        excludedSubpaths: ['docs/', 'empty/'],
      },
      'docs/': {
        items: [s3Item('docs/'), s3Item('docs/guide.txt', { lastModified: at(2025, 1, 1, 0, 0) })],
        excludedSubpaths: ['docs/sub/'],
      },
      'docs/sub/': {
        items: [
          s3Item('docs/sub/'),
          s3Item('docs/sub/deep.txt', { lastModified: at(2025, 2, 2, 0, 0) }),
        ],
      },
      'empty/': { items: [s3Item('empty/')] },
    },
    [B]: { '': { items: [s3Item('b-only.txt')] } },
    [U]: { '': { items: [s3Item('u-root.txt')] } },
  };
}

const ROOT_ENTRIES = ['docs', 'empty', 'root-new.txt', 'root-old.txt'];
const DOCS_ENTRIES = ['sub', 'guide.txt'];
const SUB_ENTRIES = ['deep.txt'];

const waitEntries = (app: App, names: string[]) =>
  app.rtl.waitFor(() => expect(entryNames(app)).toEqual(names));

const flush = (app: App) =>
  app.rtl.act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

/** パスバーの要素（先頭から順）が labels と一致し、末尾だけがタップ不可であること */
function expectPathBar(app: App, labels: string[]) {
  const segs = app.screen.queryAllByTestId(/^list-path-segment-\d+$/);
  expect(segs).toHaveLength(labels.length);
  segs.forEach((seg, i) => {
    expect(seg).toHaveTextContent(labels[i] as string);
    if (i === labels.length - 1) expect(seg).toBeDisabled();
    else expect(seg).not.toBeDisabled();
  });
}

const upButton = (app: App) => app.screen.queryByTestId('list-up-button');

/** ルートを表示してから、names のフォルダを順に開く */
async function launchAndEnter(names: string[]): Promise<App> {
  const app = await launchApp();
  await waitEntries(app, ROOT_ENTRIES);
  const expected: Record<string, string[]> = {
    docs: DOCS_ENTRIES,
    sub: SUB_ENTRIES,
    empty: [],
  };
  for (const n of names) {
    await openFolderRow(app, n);
    await waitEntries(app, expected[n] as string[]);
  }
  return app;
}

const forbidden = () => awsError('AccessDenied', { $metadata: { httpStatusCode: 403 } });

describe('NAV フォルダ閲覧 一覧画面 ↔ fileListStore ↔ s3Service ↔ Amplify Storage', () => {
  beforeEach(() => {
    seedSettings(SETTINGS);
    mockListTree(makeTree());
  });

  it('IT-NAV-001 ルート取得の引数（path: ""・subpathStrategy: exclude）', async () => {
    const app = await launchApp();
    await waitEntries(app, ROOT_ENTRIES);

    const calls = listArgs();
    expect(calls).toHaveLength(1);
    const c = calls[0] as (typeof calls)[number];
    expect(c.path).toBe('');
    expect(c.options.listAll).toBe(true);
    expect(c.options.subpathStrategy).toEqual({ strategy: 'exclude' });
    expect(c.options.bucket).toEqual({ bucketName: A, region: 'ap-northeast-1' });
    expect(calls.some((x) => x.path.includes('files/'))).toBe(false);
  });

  it('IT-NAV-002 ルート表示（フォルダ先・ファイル後、自身のキーは非表示、パスバー）', async () => {
    const tree = makeTree();
    // excludedSubpaths は順不同（empty/、docs/）。items にはフォルダ相当のキー（docs/）を 1 件混ぜる
    tree[A]![''] = {
      items: [
        s3Item('root-old.txt', { lastModified: at(2024, 1, 2, 3, 4) }),
        s3Item('docs/'),
        s3Item('root-new.txt', { lastModified: at(2025, 6, 7, 8, 9) }),
      ],
      excludedSubpaths: ['empty/', 'docs/'],
    };
    mockListTree(tree);

    const app = await launchApp();
    await waitEntries(app, ROOT_ENTRIES);

    // 4 行のみ（docs/ がファイル行として重複しない）
    expect(entryNames(app)).toHaveLength(4);
    expect(app.screen.getByTestId('list-folder-docs')).toBeTruthy();
    expect(app.screen.getByTestId('list-folder-empty')).toBeTruthy();
    expect(app.screen.queryByText('docs/')).toBeNull();
    expect(app.screen.queryByTestId('list-row-docs/')).toBeNull();
    // ファイル行の日時とサイズ
    expect(app.screen.getByText('2025/06/07 08:09')).toBeTruthy();
    expect(app.screen.getByText('2024/01/02 03:04')).toBeTruthy();
    expect(app.screen.getAllByText('100 B')).toHaveLength(2);
    // パスバー: バケット名だけ。強調されタップ不可
    expectPathBar(app, [A]);
    expect(app.screen.getByText(A)).toHaveStyle({ fontWeight: 'bold' });
    // 上へボタンなし
    expect(upButton(app)).toBeNull();
  });

  it('IT-NAV-003 フォルダ行のタップで中に入る', async () => {
    const gate = deferred<FolderResponse>();
    let hold = false;
    mockListTree(makeTree(), (path) => (hold && path === 'docs/' ? gate.promise : undefined));

    const app = await launchApp();
    await waitEntries(app, ROOT_ENTRIES);

    hold = true;
    await openFolderRow(app, 'docs');
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
    const second = listArgs()[1] as ReturnType<typeof listArgs>[number];
    expect(second.path).toBe('docs/');
    expect(second.options.subpathStrategy).toEqual({ strategy: 'exclude' });
    expect(second.options.bucket.bucketName).toBe(A);

    // 読み込み表示を経る（ルートの行は消えている）
    expect(app.screen.queryByTestId('list-row-root-new.txt')).toBeNull();
    expect(app.screen.queryByTestId('list-flatlist')).toBeNull();

    await app.rtl.act(async () => {
      gate.resolve(makeTree()[A]!['docs/'] as FolderResponse);
    });
    await waitEntries(app, DOCS_ENTRIES);
    expect(app.screen.queryByTestId('list-row-root-new.txt')).toBeNull();
    expect(app.screen.queryByTestId('list-row-docs/')).toBeNull();
    expectPathBar(app, [A, 'docs']);
    expect(upButton(app)).not.toBeNull();
    const st = app.useFileListStore.getState();
    expect(st.prefix).toBe('docs/');
    expect(st.status).toBe('success');
  });

  it('IT-NAV-004 2 階層目への移動とパスバーの更新', async () => {
    const app = await launchAndEnter(['docs', 'sub']);

    expect(listArgs().map((a) => a.path)).toEqual(['', 'docs/', 'docs/sub/']);
    expect(entryNames(app)).toEqual(['deep.txt']);
    expect(app.screen.queryAllByTestId(/^list-folder-/)).toHaveLength(0);
    expectPathBar(app, [A, 'docs', 'sub']);
  });

  it('IT-NAV-005 パスバーの要素のタップで該当階層へ移動', async () => {
    const app = await launchAndEnter(['docs', 'sub']);

    // 手順 1: docs へ
    await pressPathSegment(app, 1);
    await waitEntries(app, DOCS_ENTRIES);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('docs/');
    expectPathBar(app, [A, 'docs']);

    // 手順 2: sub に入り直し、先頭（バケット名）でルートへ
    await openFolderRow(app, 'sub');
    await waitEntries(app, SUB_ENTRIES);
    await pressPathSegment(app, 0);
    await waitEntries(app, ROOT_ENTRIES);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('');
    expectPathBar(app, [A]);
    expect(upButton(app)).toBeNull();

    // 手順 3: docs/sub/ に入り直し、末尾の sub をタップしても何も起きない
    await openFolderRow(app, 'docs');
    await waitEntries(app, DOCS_ENTRIES);
    await openFolderRow(app, 'sub');
    await waitEntries(app, SUB_ENTRIES);
    const before = mocks.list.mock.calls.length;
    await pressPathSegment(app, 2);
    await flush(app);
    expect(mocks.list).toHaveBeenCalledTimes(before);
    expect(entryNames(app)).toEqual(SUB_ENTRIES);
    expectPathBar(app, [A, 'docs', 'sub']);
  });

  it('IT-NAV-006 上へボタンでひとつ上へ戻る（ルートでは非表示）', async () => {
    const app = await launchAndEnter(['docs', 'sub']);

    await press(app, 'list-up-button');
    await waitEntries(app, DOCS_ENTRIES);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('docs/');
    expectPathBar(app, [A, 'docs']);

    await press(app, 'list-up-button');
    await waitEntries(app, ROOT_ENTRIES);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('');
    expectPathBar(app, [A]);
    expect(upButton(app)).toBeNull();
  });

  it('IT-NAV-007 Android の戻るボタン（ルート以外はひとつ上へ、ルートは消費しない）', async () => {
    const app = await launchAndEnter(['docs', 'sub']);
    await app.rtl.waitFor(() => expect(backHandlerCount()).toBe(1));

    // docs/sub/ にて
    expect(await pressHardwareBack(app)).toBe(true);
    await waitEntries(app, DOCS_ENTRIES);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('docs/');

    // docs/ にて
    expect(await pressHardwareBack(app)).toBe(true);
    await waitEntries(app, ROOT_ENTRIES);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('');

    // ルートにて: 消費せず、list も追加で呼ばれない
    const before = mocks.list.mock.calls.length;
    expect(await pressHardwareBack(app)).toBe(false);
    await flush(app);
    expect(mocks.list).toHaveBeenCalledTimes(before);
    expect(entryNames(app)).toEqual(ROOT_ENTRIES);

    // アンマウントでハンドラの登録が解除される（ルート以外に入り直してから確認）
    await openFolderRow(app, 'docs');
    await waitEntries(app, DOCS_ENTRIES);
    await app.rtl.waitFor(() => expect(backHandlerCount()).toBe(1));
    await app.unmount();
    expect(backHandlerCount()).toBe(0);
  });

  it('IT-NAV-008 設定画面を開いている間は戻るボタンを一覧が横取りしない', async () => {
    const app = await launchAndEnter(['docs']);
    await app.rtl.waitFor(() => expect(backHandlerCount()).toBe(1));
    const before = mocks.list.mock.calls.length;

    // 手順 1-2: 設定画面を開くと一覧のハンドラは解除されている
    await openSettingsViaMenu(app);
    expect(backHandlerCount()).toBe(0);
    expect(await pressHardwareBack(app)).toBe(false);
    expect(mocks.list).toHaveBeenCalledTimes(before);
    expect(app.useFileListStore.getState().prefix).toBe('docs/');

    // 手順 3: 設定画面を閉じても docs/ のまま
    await goBack(app);
    await app.screen.findByTestId('list-flatlist');
    expect(entryNames(app)).toEqual(DOCS_ENTRIES);
    expectPathBar(app, [A, 'docs']);
    expect(mocks.list).toHaveBeenCalledTimes(before);

    // フォーカスを取り戻したあとは、戻るボタンが再び「ひとつ上へ」として働く
    await app.rtl.waitFor(() => expect(backHandlerCount()).toBe(1));
    expect(await pressHardwareBack(app)).toBe(true);
    await waitEntries(app, ROOT_ENTRIES);
  });

  it('IT-NAV-009 サブフォルダから設定を保存するとルートに戻り新バケットを取得', async () => {
    const gate = deferred<FolderResponse>();
    mockListTree(makeTree(), (path, bucket) =>
      bucket === B && path === '' ? gate.promise : undefined,
    );
    const app = await launchAndEnter(['docs']);
    const before = mocks.list.mock.calls.length;

    await openSettingsViaMenu(app);
    await fillSettings(app, { guest: B });
    await pressSave(app);

    // 保存後の取得は path '' ・bucket-b-test（bucket-b-test に docs/ を投げない）
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(before + 1));
    const last = listArgs().at(-1) as ReturnType<typeof listArgs>[number];
    expect(last.path).toBe('');
    expect(last.options.bucket.bucketName).toBe(B);
    expect(listArgs().some((a) => a.options.bucket.bucketName === B && a.path === 'docs/')).toBe(
      false,
    );
    expect(app.useFileListStore.getState().prefix).toBe('');

    // 取得中は bucket-a-test の docs/ の行が残らない（読み込み表示）
    expect(app.screen.queryByText('guide.txt')).toBeNull();
    expect(app.screen.queryByTestId('list-flatlist')).toBeNull();
    expect(await app.screen.findByText(msg('MSG-I02'))).toBeTruthy();

    await app.rtl.act(async () => {
      gate.resolve(makeTree()[B]![''] as FolderResponse);
    });
    await waitEntries(app, ['b-only.txt']);
    expectPathBar(app, [B]);
    expect(upButton(app)).toBeNull();
    expect(app.useFileListStore.getState().prefix).toBe('');
  });

  it('IT-NAV-010 認証状態の変化でルートに戻る', async () => {
    const app = await launchAndEnter(['docs']);
    const before = mocks.list.mock.calls.length;

    await app.rtl.act(async () => {
      app.useAuthStore.setState({ status: 'signedIn', email: 'user@example.com' });
    });
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(before + 1));
    const last = listArgs().at(-1) as ReturnType<typeof listArgs>[number];
    expect(last.path).toBe('');
    expect(last.options.bucket.bucketName).toBe(U);
    await waitEntries(app, ['u-root.txt']);
    expectPathBar(app, [U]);
    expect(upButton(app)).toBeNull();

    // 手順 4: 画面フォーカスの移動で再取得されない
    await openSettingsViaMenu(app);
    await goBack(app);
    await app.screen.findByTestId('list-flatlist');
    await flush(app);
    expect(mocks.list).toHaveBeenCalledTimes(before + 1);
    expect(app.useFileListStore.getState().prefix).toBe('');
    expect(entryNames(app)).toEqual(['u-root.txt']);
  });

  it('IT-NAV-011 取得中のフォルダ移動で前のフォルダの結果を表示しない', async () => {
    captureConsole();
    const pending: ReturnType<typeof deferred<FolderResponse>>[] = [];
    mockListTree(makeTree(), (path) => (path === 'docs/' ? pending.shift()?.promise : undefined));
    const gate1 = deferred<FolderResponse>();
    const gate2 = deferred<FolderResponse>();

    const app = await launchApp();
    await waitEntries(app, ROOT_ENTRIES);

    // パターン 1: docs を保留 → ルートへ戻る → 保留を成功で解決
    pending.push(gate1);
    await openFolderRow(app, 'docs');
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
    await pressPathSegment(app, 0);
    await waitEntries(app, ROOT_ENTRIES);
    await app.rtl.act(async () => {
      gate1.resolve(makeTree()[A]!['docs/'] as FolderResponse);
    });
    await flush(app);
    expect(entryNames(app)).toEqual(ROOT_ENTRIES);
    expect(app.screen.queryByText('guide.txt')).toBeNull();
    expectPathBar(app, [A]);
    expect(app.useFileListStore.getState().prefix).toBe('');

    // パターン 2: docs を保留 → ルートへ戻る → empty を開く → 保留をエラーで解決
    pending.push(gate2);
    await openFolderRow(app, 'docs');
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(4));
    await pressPathSegment(app, 0);
    await waitEntries(app, ROOT_ENTRIES);
    await openFolderRow(app, 'empty');
    expect(await app.screen.findByText(msg('MSG-I03'))).toBeTruthy();
    await app.rtl.act(async () => {
      gate2.reject(forbidden());
    });
    await flush(app);
    expect(app.screen.getByText(msg('MSG-I03'))).toBeTruthy();
    expect(app.screen.queryByTestId('list-state-retry')).toBeNull();
    expect(app.screen.queryByText(msg('MSG-E03'))).toBeNull();
    const st = app.useFileListStore.getState();
    expect(st.prefix).toBe('empty/');
    expect(st.status).toBe('success');
    expectPathBar(app, [A, 'empty']);
  });

  it('IT-NAV-012 サブフォルダでのエラー表示中もパスバーと上へが使える', async () => {
    captureConsole();
    let docsFails = true;
    mockListTree(makeTree(), (path) =>
      path === 'docs/' && docsFails ? Promise.reject(forbidden()) : undefined,
    );
    const app = await launchApp();
    await waitEntries(app, ROOT_ENTRIES);

    // 手順 1-2: エラー表示でもパスバーと上へが残る
    await openFolderRow(app, 'docs');
    expect(await app.screen.findByText(msg('MSG-E03'))).toBeTruthy();
    expect(app.screen.getByText(msg('MSG-L02'))).toBeTruthy();
    expect(app.screen.getByText(msg('MSG-L01'))).toBeTruthy();
    expectPathBar(app, [A, 'docs']);
    expect(upButton(app)).not.toBeNull();
    expect(app.useFileListStore.getState().items).toEqual([]);

    // 手順 3: 上へでルートへ。エラー表示が消える
    await press(app, 'list-up-button');
    await waitEntries(app, ROOT_ENTRIES);
    expect(app.screen.queryByText(msg('MSG-E03'))).toBeNull();

    // 手順 4: 成功する設定にして docs を開き直す
    docsFails = false;
    await openFolderRow(app, 'docs');
    await waitEntries(app, DOCS_ENTRIES);
    expect(app.screen.queryByText(msg('MSG-E03'))).toBeNull();

    // 「再試行」では path が docs/ で再度呼ばれる
    await press(app, 'list-up-button');
    await waitEntries(app, ROOT_ENTRIES);
    docsFails = true;
    await openFolderRow(app, 'docs');
    await app.screen.findByText(msg('MSG-E03'));
    docsFails = false;
    await press(app, 'list-state-retry');
    await waitEntries(app, DOCS_ENTRIES);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('docs/');
    expect(app.screen.queryByText(msg('MSG-E03'))).toBeNull();
  });

  it('IT-NAV-013 空のフォルダの表示（パスバー付き）', async () => {
    const app = await launchAndEnter(['empty']);

    expect(await app.screen.findByText(msg('MSG-I03'))).toBeTruthy();
    expect(app.screen.queryByTestId('list-state-retry')).toBeNull();
    expect(app.screen.queryByText(msg('MSG-E03'))).toBeNull();
    expect(app.useFileListStore.getState().status).toBe('success');
    expectPathBar(app, [A, 'empty']);
    expect(upButton(app)).not.toBeNull();

    await press(app, 'list-up-button');
    await waitEntries(app, ROOT_ENTRIES);
  });

  it('IT-NAV-014 プル・トゥ・リフレッシュと再試行は現在のフォルダを再取得する', async () => {
    captureConsole();
    const guide2: FolderResponse = {
      items: [
        s3Item('docs/'),
        s3Item('docs/guide.txt', { lastModified: at(2025, 1, 1, 0, 0) }),
        s3Item('docs/guide2.txt', { lastModified: at(2025, 1, 1, 0, 0) }),
      ],
      excludedSubpaths: ['docs/sub/'],
    };
    let gate: ReturnType<typeof deferred<FolderResponse>> | null = null;
    let docsNetworkError = false;
    let docsCalls = 0;
    mockListTree(makeTree(), (path) => {
      if (path !== 'docs/') return undefined;
      docsCalls += 1;
      if (docsNetworkError) return Promise.reject(new Error('Network request failed'));
      if (docsCalls === 1) return undefined; // 初回は応答表（guide.txt のみ）
      return gate ? gate.promise : Promise.resolve(guide2);
    });

    const app = await launchAndEnter(['docs']);

    // 手順 1: プルで docs/ を再取得（保留）。既存の行は表示されたまま
    gate = deferred<FolderResponse>();
    await pullToRefresh(app);
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(3));
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('docs/');
    expect(app.useFileListStore.getState().status).toBe('refreshing');
    expect(entryNames(app)).toEqual(DOCS_ENTRIES);
    expectPathBar(app, [A, 'docs']);

    // 手順 2: 解決すると guide2.txt を含む一覧になる（ルートの行は出ない）
    await app.rtl.act(async () => {
      gate!.resolve(guide2);
    });
    await waitEntries(app, ['sub', 'guide.txt', 'guide2.txt']);
    expect(app.screen.queryByTestId('list-row-root-new.txt')).toBeNull();

    // 手順 3: ネットワークエラーの docs/ で「再試行」を押す（次は成功）
    docsNetworkError = true;
    await pullToRefresh(app);
    await app.screen.findByTestId('list-state-retry');
    docsNetworkError = false;
    gate = null;
    const before = mocks.list.mock.calls.length;
    await press(app, 'list-state-retry');
    await waitEntries(app, ['sub', 'guide.txt', 'guide2.txt']);
    expect(mocks.list).toHaveBeenCalledTimes(before + 1);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('docs/');
    expect(app.useFileListStore.getState().prefix).toBe('docs/');
  });

  it('IT-NAV-015 設定画面を保存せず戻るとフォルダ位置を保つ', async () => {
    const app = await launchAndEnter(['docs', 'sub']);
    const before = mocks.list.mock.calls.length;

    await openSettingsViaMenu(app);
    await fillSettings(app, { guest: 'edited-bucket' });
    await goBack(app);
    await app.screen.findByTestId('list-flatlist');

    await emitAppState(app, 'background');
    await emitAppState(app, 'active');
    await flush(app);

    expect(mocks.list).toHaveBeenCalledTimes(before);
    expect(entryNames(app)).toEqual(SUB_ENTRIES);
    expectPathBar(app, [A, 'docs', 'sub']);
  });

  it('IT-NAV-016 バケット未設定ではパスバーを出さず取得しない', async () => {
    seedSettings({ guestBucket: '', userBucket: U });
    const app = await launchApp();

    expect(await app.screen.findByText(msg('MSG-E02'))).toBeTruthy();
    expect(app.screen.getByText(msg('MSG-L01'))).toBeTruthy();
    expect(app.screen.queryAllByTestId(/^list-path-segment-\d+$/)).toHaveLength(0);
    expect(app.screen.queryByTestId('list-path-bar')).toBeNull();
    expect(upButton(app)).toBeNull();
    expect(mocks.list).not.toHaveBeenCalled();
    expect(app.useFileListStore.getState().status).toBe('bucketNotSet');

    // 手順 3: 保存後にルートの一覧とパスバーが出る
    await press(app, 'list-state-settings');
    await app.screen.findByTestId('settings-save');
    await fillSettings(app, { guest: A });
    await pressSave(app);
    await waitEntries(app, ROOT_ENTRIES);
    expectPathBar(app, [A]);
  });

  it('IT-NAV-017 日本語・空白を含むフォルダ名の移動', async () => {
    const tree = makeTree();
    tree[A]![''] = {
      items: [s3Item('root-new.txt')],
      excludedSubpaths: ['日本語 フォルダ/', 'a&b (1)/'],
    };
    tree[A]!['日本語 フォルダ/'] = {
      items: [s3Item('日本語 フォルダ/'), s3Item('日本語 フォルダ/メモ.txt')],
    };
    tree[A]!['a&b (1)/'] = {
      items: [s3Item('a&b (1)/'), s3Item('a&b (1)/memo.txt')],
    };
    mockListTree(tree);

    const app = await launchApp();
    await app.screen.findByText('root-new.txt');
    // 表示名は末尾の / なし
    expect(app.screen.getByTestId('list-folder-日本語 フォルダ')).toBeTruthy();
    expect(app.screen.getByTestId('list-folder-a&b (1)')).toBeTruthy();
    expect(app.screen.queryByText('日本語 フォルダ/')).toBeNull();
    expect(app.screen.queryByText('a&b (1)/')).toBeNull();

    await openFolderRow(app, '日本語 フォルダ');
    await waitEntries(app, ['メモ.txt']);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe(
      '日本語 フォルダ/',
    );
    expectPathBar(app, [A, '日本語 フォルダ']);

    await pressPathSegment(app, 0);
    await app.screen.findByText('root-new.txt');
    await openFolderRow(app, 'a&b (1)');
    await waitEntries(app, ['memo.txt']);
    expect((listArgs().at(-1) as ReturnType<typeof listArgs>[number]).path).toBe('a&b (1)/');
    expectPathBar(app, [A, 'a&b (1)']);
  });

  it('IT-NAV-018 フォルダ内のファイル行の表示（表示名にフォルダ部分を含めない）', async () => {
    const tree = makeTree();
    tree[A]!['docs/'] = {
      items: [
        s3Item('docs/'),
        s3Item('docs/guide.txt', {
          size: 1536,
          lastModified: new Date('2025-12-31T15:30:00Z'), // Asia/Tokyo で 2026/01/01 00:30
        }),
      ],
      excludedSubpaths: ['docs/sub/'],
    };
    mockListTree(tree);

    const app = await launchAndEnter(['docs']);

    expect(entryNames(app)).toEqual(DOCS_ENTRIES);
    expect(app.screen.getByText('guide.txt')).toBeTruthy();
    expect(app.screen.queryByText('docs/guide.txt')).toBeNull();
    expect(app.screen.getByText('2026/01/01 00:30')).toBeTruthy();
    expect(app.screen.getByText('1.5 KB')).toBeTruthy();
  });
});
