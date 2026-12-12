/* eslint-disable @typescript-eslint/no-require-imports */
// 結合テスト用の expo-router 代替（src/test/integration.tsx から jest.doMock で差し込む）。
// 画面は実物（src/app/index.tsx, settings.tsx）をつなぎ、スタックの積み・戻しだけをメモリ上で再現する。
// 実際の Stack と同じく、一覧画面は設定画面の下で生きたまま（アンマウントしない）にする。
import {
  createContext,
  type ReactElement,
  useContext,
  useEffect,
  useSyncExternalStore,
} from 'react';
import { View } from 'react-native';

let stack: string[] = ['/'];
const listeners = new Set<() => void>();

const emit = () => {
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const router = {
  push: jest.fn((path: string) => {
    stack = [...stack, path];
    emit();
  }),
  back: jest.fn(() => {
    if (stack.length > 1) {
      stack = stack.slice(0, -1);
      emit();
    }
  }),
};

// 画面ごとのフォーカス状態。最前面の画面だけが true
const FocusContext = createContext(true);

/** expo-router の useFocusEffect の代替。フォーカス中だけ effect を実行し、外れたら後始末する */
export function useFocusEffect(effect: () => void | (() => void)): void {
  const focused = useContext(FocusContext);
  useEffect(() => (focused ? effect() : undefined), [focused, effect]);
}

export const currentPath = (): string => stack[stack.length - 1] ?? '/';

export function Stack(): ReactElement {
  const s = useSyncExternalStore(subscribe, () => stack);
  // 循環 import を避けるため、描画時に読み込む
  const ListScreen = require('@/app/index').default;
  const SettingsScreen = require('@/app/settings').default;
  const onSettings = s[s.length - 1] === '/settings';
  return (
    <>
      <View style={onSettings ? { display: 'none' } : { flex: 1 }}>
        <FocusContext.Provider value={!onSettings}>
          <ListScreen />
        </FocusContext.Provider>
      </View>
      {onSettings ? <SettingsScreen /> : null}
    </>
  );
}

Stack.Screen = function Screen(): null {
  return null;
};
