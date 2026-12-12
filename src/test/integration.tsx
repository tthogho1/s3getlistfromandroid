/* eslint-disable @typescript-eslint/no-require-imports */
// 結合テスト用ヘルパー（docs/tests/integration/foundation-and-file-list.md）。
//
// 方針
// - 外部境界（aws-amplify、AsyncStorage、SecureStore、NetInfo、expo-application、expo-router、
//   expo-splash-screen）だけをモックし、画面・ストア・サービス・ユーティリティは実物をつなぐ。
// - 起動処理（configureAmplify、環境変数、getEnv の保持）がモジュール読み込み時に 1 回だけ走るため、
//   起動のたびに jest.resetModules() し、アプリ側のモジュールと React / RNTL を読み直す。
// - モックの jest.fn と記憶領域（Map）は本ファイルが持つので、モジュールをリセットしても
//   テストから同じ参照で扱え、「アプリ再起動」を跨いだ保存内容の確認もできる。
import type * as RtlNs from '@testing-library/react-native';
import type * as ReactNs from 'react';

import { SETTINGS_STORAGE_KEY } from '@/config/constants';
import type { LogLevel } from '@/utils/logger';

export type Rtl = typeof RtlNs;

// ---------------------------------------------------------------------------
// 永続領域と外部境界のモック
// ---------------------------------------------------------------------------

export const asyncStore = new Map<string, string>();
export const secureStore = new Map<string, string>();

export const mocks = {
  // aws-amplify
  configure: jest.fn(),
  setKeyValueStorage: jest.fn(),
  fetchAuthSession: jest.fn(),
  list: jest.fn(),
  // expo-splash-screen
  preventAutoHide: jest.fn(),
  hideSplash: jest.fn(),
  // AsyncStorage
  asyncGetItem: jest.fn(),
  asyncSetItem: jest.fn(),
  // expo-secure-store
  secureGet: jest.fn(),
  secureSet: jest.fn(),
  secureDelete: jest.fn(),
  // NetInfo
  netInfoFetch: jest.fn(),
  // expo-crypto
  randomUUID: jest.fn(),
};

/**
 * react-native の BackHandler の代替。jest 上のプラットフォームでは hardwareBackPress の経路が
 * 信頼できないため、登録されたハンドラを本ファイルで保持し、pressHardwareBack で呼び出す。
 * 実機と同じく、後から登録されたハンドラから順に呼び、真を返したものが操作を消費する。
 */
type BackHandlerFn = () => boolean | null | undefined;
const backHandlers: BackHandlerFn[] = [];

/** 登録されている hardwareBackPress ハンドラの数 */
export const backHandlerCount = (): number => backHandlers.length;

export const appInfo: { version: string | null; build: string | null } = {
  version: '1.0.0',
  build: '7',
};

const SECURE_KEY_PATTERN = /^[A-Za-z0-9._-]+$/;
const SECURE_MAX_VALUE = 2048;

function resetMocks(): void {
  asyncStore.clear();
  secureStore.clear();
  for (const m of Object.values(mocks)) m.mockReset();

  mocks.fetchAuthSession.mockResolvedValue({});
  mocks.list.mockResolvedValue({ items: [] });
  mocks.preventAutoHide.mockResolvedValue(undefined);
  mocks.hideSplash.mockResolvedValue(undefined);
  mocks.netInfoFetch.mockResolvedValue({ isConnected: true });

  mocks.asyncGetItem.mockImplementation(async (k: string) => asyncStore.get(k) ?? null);
  mocks.asyncSetItem.mockImplementation(async (k: string, v: string) => {
    asyncStore.set(k, v);
  });

  // 実機の SecureStore と同様に、許可外のキー文字や 2 KB 超の値は例外にする
  mocks.secureGet.mockImplementation(async (k: string) => secureStore.get(k) ?? null);
  mocks.secureSet.mockImplementation(async (k: string, v: string) => {
    if (!SECURE_KEY_PATTERN.test(k)) throw new Error(`Invalid key provided to SecureStore: ${k}`);
    if (v.length > SECURE_MAX_VALUE) throw new Error('Value being stored in SecureStore is large');
    secureStore.set(k, v);
  });
  mocks.secureDelete.mockImplementation(async (k: string) => {
    secureStore.delete(k);
  });

  let uuid = 0;
  mocks.randomUUID.mockImplementation(() => {
    uuid += 1;
    return `00000000-0000-4000-8000-${String(uuid).padStart(12, '0')}`;
  });

  backHandlers.length = 0;

  appInfo.version = '1.0.0';
  appInfo.build = '7';
}

jest.doMock('aws-amplify', () => ({ Amplify: { configure: mocks.configure } }));
jest.doMock('aws-amplify/auth', () => ({ fetchAuthSession: mocks.fetchAuthSession }));
jest.doMock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: mocks.setKeyValueStorage },
}));
jest.doMock('aws-amplify/storage', () => ({ list: mocks.list }));
jest.doMock('@aws-amplify/react-native', () => ({}));
jest.doMock('react-native-get-random-values', () => ({}));
jest.doMock('expo-splash-screen', () => ({
  preventAutoHideAsync: mocks.preventAutoHide,
  hideAsync: mocks.hideSplash,
}));
jest.doMock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: mocks.asyncGetItem, setItem: mocks.asyncSetItem },
}));
jest.doMock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  getItemAsync: mocks.secureGet,
  setItemAsync: mocks.secureSet,
  deleteItemAsync: mocks.secureDelete,
}));
jest.doMock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { fetch: mocks.netInfoFetch },
}));
jest.doMock('expo-crypto', () => ({ randomUUID: mocks.randomUUID }));
jest.doMock('expo-application', () => ({
  __esModule: true,
  get nativeApplicationVersion() {
    return appInfo.version;
  },
  get nativeBuildVersion() {
    return appInfo.build;
  },
}));
jest.doMock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.doMock('react-native/Libraries/Utilities/BackHandler', () => ({
  __esModule: true,
  default: {
    exitApp: jest.fn(),
    addEventListener: (_event: string, handler: BackHandlerFn) => {
      if (!backHandlers.includes(handler)) backHandlers.push(handler);
      return {
        remove: () => {
          const i = backHandlers.indexOf(handler);
          if (i >= 0) backHandlers.splice(i, 1);
        },
      };
    },
  },
}));
jest.doMock('expo-router', () => require('./integrationRouter'));

// ---------------------------------------------------------------------------
// 環境変数
// ---------------------------------------------------------------------------

const DEFAULT_ENV: Record<string, string> = {
  EXPO_PUBLIC_AWS_REGION: 'ap-northeast-1',
  EXPO_PUBLIC_USER_POOL_ID: 'ap-northeast-1_TestPool',
  EXPO_PUBLIC_USER_POOL_CLIENT_ID: 'testclientid',
  EXPO_PUBLIC_IDENTITY_POOL_ID: 'ap-northeast-1:00000000-0000-4000-8000-000000000000',
  EXPO_PUBLIC_OAUTH_DOMAIN: 'test.auth.ap-northeast-1.amazoncognito.com',
};

let savedEnv: Record<string, string | undefined> = {};

/** 環境変数を上書きする（undefined で未設定）。launchApp / loadCore より前に呼ぶ */
export function setEnv(overrides: Record<string, string | undefined>): void {
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

// ---------------------------------------------------------------------------
// モジュールの読み込み・アプリの起動
// ---------------------------------------------------------------------------

export interface Core {
  configureAmplify: typeof import('@/config/amplifyConfig').configureAmplify;
  useAuthStore: typeof import('@/stores/authStore').useAuthStore;
  useSettingsStore: typeof import('@/stores/settingsStore').useSettingsStore;
  useFileListStore: typeof import('@/stores/fileListStore').useFileListStore;
  useSnackbarStore: typeof import('@/stores/snackbarStore').useSnackbarStore;
  logger: typeof import('@/utils/logger');
  routerMock: typeof import('./integrationRouter');
}

/** モジュールを読み直し、アプリ内部の実物を取り出す（アプリ再起動の模擬にも使う） */
export function loadCore(): Core {
  jest.resetModules();
  return {
    configureAmplify: require('@/config/amplifyConfig').configureAmplify,
    useAuthStore: require('@/stores/authStore').useAuthStore,
    useSettingsStore: require('@/stores/settingsStore').useSettingsStore,
    useFileListStore: require('@/stores/fileListStore').useFileListStore,
    useSnackbarStore: require('@/stores/snackbarStore').useSnackbarStore,
    logger: require('@/utils/logger'),
    routerMock: require('expo-router'),
  };
}

export interface App extends Core {
  rtl: Rtl;
  screen: Rtl['screen'];
  user: ReturnType<Rtl['userEvent']['setup']>;
  unmount: () => Promise<void>;
}

const launched: App[] = [];

/** ルートレイアウトを描画してアプリを起動する */
export async function launchApp(opts: { logLevel?: LogLevel } = {}): Promise<App> {
  const core = loadCore();
  if (opts.logLevel) core.logger.setMinLogLevel(opts.logLevel);

  // 読み直した RNTL が afterEach を登録しない（テスト中の登録は不可）ようにする
  process.env.RNTL_SKIP_AUTO_CLEANUP = 'true';
  const rtl = require('@testing-library/react-native') as Rtl;
  const React = require('react') as typeof ReactNs;
  const { SafeAreaProvider } = require('react-native-safe-area-context');
  const RootLayout = require('@/app/_layout').default;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

  const metrics = {
    frame: { x: 0, y: 0, width: 360, height: 640 },
    insets: { top: 0, left: 0, right: 0, bottom: 0 },
  };
  const { unmount } = await rtl.render(
    React.createElement(
      SafeAreaProvider,
      { initialMetrics: metrics },
      React.createElement(RootLayout),
    ),
  );

  const app: App = {
    ...core,
    rtl,
    screen: rtl.screen,
    user: rtl.userEvent.setup(),
    unmount,
  };
  launched.push(app);
  return app;
}

/**
 * 重い依存（expo-router / paper / amplify 等）を事前に読み込んで transform キャッシュを温める。
 * コールド実行で先頭テストがタイムアウトするのを避けるためのもので、終了時に resetModules するので
 * テストごとの独立性（起動のやり直し）には影響しない。失敗しても本体のテストに任せる。
 */
export function warmUp(): void {
  const saved: Record<string, string | undefined> = {};
  for (const k of Object.keys(DEFAULT_ENV)) saved[k] = process.env[k];
  setEnv(DEFAULT_ENV);
  resetMocks();
  process.env.RNTL_SKIP_AUTO_CLEANUP = 'true';
  try {
    jest.resetModules();
    require('@testing-library/react-native');
    require('react');
    require('react-native-safe-area-context');
    require('@/app/_layout');
  } catch {
    // ウォームアップ目的のため無視する
  } finally {
    jest.resetModules();
    setEnv(saved);
  }
}

// 全結合テストファイル共通。コールド時の読み込みに備えて長めのタイムアウトを与える
beforeAll(warmUp, 120000);

beforeEach(() => {
  savedEnv = {};
  for (const k of Object.keys(DEFAULT_ENV)) savedEnv[k] = process.env[k];
  setEnv(DEFAULT_ENV);
  resetMocks();
});

afterEach(async () => {
  for (const app of launched.splice(0)) await app.rtl.cleanup();
  setEnv(savedEnv);
  jest.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// テストデータ
// ---------------------------------------------------------------------------

export function seedSettings(s: { guestBucket: string; userBucket: string }): void {
  asyncStore.set(SETTINGS_STORAGE_KEY, JSON.stringify(s));
}

export function seedRawSettings(raw: string): void {
  asyncStore.set(SETTINGS_STORAGE_KEY, raw);
}

/** Amplify Storage `list` の応答 1 件（実応答の形: path, size, lastModified: Date） */
export function s3Item(name: string, o: { size?: number; lastModified?: Date } = {}) {
  return {
    path: name,
    size: o.size ?? 100,
    lastModified: o.lastModified ?? new Date(2025, 0, 1, 0, 0),
  };
}

/** 例外名・メタデータ付きの例外（Amplify / AWS SDK の例外の形） */
export function awsError(name: string, extra: Record<string, unknown> = {}): Error {
  const e = new Error(name);
  return Object.assign(e, { name }, extra);
}

export function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export interface ListArgs {
  path: string;
  options: {
    listAll: boolean;
    bucket: { bucketName: string; region: string };
    subpathStrategy?: { strategy: string };
  };
}

export const listArgs = (): ListArgs[] => mocks.list.mock.calls.map((c) => c[0] as ListArgs);
export const listBuckets = (): string[] => listArgs().map((a) => a.options.bucket.bucketName);

// ---------------------------------------------------------------------------
// 画面操作
// ---------------------------------------------------------------------------

export interface FolderResponse {
  items: ReturnType<typeof s3Item>[];
  excludedSubpaths?: string[];
}
/** バケット名 -> path -> 応答。未定義の path は 0 件を返す */
export type ListTree = Record<string, Record<string, FolderResponse>>;

/**
 * list のモックを、バケットと path ごとの応答表にする。
 * hook が値を返したときはそれを優先する（保留・失敗の差し込み用。undefined なら応答表に従う）。
 */
export function mockListTree(
  tree: ListTree,
  hook?: (path: string, bucketName: string) => Promise<FolderResponse> | undefined,
): void {
  mocks.list.mockImplementation(async (args: ListArgs) => {
    const bucketName = args.options.bucket.bucketName;
    const hooked = hook?.(args.path, bucketName);
    if (hooked) return hooked;
    return tree[bucketName]?.[args.path] ?? { items: [] };
  });
}

/** 一覧に出ているフォルダ行・ファイル行の表示名（表示順） */
export function entryNames(app: App): string[] {
  return app.screen
    .queryAllByTestId(/^list-(folder|row)-(?!progress-)/)
    .map((e) => String(e.props.testID).replace(/^list-(folder|row)-/, ''));
}

/** 一覧に出ている行の表示名（表示順） */
export function rowNames(app: App): string[] {
  return app.screen
    .queryAllByTestId(/^list-row-/)
    .map((e) => String(e.props.testID).replace(/^list-row-/, ''));
}

export async function press(app: App, testId: string): Promise<void> {
  await app.rtl.fireEvent.press(await app.screen.findByTestId(testId));
}

/** ヘッダーのメニューから設定画面を開く */
export async function openSettingsViaMenu(app: App): Promise<void> {
  await press(app, 'list-menu-button');
  await press(app, 'menu-settings');
  await app.screen.findByTestId('settings-save');
}

export async function fillSettings(app: App, v: { guest?: string; user?: string }): Promise<void> {
  if (v.guest !== undefined) {
    await app.rtl.fireEvent.changeText(app.screen.getByTestId('settings-guest-input'), v.guest);
  }
  if (v.user !== undefined) {
    await app.rtl.fireEvent.changeText(app.screen.getByTestId('settings-user-input'), v.user);
  }
}

export async function pressSave(app: App): Promise<void> {
  await app.rtl.fireEvent.press(app.screen.getByTestId('settings-save'));
}

export const inputValue = (app: App, testId: string): unknown =>
  app.screen.getByTestId(testId).props.value;

/** 戻る操作（ヘッダーの戻るボタン相当） */
export async function goBack(app: App): Promise<void> {
  await app.rtl.act(() => {
    app.routerMock.router.back();
  });
}

/** AppState の変化を OS から通知された状態にする */
export async function emitAppState(app: App, state: 'active' | 'background'): Promise<void> {
  const { DeviceEventEmitter } = require('react-native');
  await app.rtl.act(() => {
    DeviceEventEmitter.emit('appStateDidChange', { app_state: state });
  });
}

/**
 * Android の戻るボタンを押す。登録済みのハンドラを後ろから呼び、真を返したものがあれば true（消費）を返す。
 * 誰も消費しなければ false（OS 既定の動作に任される）
 */
export async function pressHardwareBack(app: App): Promise<boolean> {
  let consumed = false;
  await app.rtl.act(async () => {
    for (const h of [...backHandlers].reverse()) {
      if (h()) {
        consumed = true;
        return;
      }
    }
  });
  return consumed;
}

/** パスバーの各要素（先頭から）のタップ。index 0 がバケット名 */
export async function pressPathSegment(app: App, index: number): Promise<void> {
  await press(app, `list-path-segment-${index}`);
}

/** フォルダ行のタップ */
export async function openFolderRow(app: App, name: string): Promise<void> {
  await press(app, `list-folder-${name}`);
}

/** 一覧のプル・トゥ・リフレッシュ */
export async function pullToRefresh(app: App): Promise<void> {
  await app.user.pullToRefresh(await app.screen.findByTestId('list-flatlist'));
}

/** console の出力を捕捉する（出力自体は抑止する） */
export function captureConsole() {
  const lines: Record<'log' | 'warn' | 'error' | 'info', string[]> = {
    log: [],
    warn: [],
    error: [],
    info: [],
  };
  for (const level of ['log', 'warn', 'error', 'info'] as const) {
    jest.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines[level].push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    });
  }
  const all = () => [...lines.log, ...lines.info, ...lines.warn, ...lines.error];
  return { lines, all };
}
