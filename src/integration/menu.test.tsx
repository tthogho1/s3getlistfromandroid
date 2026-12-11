// 結合テスト: メニュー（MENU）。docs/tests/integration/foundation-and-file-list.md
import { appInfo, goBack, launchApp, mocks, press, s3Item, seedSettings } from '@/test/integration';

const SETTINGS = { guestBucket: 'bucket-a-test', userBucket: 'bucket-u-test' };

describe('MENU メニュー ↔ expo-application・ルーター', () => {
  beforeEach(() => {
    seedSettings(SETTINGS);
    mocks.list.mockResolvedValue({ items: [s3Item('m.txt')] });
  });

  it('IT-MENU-001 メニューに「バケット設定」とバージョンだけが表示される（値が取れないときは - 表示）', async () => {
    appInfo.version = '1.0.0';
    appInfo.build = '7';
    const app = await launchApp();
    await app.screen.findByText('m.txt');

    await press(app, 'list-menu-button');

    expect(await app.screen.findByText('バケット設定')).toBeTruthy();
    expect(app.screen.getByText('バージョン 1.0.0 (7)')).toBeTruthy();
    // 今回の範囲外の項目は出ない
    expect(app.screen.queryByTestId('menu-sign-in')).toBeNull();
    expect(app.screen.queryByTestId('menu-sign-out')).toBeNull();
    expect(app.screen.queryByTestId('menu-account')).toBeNull();
    expect(app.screen.queryByText('ログイン')).toBeNull();
    expect(app.screen.queryByText('ログアウト')).toBeNull();
    await app.unmount();

    // nativeBuildVersion が null: 画面は落ちず、設計どおり - で表示する（詳細設計 MSG-L05 の注記）
    appInfo.build = null;
    const app2 = await launchApp();
    await app2.screen.findByText('m.txt');
    await press(app2, 'list-menu-button');
    expect(await app2.screen.findByText('バージョン 1.0.0 (-)')).toBeTruthy();
  });

  it('IT-MENU-002 「バケット設定」でメニューが閉じて設定画面へ遷移し、戻ると一覧（追加の取得なし）', async () => {
    const app = await launchApp();
    await app.screen.findByText('m.txt');
    await press(app, 'list-menu-button');
    await app.screen.findByTestId('menu-settings');

    await press(app, 'menu-settings');

    expect(await app.screen.findByTestId('settings-save')).toBeTruthy();
    await app.rtl.waitFor(() => expect(app.screen.queryByTestId('menu-settings')).toBeNull(), {
      timeout: 3000,
    });

    await goBack(app);

    expect(await app.screen.findByText('m.txt')).toBeTruthy();
    expect(app.screen.queryByTestId('settings-save')).toBeNull();
    expect(mocks.list).toHaveBeenCalledTimes(1);
  });
});
