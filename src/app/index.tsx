// SCR-01: ファイル一覧画面（F-04）
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { FileRow } from '@/components/FileRow';
import { HeaderBar } from '@/components/HeaderBar';
import { ListStateView } from '@/components/ListStateView';
import { MenuSheet } from '@/components/MenuSheet';
import { FILE_ROW_HEIGHT, LIST_INITIAL_RENDER } from '@/config/constants';
import { TEST_IDS } from '@/constants/testIds';
import { useAuthStore } from '@/stores/authStore';
import { useFileListStore } from '@/stores/fileListStore';
import type { FileItem } from '@/types';

const keyExtractor = (item: FileItem) => item.key;
const getItemLayout = (_: unknown, index: number) => ({
  length: FILE_ROW_HEIGHT,
  offset: FILE_ROW_HEIGHT * index,
  index,
});
const renderItem = ({ item }: { item: FileItem }) => <FileRow item={item} />;

export default function ListScreen() {
  const theme = useTheme();
  const authStatus = useAuthStore((s) => s.status);
  const status = useFileListStore((s) => s.status);
  const items = useFileListStore((s) => s.items);
  const error = useFileListStore((s) => s.error);
  const fetch = useFileListStore((s) => s.fetch);
  const [menuVisible, setMenuVisible] = useState(false);

  // 初期表示と、認証状態が変わったときに取得する。設定の保存後は設定画面が取得を呼ぶ（SEQ-07）
  useEffect(() => {
    if (authStatus === 'initializing') return;
    void fetch('initial');
  }, [authStatus, fetch]);

  const openSettings = useCallback(() => router.push('/settings'), []);
  const retry = useCallback(() => void fetch('initial'), [fetch]);
  const refresh = useCallback(() => void fetch('refresh'), [fetch]);

  let body;
  if (status === 'idle' || status === 'loading') {
    body = <ListStateView kind="loading" />;
  } else if (status === 'error' || status === 'bucketNotSet') {
    body = (
      <ListStateView kind="error" error={error} onRetry={retry} onOpenSettings={openSettings} />
    );
  } else {
    body = (
      <FlatList
        testID={TEST_IDS.listFlatList}
        data={items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        initialNumToRender={LIST_INITIAL_RENDER}
        maxToRenderPerBatch={LIST_INITIAL_RENDER}
        contentContainerStyle={items.length === 0 ? styles.emptyContainer : undefined}
        ListEmptyComponent={<ListStateView kind="empty" />}
        refreshControl={<RefreshControl refreshing={status === 'refreshing'} onRefresh={refresh} />}
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <HeaderBar authStatus={authStatus} onMenu={() => setMenuVisible(true)} />
      {body}
      <MenuSheet
        visible={menuVisible}
        onDismiss={() => setMenuVisible(false)}
        onOpenSettings={openSettings}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  emptyContainer: { flexGrow: 1 },
});
