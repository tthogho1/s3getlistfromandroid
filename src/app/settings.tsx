// SCR-02: バケット設定画面（F-08、SEQ-07）
// 進行中アップロードの確認ダイアログは、アップロード機能の追加時に入れる。
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, HelperText, Text, TextInput, useTheme } from 'react-native-paper';

import { getEnv } from '@/config/env';
import { LABELS, msg } from '@/constants/messages';
import { TEST_IDS } from '@/constants/testIds';
import { useFileListStore } from '@/stores/fileListStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSnackbarStore } from '@/stores/snackbarStore';
import {
  BUCKET_NAME_ERROR_MESSAGE,
  type BucketNameError,
  validateBucketName,
} from '@/utils/validateBucketName';

const errorText = (e: BucketNameError | null) => (e ? msg(BUCKET_NAME_ERROR_MESSAGE[e]) : '');

export default function SettingsScreen() {
  const theme = useTheme();
  const savedGuest = useSettingsStore((s) => s.guestBucket);
  const savedUser = useSettingsStore((s) => s.userBucket);
  const save = useSettingsStore((s) => s.save);
  const [guest, setGuest] = useState(savedGuest);
  const [user, setUser] = useState(savedUser);
  const [guestError, setGuestError] = useState<BucketNameError | null>(null);
  const [userError, setUserError] = useState<BucketNameError | null>(null);
  const [saving, setSaving] = useState(false);

  const unchanged = guest.trim() === savedGuest && user.trim() === savedUser;

  const onSave = async () => {
    const g = validateBucketName(guest);
    const u = validateBucketName(user);
    setGuestError(g.ok ? null : g.error);
    setUserError(u.ok ? null : u.error);
    if (!g.ok || !u.ok) return;
    setSaving(true);
    try {
      await save({ guestBucket: g.value, userBucket: u.value });
    } catch {
      useSnackbarStore.getState().show({ text: msg('MSG-E09') });
      setSaving(false);
      return;
    }
    // バケットが変わりうるのでルートから取得し直す（SEQ-07）
    useFileListStore.getState().resetToRoot();
    void useFileListStore.getState().fetch('initial');
    router.back();
    useSnackbarStore.getState().show({ text: msg('MSG-I02') });
  };

  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Text variant="bodyMedium" style={styles.description}>
        {msg('MSG-L04', { region: getEnv().region })}
      </Text>

      <TextInput
        testID={TEST_IDS.settingsGuestInput}
        label={LABELS.guestBucket}
        mode="outlined"
        value={guest}
        onChangeText={setGuest}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        error={guestError !== null}
      />
      <HelperText testID={TEST_IDS.settingsGuestError} type="error" visible={guestError !== null}>
        {errorText(guestError)}
      </HelperText>

      <TextInput
        testID={TEST_IDS.settingsUserInput}
        label={LABELS.userBucket}
        mode="outlined"
        value={user}
        onChangeText={setUser}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        error={userError !== null}
      />
      <HelperText testID={TEST_IDS.settingsUserError} type="error" visible={userError !== null}>
        {errorText(userError)}
      </HelperText>

      <Button
        testID={TEST_IDS.settingsSave}
        mode="contained"
        onPress={() => void onSave()}
        disabled={unchanged || saving}
        loading={saving}
        style={styles.save}
      >
        {LABELS.save}
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  description: { marginBottom: 16 },
  save: { marginTop: 8 },
});
