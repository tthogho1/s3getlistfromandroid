import * as Application from 'expo-application';
import { StyleSheet } from 'react-native';
import { Divider, List, Modal, Portal, useTheme } from 'react-native-paper';

import { LABELS, msg } from '@/constants/messages';
import { TEST_IDS } from '@/constants/testIds';

interface Props {
  visible: boolean;
  onDismiss: () => void;
  onOpenSettings: () => void;
}

/** MOD-01。今回はバケット設定とバージョン表示だけ（ログイン・ログアウトは次の機能追加で追加する） */
export function MenuSheet({ visible, onDismiss, onOpenSettings }: Props) {
  const theme = useTheme();
  const version = msg('MSG-L05', {
    version: Application.nativeApplicationVersion ?? '-',
    build: Application.nativeBuildVersion ?? '-',
  });
  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[styles.sheet, { backgroundColor: theme.colors.elevation.level2 }]}
        style={styles.modal}
      >
        <List.Item
          testID={TEST_IDS.menuSettings}
          title={LABELS.menuSettings}
          left={(p) => <List.Icon {...p} icon="cog-outline" />}
          onPress={() => {
            onDismiss();
            onOpenSettings();
          }}
        />
        <Divider />
        <List.Item testID={TEST_IDS.menuVersion} title={version} disabled />
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  modal: { justifyContent: 'flex-end', margin: 0 },
  sheet: { paddingBottom: 24, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
});
