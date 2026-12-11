import { fireEvent, screen } from '@testing-library/react-native';

import { msg } from '@/constants/messages';
import { TEST_IDS } from '@/constants/testIds';
import { renderWithProviders } from '@/test/render';
import { AppError } from '@/utils/errors';
import { ListStateView } from './ListStateView';

const noButtons = () => {
  expect(screen.queryByTestId(TEST_IDS.listStateRetry)).toBeNull();
  expect(screen.queryByTestId(TEST_IDS.listStateSettings)).toBeNull();
};

describe('ListStateView', () => {
  it('UT-LSV-001 読み込み中の表示', async () => {
    await renderWithProviders(<ListStateView kind="loading" />);
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    expect(screen.queryByTestId(TEST_IDS.listStateMessage)).toBeNull();
    noButtons();
  });

  it('UT-LSV-002 0 件の表示', async () => {
    await renderWithProviders(
      <ListStateView kind="empty" onRetry={jest.fn()} onOpenSettings={jest.fn()} />,
    );
    expect(screen.getByTestId(TEST_IDS.listStateMessage)).toHaveTextContent('ファイルがありません');
    noButtons();
  });

  it('UT-LSV-003 NETWORK エラー（再試行のみ）', async () => {
    await renderWithProviders(
      <ListStateView
        kind="error"
        error={new AppError('NETWORK')}
        onRetry={jest.fn()}
        onOpenSettings={jest.fn()}
      />,
    );
    expect(screen.getByTestId(TEST_IDS.listStateMessage)).toHaveTextContent(
      'ネットワークに接続できません',
    );
    expect(screen.getByTestId(TEST_IDS.listStateRetry)).toHaveTextContent('再試行');
    expect(screen.queryByTestId(TEST_IDS.listStateSettings)).toBeNull();
  });

  it.each([
    ['ACCESS_DENIED', 'MSG-E03'],
    ['BUCKET_NOT_FOUND', 'MSG-E04'],
  ] as const)(
    'UT-LSV-004 ACCESS_DENIED / BUCKET_NOT_FOUND（再試行と設定への導線）(%s)',
    async (type, id) => {
      await renderWithProviders(
        <ListStateView
          kind="error"
          error={new AppError(type)}
          onRetry={jest.fn()}
          onOpenSettings={jest.fn()}
        />,
      );
      expect(screen.getByTestId(TEST_IDS.listStateMessage)).toHaveTextContent(msg(id));
      expect(screen.getByTestId(TEST_IDS.listStateRetry)).toBeOnTheScreen();
      expect(screen.getByTestId(TEST_IDS.listStateSettings)).toHaveTextContent('バケット設定へ');
    },
  );

  it('UT-LSV-005 BUCKET_NOT_SET（設定への導線のみ）', async () => {
    await renderWithProviders(
      <ListStateView
        kind="error"
        error={new AppError('BUCKET_NOT_SET')}
        onRetry={jest.fn()}
        onOpenSettings={jest.fn()}
      />,
    );
    expect(screen.getByTestId(TEST_IDS.listStateMessage)).toHaveTextContent(
      'バケット名を設定してください',
    );
    expect(screen.getByTestId(TEST_IDS.listStateSettings)).toBeOnTheScreen();
    expect(screen.queryByTestId(TEST_IDS.listStateRetry)).toBeNull();
  });

  it.each([
    [new AppError('UNKNOWN', 'InternalError'), 'エラーが発生しました（InternalError）'],
    [new AppError('AUTH_EXPIRED'), 'ログインの有効期限が切れました。ゲストとして表示します'],
  ])('UT-LSV-006 UNKNOWN エラー（コード付き）と AUTH_EXPIRED (%s)', async (error, text) => {
    await renderWithProviders(
      <ListStateView kind="error" error={error} onRetry={jest.fn()} onOpenSettings={jest.fn()} />,
    );
    expect(screen.getByTestId(TEST_IDS.listStateMessage)).toHaveTextContent(text);
    expect(screen.getByTestId(TEST_IDS.listStateRetry)).toBeOnTheScreen();
    expect(screen.queryByTestId(TEST_IDS.listStateSettings)).toBeNull();
  });

  it('UT-LSV-007 error が null / 未指定', async () => {
    const { unmount } = await renderWithProviders(
      <ListStateView kind="error" error={null} onRetry={jest.fn()} />,
    );
    expect(screen.getByTestId(TEST_IDS.listStateMessage)).toHaveTextContent(
      'エラーが発生しました（UNKNOWN）',
    );
    expect(screen.getByTestId(TEST_IDS.listStateRetry)).toBeOnTheScreen();
    await unmount();

    await renderWithProviders(<ListStateView kind="error" onRetry={jest.fn()} />);
    expect(screen.getByTestId(TEST_IDS.listStateMessage)).toHaveTextContent(
      'エラーが発生しました（UNKNOWN）',
    );
    expect(screen.getByTestId(TEST_IDS.listStateRetry)).toBeOnTheScreen();
  });

  it('UT-LSV-008 ボタン押下でコールバックが呼ばれる', async () => {
    const onRetry = jest.fn();
    const onOpenSettings = jest.fn();
    await renderWithProviders(
      <ListStateView
        kind="error"
        error={new AppError('ACCESS_DENIED')}
        onRetry={onRetry}
        onOpenSettings={onOpenSettings}
      />,
    );
    await fireEvent.press(screen.getByTestId(TEST_IDS.listStateRetry));
    await fireEvent.press(screen.getByTestId(TEST_IDS.listStateSettings));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('UT-LSV-009 コールバック未指定ならボタンを出さない', async () => {
    await renderWithProviders(<ListStateView kind="error" error={new AppError('ACCESS_DENIED')} />);
    noButtons();
    expect(screen.getByTestId(TEST_IDS.listStateMessage)).toBeOnTheScreen();
  });

  it('UT-LSV-010 元の例外メッセージを画面に出さない', async () => {
    await renderWithProviders(
      <ListStateView
        kind="error"
        error={new AppError('UNKNOWN', 'Foo', new Error('secret-detail-xyz'))}
        onRetry={jest.fn()}
      />,
    );
    expect(screen.queryByText(/secret-detail-xyz/)).toBeNull();
  });
});
