import { fireEvent, screen } from '@testing-library/react-native';

import { TEST_IDS } from '@/constants/testIds';
import { renderWithProviders } from '@/test/render';
import { HeaderBar } from './HeaderBar';

describe('HeaderBar', () => {
  it.each(['guest', 'initializing'] as const)(
    'UT-HDR-001 ゲストのバッジ表示 (%s)',
    async (authStatus) => {
      await renderWithProviders(<HeaderBar authStatus={authStatus} onMenu={jest.fn()} />);
      expect(screen.getByTestId(TEST_IDS.listHeaderBadge)).toHaveTextContent('ゲスト');
      expect(screen.queryByText('ログイン中')).toBeNull();
    },
  );

  it('UT-HDR-002 ログイン中のバッジ表示', async () => {
    await renderWithProviders(<HeaderBar authStatus="signedIn" onMenu={jest.fn()} />);
    expect(screen.getByTestId(TEST_IDS.listHeaderBadge)).toHaveTextContent('ログイン中');
    expect(screen.queryByText('ゲスト')).toBeNull();
  });

  it('UT-HDR-003 タイトルとメニューボタン', async () => {
    await renderWithProviders(<HeaderBar authStatus="guest" onMenu={jest.fn()} />);
    expect(screen.getByText('s3access')).toBeOnTheScreen();
    const button = screen.getByTestId(TEST_IDS.listMenuButton);
    expect(button).toBeOnTheScreen();
    expect(button.props.accessibilityLabel ?? button.props['aria-label']).toBe('メニュー');
  });

  it('UT-HDR-004 メニューボタンの押下', async () => {
    const onMenu = jest.fn();
    await renderWithProviders(<HeaderBar authStatus="guest" onMenu={onMenu} />);
    await fireEvent.press(screen.getByTestId(TEST_IDS.listMenuButton));
    expect(onMenu).toHaveBeenCalledTimes(1);
  });

  it('UT-HDR-005 onUp 未指定では「上へ」ボタンを出さない', async () => {
    await renderWithProviders(<HeaderBar authStatus="guest" onMenu={jest.fn()} />);
    expect(screen.queryByTestId(TEST_IDS.listUpButton)).toBeNull();
    expect(screen.getByTestId(TEST_IDS.listMenuButton)).toBeOnTheScreen();
    expect(screen.getByTestId(TEST_IDS.listHeaderBadge)).toBeOnTheScreen();
  });

  it('UT-HDR-006 onUp 指定時は「上へ」ボタンを出す', async () => {
    await renderWithProviders(<HeaderBar authStatus="guest" onMenu={jest.fn()} onUp={jest.fn()} />);
    const up = screen.getByTestId(TEST_IDS.listUpButton);
    expect(up).toBeOnTheScreen();
    expect(up.props.accessibilityLabel ?? up.props['aria-label']).toBe('上のフォルダへ');
    expect(screen.getByText('s3access')).toBeOnTheScreen();
    expect(screen.getByTestId(TEST_IDS.listMenuButton)).toBeOnTheScreen();
  });

  it('UT-HDR-007 「上へ」ボタンの押下', async () => {
    const onUp = jest.fn();
    const onMenu = jest.fn();
    await renderWithProviders(<HeaderBar authStatus="guest" onMenu={onMenu} onUp={onUp} />);
    await fireEvent.press(screen.getByTestId(TEST_IDS.listUpButton));
    expect(onUp).toHaveBeenCalledTimes(1);
    expect(onMenu).not.toHaveBeenCalled();
  });
});
