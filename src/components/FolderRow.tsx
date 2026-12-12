import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple } from 'react-native-paper';

import { FILE_ROW_HEIGHT } from '@/config/constants';
import { TEST_IDS } from '@/constants/testIds';
import type { FolderItem } from '@/types';

interface Props {
  item: FolderItem;
  onPress: (item: FolderItem) => void;
}

/** フォルダ行。高さはファイル行と同じ（FlatList の getItemLayout のため） */
function FolderRowImpl({ item, onPress }: Props) {
  return (
    <TouchableRipple
      testID={TEST_IDS.listFolderRow(item.name)}
      accessibilityRole="button"
      onPress={() => onPress(item)}
      style={styles.row}
    >
      <View style={styles.content}>
        <Icon source="folder-outline" size={24} />
        <Text variant="bodyLarge" numberOfLines={1} ellipsizeMode="middle" style={styles.name}>
          {item.name}
        </Text>
        <Icon source="chevron-right" size={24} />
      </View>
    </TouchableRipple>
  );
}

export const FolderRow = memo(FolderRowImpl);

const styles = StyleSheet.create({
  row: { height: FILE_ROW_HEIGHT, paddingHorizontal: 16, justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, marginHorizontal: 16 },
});
