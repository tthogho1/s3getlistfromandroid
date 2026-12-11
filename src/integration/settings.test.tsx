// 結合テスト: バケット設定（SET）・設定画面の説明文（OPS）。docs/tests/integration/foundation-and-file-list.md
import { SETTINGS_STORAGE_KEY } from '@/config/constants';
import { MESSAGES } from '@/constants/messages';
import { TEST_IDS } from '@/constants/testIds';
import {
  asyncStore,
  awsError,
  captureConsole,
  fillSettings,
  goBack,
  inputValue,
  launchApp,
  listBuckets,
  loadCore,
  mocks,
  openSettingsViaMenu,
  press,
  pressSave,
  rowNames,
  s3Item,
  seedSettings,
  setEnv,
} from '@/test/integration';

const SETTINGS = { guestBucket: 'bucket-a-test', userBucket: 'bucket-u-test' };
const REGION_TEXT = (region: string) =>
  `AWS 側で用意されたバケット名を入力してください。リージョン: ${region}`;
const VALIDATION_MESSAGES = [
  MESSAGES['MSG-V01'],
  MESSAGES['MSG-V02'],
  MESSAGES['MSG-V03'],
  MESSAGES['MSG-V04'],
  MESSAGES['MSG-V05'],
];
const shownValidationMessages = (app: Awaited<ReturnType<typeof launchApp>>) =>
  VALIDATION_MESSAGES.filter((m) => app.screen.queryByText(m) !== null);

describe('SET バケット設定（設定画面 ↔ settingsStore ↔ settingsRepository ↔ AsyncStorage）', () => {
  it('IT-SET-001 保存済み設定が初期表示され、変更がないときは保存ボタンが無効', async () => {
    seedSettings(SETTINGS);
    const app = await launchApp();
    await app.screen.findByTestId('list-flatlist');

    await openSettingsViaMenu(app);

    expect(inputValue(app, 'settings-guest-input')).toBe('bucket-a-test');
    expect(inputValue(app, 'settings-user-input')).toBe('bucket-u-test');
    expect(app.screen.getByText(REGION_TEXT('ap-northeast-1'))).toBeTruthy();
    expect(app.screen.getByTestId('settings-save')).toBeDisabled();

    await fillSettings(app, { guest: 'bucket-a-test2' });
    expect(app.screen.getByTestId('settings-save')).toBeEnabled();

    await fillSettings(app, { guest: 'bucket-a-test' });
    expect(app.screen.getByTestId('settings-save')).toBeDisabled();
  });

  it('IT-SET-002 検証エラーが項目単位で表示され、保存も再取得もされない', async () => {
    seedSettings(SETTINGS);
    const app = await launchApp();
    await app.screen.findByTestId('list-flatlist');
    await openSettingsViaMenu(app);
    const listCalls = mocks.list.mock.calls.length;

    const cases: { guest: string; user: string; guestMsg?: string; userMsg?: string }[] = [
      { guest: '', user: 'bucket-u-test', guestMsg: MESSAGES['MSG-V01'] },
      { guest: 'ab', user: 'bucket-u-test', guestMsg: MESSAGES['MSG-V02'] },
      { guest: 'bucket-a-test', user: 'Bucket_A', userMsg: MESSAGES['MSG-V03'] },
      { guest: '-bucket', user: 'bucket-u-test', guestMsg: MESSAGES['MSG-V04'] },
      { guest: 'bucket-a-test', user: '192.168.0.1', userMsg: MESSAGES['MSG-V05'] },
      { guest: '', user: 'ab', guestMsg: MESSAGES['MSG-V01'], userMsg: MESSAGES['MSG-V02'] },
    ];

    for (const c of cases) {
      await fillSettings(app, { guest: c.guest, user: c.user });
      await pressSave(app);

      // 違反した項目の下にだけ、対応するメッセージが出る
      const expected = [c.guestMsg, c.userMsg].filter((m): m is string => m !== undefined);
      expect(shownValidationMessages(app).sort()).toEqual([...expected].sort());
      if (c.guestMsg) {
        expect(app.screen.getByTestId('settings-guest-error')).toHaveTextContent(c.guestMsg);
      }
      if (c.userMsg) {
        expect(app.screen.getByTestId('settings-user-error')).toHaveTextContent(c.userMsg);
      }

      // 保存も再取得も、画面遷移もない
      expect(mocks.asyncSetItem).not.toHaveBeenCalled();
      expect(mocks.list.mock.calls.length).toBe(listCalls);
      expect(app.routerMock.currentPath()).toBe('/settings');
      expect(app.screen.queryByText('保存しました')).toBeNull();
    }
  });

  it('IT-SET-003 前後の半角空白は除いて保存され、全角空白・中間の空白は MSG-V03 になる', async () => {
    const app = await launchApp();
    await press(app, 'list-state-settings');
    await app.screen.findByTestId('settings-save');

    await fillSettings(app, { guest: '  bucket-a-test  ', user: 'bucket-u-test ' });
    await pressSave(app);
    await app.screen.findByText('保存しました');
    expect(asyncStore.get(SETTINGS_STORAGE_KEY)).toBe(
      '{"guestBucket":"bucket-a-test","userBucket":"bucket-u-test"}',
    );
    expect(mocks.asyncSetItem).toHaveBeenCalledTimes(1);

    // 中間に空白（半角・全角）を含む入力は保存されない
    await openSettingsViaMenu(app);
    for (const bad of ['bucket a', 'bucket　a']) {
      await fillSettings(app, { guest: bad });
      await pressSave(app);
      expect(app.screen.getByTestId('settings-guest-error')).toHaveTextContent(MESSAGES['MSG-V03']);
      expect(mocks.asyncSetItem).toHaveBeenCalledTimes(1);
      expect(app.routerMock.currentPath()).toBe('/settings');
    }
  });

  it('IT-SET-004 保存成功で、永続化・一覧画面への復帰・一覧の再取得・通知がつながる', async () => {
    mocks.list.mockResolvedValue({ items: [s3Item('saved.txt')] });
    const app = await launchApp();
    expect(await app.screen.findByText('バケット名を設定してください')).toBeTruthy();
    expect(mocks.list).not.toHaveBeenCalled();
    await press(app, 'list-state-settings');
    await app.screen.findByTestId('settings-save');

    await fillSettings(app, { guest: 'bucket-a-test', user: 'bucket-u-test' });
    await pressSave(app);

    // 一覧画面に戻り、bucket-a-test で 1 回取得して表示される。Snackbar に「保存しました」
    expect(await app.screen.findByText('saved.txt')).toBeTruthy();
    expect(app.routerMock.currentPath()).toBe('/');
    expect(mocks.list).toHaveBeenCalledTimes(1);
    expect(listBuckets()).toEqual(['bucket-a-test']);
    expect(app.screen.queryByText('バケット名を設定してください')).toBeNull();
    expect(await app.screen.findByText('保存しました')).toBeTruthy();
    expect(asyncStore.get(SETTINGS_STORAGE_KEY)).toBe(
      '{"guestBucket":"bucket-a-test","userBucket":"bucket-u-test"}',
    );

    // ストアを作り直す（再起動を模擬）と、同じ値が読み込まれる
    const restarted = loadCore();
    expect(restarted.useSettingsStore.getState().guestBucket).toBe('');
    await restarted.useSettingsStore.getState().load();
    expect(restarted.useSettingsStore.getState()).toMatchObject(SETTINGS);
  });

  it('IT-SET-005 保存に失敗したら MSG-E09 を出して画面に留まり、設定ストアも一覧も変わらない', async () => {
    captureConsole();
    seedSettings({ guestBucket: 'bucket-a-test', userBucket: '' });
    mocks.list.mockResolvedValue({ items: [s3Item('a.txt')] });
    const app = await launchApp();
    await app.screen.findByText('a.txt');
    await openSettingsViaMenu(app);
    expect(mocks.list).toHaveBeenCalledTimes(1);

    mocks.asyncSetItem.mockRejectedValueOnce(new Error('disk full'));
    await fillSettings(app, { guest: 'bucket-b-test', user: 'bucket-u-test' });
    await pressSave(app);

    expect(await app.screen.findByText('設定を保存できませんでした')).toBeTruthy();
    expect(app.routerMock.currentPath()).toBe('/settings');
    expect(app.useSettingsStore.getState().guestBucket).toBe('bucket-a-test');
    expect(app.useSettingsStore.getState().userBucket).toBe('');
    expect(mocks.list).toHaveBeenCalledTimes(1);
    expect(app.screen.queryByText('保存しました')).toBeNull();

    // 通知が消えたあと（Snackbar は 1 件ずつ表示するキュー）に、書き込みを成功させて再保存する
    await app.rtl.act(() => {
      app.useSnackbarStore.getState().dismiss();
    });
    // 非表示アニメーション完了を待ってから再保存する（完了前だと新しい通知が消える）
    await app.rtl.waitFor(() => expect(app.screen.queryByTestId(TEST_IDS.snackbar)).toBeNull());
    await pressSave(app);

    expect(await app.screen.findByText('保存しました')).toBeTruthy();
    expect(app.routerMock.currentPath()).toBe('/');
    expect(app.useSettingsStore.getState().guestBucket).toBe('bucket-b-test');
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
  });

  it('IT-SET-006 ゲスト用のみの変更は新しい取得先になり、ログイン用のみの変更ではゲストの取得先が変わらない', async () => {
    seedSettings(SETTINGS);
    const app = await launchApp();
    await app.screen.findByTestId('list-flatlist');

    // (1) ゲスト用のみ変更
    await openSettingsViaMenu(app);
    await fillSettings(app, { guest: 'bucket-c-test' });
    await pressSave(app);
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
    expect(listBuckets()[1]).toBe('bucket-c-test');
    await app.screen.findByTestId('list-flatlist');

    // (2) ログイン用のみ変更。保存のたびに再取得するが、取得先はゲスト用のまま
    await openSettingsViaMenu(app);
    await fillSettings(app, { user: 'bucket-v-test' });
    await pressSave(app);
    await app.rtl.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(3));
    expect(listBuckets()[2]).toBe('bucket-c-test');
  });

  it('IT-SET-007 保存せず戻ると、保存も再取得もされず、再度開くと保存済みの値に戻っている', async () => {
    seedSettings(SETTINGS);
    mocks.list.mockResolvedValue({ items: [s3Item('keep.txt')] });
    const app = await launchApp();
    await app.screen.findByText('keep.txt');
    await openSettingsViaMenu(app);

    await fillSettings(app, { guest: 'edited-bucket' });
    await goBack(app);

    expect(await app.screen.findByText('keep.txt')).toBeTruthy();
    expect(app.screen.queryByTestId('settings-save')).toBeNull();
    expect(mocks.asyncSetItem).not.toHaveBeenCalled();
    expect(mocks.list).toHaveBeenCalledTimes(1);

    await openSettingsViaMenu(app);
    expect(inputValue(app, 'settings-guest-input')).toBe('bucket-a-test');
  });

  it('IT-SET-008 エラー状態から「バケット設定へ」で設定を直して保存すると、一覧が復旧する', async () => {
    captureConsole();
    seedSettings({ guestBucket: 'wrong-bucket', userBucket: 'bucket-u-test' });
    mocks.list.mockImplementation(async (args: { options: { bucket: { bucketName: string } } }) => {
      if (args.options.bucket.bucketName === 'wrong-bucket') throw awsError('NoSuchBucket');
      return { items: [s3Item('ok.txt')] };
    });
    const app = await launchApp();

    expect(await app.screen.findByText('バケットが見つかりません')).toBeTruthy();
    await press(app, 'list-state-settings');
    await app.screen.findByTestId('settings-save');
    await fillSettings(app, { guest: 'bucket-a-test' });
    await pressSave(app);

    expect(await app.screen.findByText('ok.txt')).toBeTruthy();
    expect(app.screen.queryByText('バケットが見つかりません')).toBeNull();
    expect(await app.screen.findByText('保存しました')).toBeTruthy();
    expect(rowNames(app)).toEqual(['ok.txt']);
  });
});

describe('OPS 設定値差異', () => {
  it('IT-OPS-001 環境変数のリージョンが、設定画面の説明文と一覧取得の bucket.region の両方に渡る', async () => {
    seedSettings(SETTINGS);
    for (const region of ['us-east-1', 'ap-northeast-1']) {
      mocks.list.mockClear();
      setEnv({ EXPO_PUBLIC_AWS_REGION: region });

      const app = await launchApp();
      await app.screen.findByTestId('list-flatlist');
      expect(mocks.list.mock.calls[0]?.[0].options.bucket.region).toBe(region);

      await openSettingsViaMenu(app);
      expect(app.screen.getByText(REGION_TEXT(region))).toBeTruthy();

      await app.unmount();
    }
  });
});
