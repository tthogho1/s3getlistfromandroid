---
name: jest-conventions
description: 実行手段=jest のテスト実装プロファイル（配置・命名・トレーサビリティ・モック方針・描画テスト・実行コマンド/レポート・Tの症状カタログ・診断方法）。test-to-code が jest（React Native / TypeScript のロジック・フック・コンポーネントのテスト）でコードを書くとき、test-runner が jest で診断するときに必ず参照する。jest-expo + React Native Testing Library を前提とする。
---

# 実装プロファイル：jest（jest-expo + React Native Testing Library）

実行手段=jest のときの**ツール固有の作法**をまとめる。ループ・分類スキーム（T/I/E）・「assert を緩めない」「ID対応」などツール非依存の原則は [[test-loop]] / test-to-code / test-runner 側が持つ。本書はそれらを **jest で具体化**する。

## ディレクトリ・配置
- テストは**対象と同じ場所**に置く: `src/**/<対象>.test.ts`（関数・ストア・サービス）/ `<対象>.test.tsx`（コンポーネント・フック）
- 共通の設定: `jest.setup.ts`（ネイティブモジュールのモック、`@testing-library/react-native` のマッチャー拡張）
- テスト用の補助（描画ヘルパー・Provider ラッパー）: `src/test/`
- 設定は `package.json` の `jest`（または `jest.config.js`）で `preset: 'jest-expo'`、`setupFilesAfterEnv` に `jest.setup.ts`
- レポートの出力先: `tests/reports/junit.xml`（JUnit、`jest-junit`）・`tests/reports/coverage/`（カバレッジ）

## 命名・トレーサビリティ
- テスト名は「ケースID テスト内容」（例: `it('UT-S3-003 一覧を更新日時の降順に並べる', ...)`）
- `describe` で対象（関数・コンポーネント・サービス）単位にグルーピング
- **先頭のケースIDが仕様書との紐づけキー**。JUnit の `<testcase name>` で仕様書と突合できるよう体裁を崩さない（`jest-junit` の `titleTemplate: '{title}'`）

## モック・決定性方針（フレーキー禁止）
単体は**対象の責務に閉じ、ネイティブモジュールと AWS 呼び出しはすべてモックする**。実機での動作・実際の AWS との連携は、結合・総合（maestro）で確認する。

| 依存 | モック方法 |
|---|---|
| Amplify（`aws-amplify/auth`, `aws-amplify/storage`） | `jest.mock('aws-amplify/storage', () => ({ list: jest.fn(), uploadData: jest.fn(), getUrl: jest.fn() }))`。`uploadData` は `{ result: Promise, cancel: jest.fn() }` を返す |
| `expo-secure-store` | `jest.mock('expo-secure-store')` ＋ Map で保持する簡易実装 |
| `react-native-blob-util` | `jest.mock('react-native-blob-util', ...)`。`fetch().progress(cb)` のチェーンを再現 |
| `expo-document-picker` / `expo-sharing` | `jest.mock(...)` で戻り値を固定 |
| `@react-native-community/netinfo` | 公式のモック `@react-native-community/netinfo/jest/netinfo-mock.js` |
| `Platform.OS` | `jest.replaceProperty(Platform, 'OS', 'ios')` で切り替え、テスト後に `jest.restoreAllMocks()` |
| 時刻 | `jest.useFakeTimers()` / `jest.setSystemTime()`（使ったら `jest.useRealTimers()`） |
| zustand ストア | テストごとに `useStore.setState(initialState, true)` で初期化 |

- 各テスト後に `jest.clearAllMocks()`（`afterEach`）。モックの戻り値はテスト内で明示的に設定し、前のテストに依存させない。
- ネットワークに実際に出るテストは書かない（出たら T）。

## 描画テストの書き方
- 描画は `render`（`@testing-library/react-native`）。Provider（PaperProvider など）が要る場合は `src/test/render.tsx` のラッパーを使う
- 要素の取得は `screen.getByRole` / `getByText` / `getByLabelText` を優先し、最終手段として `getByTestId`（`testID` は maestro と共用するので命名を合わせる）
- ユーザー操作は `userEvent`（`@testing-library/react-native` の `userEvent.setup()`）、無理なら `fireEvent`
- 非同期の表示は `findBy*` / `waitFor` で待つ（固定時間の待機は禁止）
- フックは `renderHook` で検証する
- アサーションは組み込みマッチャー（`toBeVisible`、`toHaveTextContent`、`toBeDisabled` など）を使う

## 実行コマンド・レポート（結果の正本）
- 実行は `npx jest`（`npm test` と同じ）。CI では `npx jest --ci`
- JUnit: `jest-junit` を reporters に設定済み（`--reporters` で上書きしない）。出力 `tests/reports/junit.xml`
- カバレッジ: `npx jest --coverage --coverageDirectory=tests/reports/coverage`
- 型チェックは jest では行われないため、別途 `npx tsc --noEmit` を通しておく
- 結果は仕様書に書き戻さず、JUnit を正本とする

## 雛形
```ts
import { list } from 'aws-amplify/storage';
import { listFiles } from './s3';

jest.mock('aws-amplify/storage', () => ({ list: jest.fn() }));

describe('listFiles', () => {
  afterEach(() => jest.clearAllMocks());

  it('UT-S3-003 一覧を更新日時の降順に並べ、files/ を除いた名前にする', async () => {
    (list as jest.Mock).mockResolvedValue({
      items: [
        { path: 'files/a.txt', size: 10, lastModified: new Date('2026-01-01T00:00:00Z') },
        { path: 'files/b.txt', size: 20, lastModified: new Date('2026-02-01T00:00:00Z') },
      ],
    });
    const result = await listFiles('guest');
    expect(result.map((f) => f.name)).toEqual(['b.txt', 'a.txt']);
  });
});
```

## test-runner 向け：Tの症状カタログと診断方法
失敗時、**出力のアサーション差分・スタックトレース・収集エラーを読んで**分類する（実機確認は不要）。

| 症状 | 分類 | 例 |
|---|---|---|
| ネイティブモジュールをモックしていない | **T** | `Cannot find native module 'ExpoSecureStore'`、`TurboModuleRegistry.getEnforcing(...) could not be found` → `jest.mock` を追加 |
| モックの後始末漏れ・ストア未初期化で、別のテストの結果に依存する | **T** | 単体実行では通るが一括実行で落ちる → `afterEach` で `clearAllMocks` / `setState` |
| 非同期の表示・Promise を待たずに検査している | **T** | `getBy*` で即時取得して失敗、`act(...)` 警告 → `findBy*` / `waitFor` にする |
| Provider で包んでいない | **T** | `useTheme must be used within PaperProvider` 等 → 描画ラッパーを使う |
| 取得方法が実際の要素と合わない | **T** | role・ラベル・testID の推測違い → 対象コンポーネントの JSX を読んで合わせる |
| 仕様書の期待値と実装の挙動が食い違う | **I** | 仕様は降順を期待するが、実装はキー名順のまま返す |
| 収集エラー（import・構文・transform）、依存の欠落 | **E** | `Cannot find module`、`SyntaxError: Unexpected token`（`transformIgnorePatterns` 不足）、jest-expo 未導入 |

T の直し方（test-to-code 向け）：**期待値（expect）は変えず、テスト側の前提（モック・待ち方・取得方法・Provider）を直す**。
