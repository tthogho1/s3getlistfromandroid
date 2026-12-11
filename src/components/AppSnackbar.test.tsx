import { act, screen, waitFor } from '@testing-library/react-native';

import { TEST_IDS } from '@/constants/testIds';
import { renderWithProviders } from '@/test/render';
import { useSnackbarStore } from '@/stores/snackbarStore';
import { AppSnackbar } from './AppSnackbar';

beforeEach(() => {
  useSnackbarStore.setState({ current: null, queue: [] });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('AppSnackbar', () => {
  it('UT-SNB-001 通知がないときは表示しない', async () => {
    await renderWithProviders(<AppSnackbar />);
    expect(screen.queryByTestId(TEST_IDS.snackbar)).toBeNull();
  });

  it('UT-SNB-002 通知の表示', async () => {
    useSnackbarStore.setState({ current: { text: '保存しました' }, queue: [] });
    await renderWithProviders(<AppSnackbar />);
    expect(await screen.findByTestId(TEST_IDS.snackbar)).toBeOnTheScreen();
    expect(screen.getByText('保存しました')).toBeOnTheScreen();
  });

  it('UT-SNB-003 ストアの更新に追従する', async () => {
    await renderWithProviders(<AppSnackbar />);
    await act(async () => {
      useSnackbarStore.getState().show({ text: 'msg1' });
    });
    expect(await screen.findByText('msg1')).toBeOnTheScreen();
  });

  it('UT-SNB-004 表示時間経過後に dismiss され、次の通知が表示される', async () => {
    jest.useFakeTimers();
    useSnackbarStore.setState({ current: { text: 'msg1' }, queue: [{ text: 'msg2' }] });
    await renderWithProviders(<AppSnackbar />);
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    // 表示アニメーション完了後にタイマーが開始されるため、残りはフェイクタイマーを進めながら待つ
    await waitFor(() => {
      expect(useSnackbarStore.getState().current).toEqual({ text: 'msg2' });
    });
    expect(useSnackbarStore.getState().queue).toEqual([]);
    expect(await screen.findByText('msg2')).toBeOnTheScreen();
  });

  it('UT-SNB-005 長い文言・特殊文字の通知', async () => {
    useSnackbarStore.setState({ current: { text: '<b>保存</b>😀' }, queue: [] });
    await renderWithProviders(<AppSnackbar />);
    expect(await screen.findByText('<b>保存</b>😀')).toBeOnTheScreen();
  });
});
