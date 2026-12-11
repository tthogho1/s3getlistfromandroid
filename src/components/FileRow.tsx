import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TouchableRipple } from 'react-native-paper';

import { FILE_ROW_HEIGHT } from '@/config/constants';
import { TEST_IDS } from '@/constants/testIds';
import type { FileItem } from '@/types';
import { formatDateTime, formatSize } from '@/utils/format';

interface Props {
  item: FileItem;
  /** ダウンロード機能の追加時に使う。未指定ならタップできない */
  onPress?: (item: FileItem) => void;
}

function FileRowImpl({ item, onPress }: Props) {
  return (
    <TouchableRipple
      testID={TEST_IDS.listRow(item.name)}
      onPress={onPress ? () => onPress(item) : undefined}
      disabled={!onPress}
      style={styles.row}
    >
      <View>
        <Text variant="bodyLarge" numberOfLines={1} ellipsizeMode="middle">
          {item.name}
        </Text>
        <View style={styles.meta}>
          <Text variant="bodySmall">{formatDateTime(item.lastModified)}</Text>
          <Text variant="bodySmall">{formatSize(item.size)}</Text>
        </View>
      </View>
    </TouchableRipple>
  );
}

export const FileRow = memo(FileRowImpl);

const styles = StyleSheet.create({
  row: { height: FILE_ROW_HEIGHT, paddingHorizontal: 16, justifyContent: 'center' },
  meta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
});
