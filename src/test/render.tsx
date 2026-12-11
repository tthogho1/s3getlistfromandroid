// 描画テスト用ヘルパー。Paper の Provider と SafeArea の Provider で包む。
import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <PaperProvider>{children}</PaperProvider>
    </SafeAreaProvider>
  );
}

/** PaperProvider で包んで描画する（render は非同期なので await する） */
export function renderWithProviders(ui: ReactElement) {
  return render(ui, { wrapper: Providers });
}
