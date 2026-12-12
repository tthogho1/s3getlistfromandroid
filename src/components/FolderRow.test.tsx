import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { FILE_ROW_HEIGHT } from '@/config/constants';
import { TEST_IDS } from '@/constants/testIds';
import { renderWithProviders } from '@/test/render';
import type { FileItem, FolderItem } from '@/types';
import { FileRow } from './FileRow';
import { FolderRow } from './FolderRow';

const folder: FolderItem = { kind: 'folder', key: 'docs/', name: 'docs' };

describe('FolderRow', () => {
  it('UT-FLD-001 フォルダ名の表示と testID', async () => {
    await renderWithProviders(<FolderRow item={folder} onPress={jest.fn()} />);
    expect(screen.getByTestId(TEST_IDS.listFolderRow('docs'))).toBeOnTheScreen();
    expect(screen.getByText('docs')).toBeOnTheScreen();
    expect(screen.queryByText(/KB|\d+ B$/)).toBeNull();
    expect(screen.queryByText(/\d{4}\/\d{2}\/\d{2}/)).toBeNull();
  });

  it('UT-FLD-002 日本語・長い名前・記号を含む名前', async () => {
    const name = '資料 (1)#' + 'x'.repeat(200);
    await renderWithProviders(
      <FolderRow item={{ kind: 'folder', key: `${name}/`, name }} onPress={jest.fn()} />,
    );
    expect(screen.getByTestId(TEST_IDS.listFolderRow(name))).toBeOnTheScreen();
    const text = screen.getByText(name);
    expect(text.props.numberOfLines).toBe(1);
    expect(text.props.ellipsizeMode).toBe('middle');
  });

  it('UT-FLD-003 タップで item が渡される', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<FolderRow item={folder} onPress={onPress} />);
    await fireEvent.press(screen.getByTestId(TEST_IDS.listFolderRow('docs')));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPress.mock.calls[0]?.[0]).toBe(folder);
  });

  it('UT-FLD-004 行の高さはファイル行と同じ固定値', async () => {
    await renderWithProviders(<FolderRow item={folder} onPress={jest.fn()} />);
    const folderStyle = StyleSheet.flatten(
      screen.getByTestId(TEST_IDS.listFolderRow('docs')).props.style,
    );
    expect(FILE_ROW_HEIGHT).toBe(72);
    expect(folderStyle.height).toBe(FILE_ROW_HEIGHT);

    const fileItem: FileItem = {
      kind: 'file',
      key: 'a.txt',
      name: 'a.txt',
      size: 1,
      lastModified: new Date(2026, 11, 1),
    };
    await renderWithProviders(<FileRow item={fileItem} />);
    const fileStyle = StyleSheet.flatten(screen.getByTestId(TEST_IDS.listRow('a.txt')).props.style);
    expect(fileStyle.height).toBe(folderStyle.height);
  });

  it('UT-FLD-005 同じ props での再描画で再描画されない（メモ化）', async () => {
    expect((FolderRow as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for('react.memo'));
    const onPress = jest.fn();
    const { rerender } = await renderWithProviders(<FolderRow item={folder} onPress={onPress} />);
    await rerender(<FolderRow item={folder} onPress={onPress} />);
    expect(screen.getAllByTestId(TEST_IDS.listFolderRow('docs'))).toHaveLength(1);
    await rerender(
      <FolderRow item={{ kind: 'folder', key: 'img/', name: 'img' }} onPress={onPress} />,
    );
    expect(screen.queryByTestId(TEST_IDS.listFolderRow('docs'))).toBeNull();
    expect(screen.getByTestId(TEST_IDS.listFolderRow('img'))).toBeOnTheScreen();
  });
});
