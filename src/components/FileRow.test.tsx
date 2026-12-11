import { fireEvent, screen } from '@testing-library/react-native';

import { TEST_IDS } from '@/constants/testIds';
import { renderWithProviders } from '@/test/render';
import type { FileItem } from '@/types';
import * as format from '@/utils/format';
import { FileRow } from './FileRow';

const baseItem: FileItem = {
  key: 'files/a.txt',
  name: 'a.txt',
  size: 2048,
  lastModified: new Date(2026, 11, 1, 9, 5),
};

afterEach(() => jest.restoreAllMocks());

describe('FileRow', () => {
  it('UT-ROW-001 名前・更新日時・サイズの表示', async () => {
    await renderWithProviders(<FileRow item={baseItem} />);
    expect(screen.getByTestId(TEST_IDS.listRow('a.txt'))).toBeOnTheScreen();
    expect(screen.getByText('a.txt')).toBeOnTheScreen();
    expect(screen.getByText('2026/12/01 09:05')).toBeOnTheScreen();
    expect(screen.getByText('2.0 KB')).toBeOnTheScreen();
  });

  it('UT-ROW-002 日本語・長い名前・記号を含む名前', async () => {
    const name = '報告 書(1)#' + 'x'.repeat(200) + '.pdf';
    await renderWithProviders(<FileRow item={{ ...baseItem, key: `files/${name}`, name }} />);
    expect(screen.getByTestId(TEST_IDS.listRow(name))).toBeOnTheScreen();
    const text = screen.getByText(name);
    expect(text.props.numberOfLines).toBe(1);
    expect(text.props.ellipsizeMode).toBe('middle');
  });

  it('UT-ROW-003 サイズ 0 バイトと日時の欠落値（epoch）', async () => {
    const item = { ...baseItem, size: 0, lastModified: new Date(0) };
    await renderWithProviders(<FileRow item={item} />);
    expect(screen.getByText('0 B')).toBeOnTheScreen();
    expect(screen.getByText(format.formatDateTime(new Date(0)))).toBeOnTheScreen();
  });

  it('UT-ROW-004 onPress 指定時のタップ', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<FileRow item={baseItem} onPress={onPress} />);
    await fireEvent.press(screen.getByTestId(TEST_IDS.listRow('a.txt')));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPress.mock.calls[0]?.[0]).toBe(baseItem);
  });

  it('UT-ROW-005 onPress 未指定時はタップ不可', async () => {
    await renderWithProviders(<FileRow item={baseItem} />);
    const row = screen.getByTestId(TEST_IDS.listRow('a.txt'));
    await expect(fireEvent.press(row)).resolves.not.toThrow();
    expect(row).toBeDisabled();
  });

  it('UT-ROW-006 同じ props での再描画で再計算しない（メモ化）', async () => {
    const spy = jest.spyOn(format, 'formatDateTime');
    const onPress = jest.fn();
    const { rerender } = await renderWithProviders(<FileRow item={baseItem} onPress={onPress} />);
    expect(spy).toHaveBeenCalledTimes(1);
    await rerender(<FileRow item={baseItem} onPress={onPress} />);
    expect(spy).toHaveBeenCalledTimes(1);
    await rerender(<FileRow item={{ ...baseItem, name: 'b.txt' }} onPress={onPress} />);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
