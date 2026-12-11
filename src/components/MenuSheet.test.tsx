import { fireEvent, screen } from '@testing-library/react-native';

import { TEST_IDS } from '@/constants/testIds';
import { renderWithProviders } from '@/test/render';
import { MenuSheet } from './MenuSheet';

let mockVersion: string | null = '1.2.3';
let mockBuild: string | null = '45';
jest.mock('expo-application', () => ({
  __esModule: true,
  get nativeApplicationVersion() {
    return mockVersion;
  },
  get nativeBuildVersion() {
    return mockBuild;
  },
}));

beforeEach(() => {
  mockVersion = '1.2.3';
  mockBuild = '45';
});

const open = (props: Partial<React.ComponentProps<typeof MenuSheet>> = {}) =>
  renderWithProviders(
    <MenuSheet visible onDismiss={jest.fn()} onOpenSettings={jest.fn()} {...props} />,
  );

describe('MenuSheet', () => {
  it('UT-MENU-001 表示時の項目', async () => {
    await open();
    expect(screen.getByTestId(TEST_IDS.menuSettings)).toHaveTextContent('バケット設定');
    expect(screen.getByTestId(TEST_IDS.menuVersion)).toBeOnTheScreen();
    expect(screen.queryByTestId(TEST_IDS.menuSignIn)).toBeNull();
    expect(screen.queryByTestId(TEST_IDS.menuSignOut)).toBeNull();
    expect(screen.queryByTestId(TEST_IDS.menuAccount)).toBeNull();
  });

  it('UT-MENU-002 非表示時', async () => {
    await open({ visible: false });
    expect(screen.queryByTestId(TEST_IDS.menuSettings)).toBeNull();
    expect(screen.queryByTestId(TEST_IDS.menuVersion)).toBeNull();
  });

  it('UT-MENU-003 バージョン表示', async () => {
    await open();
    expect(screen.getByTestId(TEST_IDS.menuVersion)).toHaveTextContent('バージョン 1.2.3 (45)');
  });

  it('UT-MENU-004 バージョン情報が取得できない場合', async () => {
    mockVersion = null;
    mockBuild = null;
    await open();
    expect(screen.getByTestId(TEST_IDS.menuVersion)).toHaveTextContent('バージョン - (-)');
  });

  it('UT-MENU-005 バケット設定の選択', async () => {
    const onDismiss = jest.fn();
    const onOpenSettings = jest.fn();
    await open({ onDismiss, onOpenSettings });
    await fireEvent.press(screen.getByTestId(TEST_IDS.menuSettings));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    const dismissOrder = onDismiss.mock.invocationCallOrder[0] ?? Infinity;
    const settingsOrder = onOpenSettings.mock.invocationCallOrder[0] ?? -Infinity;
    expect(dismissOrder).toBeLessThan(settingsOrder);
  });

  it('UT-MENU-006 バージョン項目は押下できない', async () => {
    const onDismiss = jest.fn();
    const onOpenSettings = jest.fn();
    await open({ onDismiss, onOpenSettings });
    const version = screen.getByTestId(TEST_IDS.menuVersion);
    await fireEvent.press(version);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(onOpenSettings).not.toHaveBeenCalled();
    expect(version).toBeDisabled();
  });
});
