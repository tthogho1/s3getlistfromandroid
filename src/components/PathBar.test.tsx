import { fireEvent, screen } from '@testing-library/react-native';

import { TEST_IDS } from '@/constants/testIds';
import { renderWithProviders } from '@/test/render';
import { PathBar } from './PathBar';

const seg = (i: number) => screen.getByTestId(TEST_IDS.listPathSegment(i));
const disabledOf = (i: number) => seg(i).props.accessibilityState?.disabled;

describe('PathBar', () => {
  it('UT-PTH-001 ルートのパスバー', async () => {
    await renderWithProviders(<PathBar rootLabel="bkt" prefix="" onSelect={jest.fn()} />);
    expect(screen.getByTestId(TEST_IDS.listPathBar)).toBeOnTheScreen();
    expect(seg(0)).toHaveTextContent('bkt');
    expect(screen.queryByTestId(TEST_IDS.listPathSegment(1))).toBeNull();
    expect(disabledOf(0)).toBe(true);
  });

  it('UT-PTH-002 フォルダ内のパスバー（要素と順序）', async () => {
    await renderWithProviders(<PathBar rootLabel="bkt" prefix="a/b/" onSelect={jest.fn()} />);
    expect(seg(0)).toHaveTextContent('bkt');
    expect(seg(1)).toHaveTextContent('a');
    expect(seg(2)).toHaveTextContent('b');
    expect(screen.queryByTestId(TEST_IDS.listPathSegment(3))).toBeNull();
    expect(screen.getAllByText('/')).toHaveLength(2);
  });

  it('UT-PTH-003 最後の要素は無効、それ以外は有効', async () => {
    await renderWithProviders(<PathBar rootLabel="bkt" prefix="a/b/" onSelect={jest.fn()} />);
    expect(disabledOf(2)).toBe(true);
    expect(disabledOf(0) ?? false).toBe(false);
    expect(disabledOf(1) ?? false).toBe(false);
  });

  it('UT-PTH-004 要素のタップで prefix が渡される', async () => {
    const onSelect = jest.fn();
    await renderWithProviders(<PathBar rootLabel="bkt" prefix="a/b/" onSelect={onSelect} />);
    await fireEvent.press(seg(1));
    await fireEvent.press(seg(0));
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenNthCalledWith(1, 'a/');
    expect(onSelect).toHaveBeenNthCalledWith(2, '');
  });

  it('UT-PTH-005 末尾の要素のタップでは onSelect が呼ばれない', async () => {
    const onSelect = jest.fn();
    await renderWithProviders(<PathBar rootLabel="bkt" prefix="a/b/" onSelect={onSelect} />);
    await expect(fireEvent.press(seg(2))).resolves.not.toThrow();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('UT-PTH-006 日本語・長い階層名・記号', async () => {
    const onSelect = jest.fn();
    const { rerender } = await renderWithProviders(
      <PathBar rootLabel="バケット(1)" prefix="資料/報告 書#/" onSelect={onSelect} />,
    );
    expect(seg(0)).toHaveTextContent('バケット(1)');
    expect(seg(1)).toHaveTextContent('資料');
    expect(seg(2)).toHaveTextContent('報告 書#');

    await rerender(
      <PathBar rootLabel="バケット(1)" prefix="資料/報告 書#/2026/" onSelect={onSelect} />,
    );
    await fireEvent.press(seg(2));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('資料/報告 書#/');
  });

  it('UT-PTH-007 prefix 変更時の再描画', async () => {
    const onSelect = jest.fn();
    const { rerender } = await renderWithProviders(
      <PathBar rootLabel="bkt" prefix="a/b/" onSelect={onSelect} />,
    );
    await rerender(<PathBar rootLabel="bkt" prefix="a/" onSelect={onSelect} />);
    expect(seg(0)).toHaveTextContent('bkt');
    expect(seg(1)).toHaveTextContent('a');
    expect(disabledOf(1)).toBe(true);
    expect(screen.queryByTestId(TEST_IDS.listPathSegment(2))).toBeNull();

    await rerender(<PathBar rootLabel="bkt" prefix="" onSelect={onSelect} />);
    expect(seg(0)).toHaveTextContent('bkt');
    expect(screen.queryByTestId(TEST_IDS.listPathSegment(1))).toBeNull();
  });
});
