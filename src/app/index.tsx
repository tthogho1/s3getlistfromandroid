// SCR-01: ファイル一覧画面（F-04）
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { FileRow } from '@/components/FileRow';
import { FolderRow } from '@/components/FolderRow';
import { HeaderBar } from '@/components/HeaderBar';
import { ListStateView } from '@/components/ListStateView';
import { MenuSheet } from '@/components/MenuSheet';
import { PathBar } from '@/components/PathBar';
import { FILE_ROW_HEIGHT, LIST_INITIAL_RENDER } from '@/config/constants';
import { TEST_IDS } from '@/constants/testIds';
import { useAuthStore } from '@/stores/authStore';
import { useFileListStore } from '@/stores/fileListStore';
import type { FolderItem, ListEntry } from '@/types';
import { ROOT_PREFIX } from '@/utils/s3Path';

const keyExtractor = (item: ListEntry) => item.key;
const getItemLayout = (_: unknown, index: number) => ({
  length: FILE_ROW_HEIGHT,
  offset: FILE_ROW_HEIGHT * index,
  index,
});

export default function ListScreen() {
  const theme = useTheme();
  const authStatus = useAuthStore((s) => s.status);
  const status = useFileListStore((s) => s.status);
  const prefix = useFileListStore((s) => s.prefix);
  const bucketName = useFileListStore((s) => s.bucketName);
  const items = useFileListStore((s) => s.items);
  const error = useFileListStore((s) => s.error);
  const fetch = useFileListStore((s) => s.fetch);
  const goTo = useFileListStore((s) => s.goTo);
  const goUp = useFileListStore((s) => s.goUp);
  const [menuVisible, setMenuVisible] = useState(false);
  const atRoot = prefix === ROOT_PREFIX;

  // 初期表示と、認証状態が変わったときにルートから取得する。設定の保存後は設定画面が取得を呼ぶ（SEQ-07）
  useEffect(() => {
    if (authStatus === 'initializing') return;
    useFileListStore.getState().resetToRoot();
    void fetch('initial');
  }, [authStatus, fetch]);

  // Android の戻るボタン: ルート以外ではひとつ上へ。ルートでは OS 既定の動作に任せる。
  // 一覧画面は設定画面の下でも生きているため、フォーカス中だけ購読する（設定画面の「戻る」を奪わない）
  useFocusEffect(
    useCallback(() => {
      if (atRoot) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        void goUp();
        return true;
      });
      return () => sub.remove();
    }, [atRoot, goUp]),
  );

  const openSettings = useCallback(() => router.push('/settings'), []);
  const retry = useCallback(() => void fetch('initial'), [fetch]);
  const refresh = useCallback(() => void fetch('refresh'), [fetch]);
  const openFolder = useCallback((folder: FolderItem) => void goTo(folder.key), [goTo]);
  const selectPath = useCallback((p: string) => void goTo(p), [goTo]);
  const up = useCallback(() => void goUp(), [goUp]);

  const renderItem = useCallback(
    ({ item }: { item: ListEntry }) =>
      item.kind === 'folder' ? (
        <FolderRow item={item} onPress={openFolder} />
      ) : (
        <FileRow item={item} />
      ),
    [openFolder],
  );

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
      <HeaderBar
        authStatus={authStatus}
        onMenu={() => setMenuVisible(true)}
        onUp={atRoot ? undefined : up}
      />
      {bucketName !== null && status !== 'bucketNotSet' && (
        <PathBar rootLabel={bucketName} prefix={prefix} onSelect={selectPath} />
      )}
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
