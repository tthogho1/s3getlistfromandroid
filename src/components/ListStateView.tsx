import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Text } from 'react-native-paper';

import { msg } from '@/constants/messages';
import { TEST_IDS } from '@/constants/testIds';
import { type AppError, needsSettingsLink, toMessage } from '@/utils/errors';

export type ListStateKind = 'loading' | 'empty' | 'error';

interface Props {
  kind: ListStateKind;
  error?: AppError | null;
  onRetry?: () => void;
  onOpenSettings?: () => void;
}

/** 一覧の代わりに出す表示（読み込み中・0 件・バケット未設定・エラー） */
export function ListStateView({ kind, error, onRetry, onOpenSettings }: Props) {
  if (kind === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }
  if (kind === 'empty') {
    return (
      <View style={styles.center}>
        <Text testID={TEST_IDS.listStateMessage}>{msg('MSG-I03')}</Text>
      </View>
    );
  }
  const type = error?.type ?? 'UNKNOWN';
  const showRetry = type !== 'BUCKET_NOT_SET';
  return (
    <View style={styles.center}>
      <Text testID={TEST_IDS.listStateMessage} style={styles.message}>
        {error ? toMessage(error) : msg('MSG-E99', { code: 'UNKNOWN' })}
      </Text>
      <View style={styles.actions}>
        {showRetry && onRetry ? (
          <Button testID={TEST_IDS.listStateRetry} mode="contained" onPress={onRetry}>
            {msg('MSG-L02')}
          </Button>
        ) : null}
        {needsSettingsLink(type) && onOpenSettings ? (
          <Button testID={TEST_IDS.listStateSettings} mode="outlined" onPress={onOpenSettings}>
            {msg('MSG-L01')}
          </Button>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { textAlign: 'center', marginBottom: 16 },
  actions: { flexDirection: 'row', gap: 12 },
});
