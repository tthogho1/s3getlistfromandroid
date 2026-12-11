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
});
