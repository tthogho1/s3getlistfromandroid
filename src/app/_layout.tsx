// 起動処理（SEQ-01）、Provider、Stack の定義
import { configureAmplify } from '@/config/amplifyConfig';

import { type ErrorBoundaryProps, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { Button, MD3DarkTheme, MD3LightTheme, PaperProvider, Text } from 'react-native-paper';

import { AppSnackbar } from '@/components/AppSnackbar';
import { LABELS, msg } from '@/constants/messages';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { logger, stackOf } from '@/utils/logger';

// モジュール読み込み時に 1 回だけ初期化する（画面の描画より前に Amplify を設定するため）
const configResult = configureAmplify();

void SplashScreen.preventAutoHideAsync();

function useAppTheme() {
  return useColorScheme() === 'dark' ? MD3DarkTheme : MD3LightTheme;
}

export default function RootLayout() {
  const theme = useAppTheme();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!configResult.ok) {
      void SplashScreen.hideAsync();
      return;
    }
    let active = true;
    void (async () => {
      await Promise.all([useSettingsStore.getState().load(), useAuthStore.getState().initialize()]);
      if (active) setReady(true);
      await SplashScreen.hideAsync();
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!configResult.ok) {
    return (
      <PaperProvider theme={theme}>
        <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
          <Text>{msg('MSG-L06', { name: configResult.missing.join(', ') })}</Text>
        </View>
      </PaperProvider>
    );
  }

  if (!ready) return null;

  return (
    <PaperProvider theme={theme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen
          name="settings"
          options={{ headerShown: true, title: LABELS.settingsTitle }}
        />
      </Stack>
      <AppSnackbar />
    </PaperProvider>
  );
}

/** 想定外の例外で画面が落ちないようにする（詳細設計 3-2-1） */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const theme = useAppTheme();
  useEffect(() => {
    logger.critical('画面の描画中に想定外のエラーが発生しました', {
      event: 'ui.errorBoundary',
      stack: stackOf(error),
    });
  }, [error]);
  return (
    <PaperProvider theme={theme}>
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={styles.title}>{LABELS.fatalTitle}</Text>
        <Button mode="contained" onPress={() => void retry()}>
          {LABELS.reload}
        </Button>
      </View>
    </PaperProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { marginBottom: 16 },
});
