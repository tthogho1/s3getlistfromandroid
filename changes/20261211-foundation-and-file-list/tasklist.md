# タスクリスト: 基盤構築と一覧表示（ゲスト）

作成日: 2026-12-11
ステータス: 完了

## 機能概要

まだコードがないため、Expo プロジェクトの土台を作る。そのうえで、ゲストとしてバケットのファイル一覧を見られるところまでを実装する。

- **土台**: Expo プロジェクト、Lint・フォーマッタ・型チェック・Jest、CI（`ci.yml`、`build-android.yml`）、Amplify の初期化（トークンの保存先をセキュアストレージにする設定を含む）
- **対象機能**
  - F-01 起動・ゲスト利用: 保存済みトークンからログイン状態を判定するところまで
  - F-04 一覧表示
  - F-08 バケット設定
  - F-09 メニュー: バケット設定への導線とバージョン表示だけ
  - F-10 エラー通知: 一覧取得時のエラーだけ
- **次回以降の /feature に回すもの**
  - ログイン・ログアウト（F-02、F-03、Hub イベント、認証切れの処理）
  - ダウンロード（F-05）
  - アップロード（F-06、F-07、transferStore、tempFileService、ConfirmDialog）

## 受け入れ条件

- **一覧の表示**: ゲスト状態で、ゲスト用バケットの `files/` 配下が、更新日時の降順で表示される。
  - 各行に、ファイル名、`YYYY/MM/DD HH:mm` 形式の更新日時、1024 単位で小数 1 桁のサイズが出る。
  - 末尾が `/` のキーは表示されない。
- **一覧の状態**: 次のとおり表示が切り替わる。
  - 0 件のとき: 「ファイルがありません」
  - バケット名が未設定のとき: 「バケット名を設定してください」と「バケット設定へ」
  - 取得に失敗したとき: エラー種別ごとのメッセージと「再試行」（ACCESS_DENIED と BUCKET_NOT_FOUND では「バケット設定へ」も出す）
  - プル・トゥ・リフレッシュで再取得できる。
- **バケット設定**
  - 2 項目を命名規則（ACT-03）で検証し、違反した項目にはエラーを出して保存しない。
  - 保存すると、次回起動後も値が残る。保存後は一覧画面に戻り、一覧を再取得して「保存しました」と通知する。
- **メニュー**: 「バケット設定」とバージョン表示があり、設定画面へ遷移できる。
- **品質チェック**: `npx eslint .`、`npx tsc --noEmit`、`npx jest --ci` がすべて通る。CI（`ci.yml`）にも同じ内容を定義する。
- **バケット指定方式の確認（詳細設計 0 章 #1）**: Amplify に仮のバケット名を登録したまま、呼び出しのたびにバケットを指定すれば実際のバケットの一覧を取れることを、Development Build で確認する。
  - この確認には AWS 環境と実機（またはエミュレータ）が必要なので、ユーザーに実施してもらう。

## タスク

### グループ1: プロジェクト土台（直列）

- [x] T1: Expo プロジェクトの作成（`blank-typescript` テンプレートを一時フォルダに作り、ルートへ移す）。`src/app` を使う Expo Router の構成にし、依存パッケージを `npx expo install` で追加する
- [x] T2: `app.config.ts`（scheme `s3access`、`com.example.s3access` と `.dev`、`minSdkVersion` 26、cleartext 通信なし、plugins、extra）、`eas.json`（development / preview、remote の版数管理）、`.env.example`、`.gitignore`
- [x] T3: `tsconfig.json`（strict、パスエイリアス `@/*`）、ESLint（eslint-config-expo、`no-console`、レイヤーごとの import 制限）、Prettier、Jest（jest-expo、jest-junit、`jest.setup.ts` でネイティブモジュールをモック）、npm scripts
- [x] T4: `.github/workflows/ci.yml`（lint、tsc、jest、JUnit とカバレッジの保存、`npm audit --omit=dev` は警告のみ）、`build-android.yml`

### グループ2: 型・定数・ユーティリティ（T3 完了後。並行実行可能）

- [x] T5: `src/types/index.ts`（詳細設計 2-2 のシグネチャ）
- [x] T6: `src/config/constants.ts`、`src/constants/messages.ts`、`src/constants/testIds.ts`（5-1、5-3、5-4。今回使う分と将来の分をまとめて定義する）
- [x] T7: `src/utils/format.ts`（formatDateTime、formatSize）
- [x] T8: `src/utils/s3Key.ts`（toObjectKey、toDisplayName、isFolderKey）
- [x] T9: `src/utils/validateBucketName.ts`（ACT-03）
- [x] T10: `src/utils/errors.ts`（AppError、classifyError（ACT-02）、toMessage）
- [x] T11: `src/utils/logger.ts`（JSON 1 行の出力、レベルの抑制、マスク処理）

### グループ3: 設定・サービス（グループ2 完了後。並行実行可能）

- [x] T12: `src/config/env.ts`（必須値のチェック）
- [x] T13: `src/services/secureTokenStorage.ts`（キーのエンコード、値の分割、index キー）
- [x] T14: `src/config/amplifyConfig.ts`（`Amplify.configure` に仮のバケット名を登録し、トークンの保存先を差し替える）（T12、T13 の後）
- [x] T15: `src/services/authService.ts`（今回は `getAuthState` だけ）
- [x] T16: `src/services/settingsRepository.ts`（スキーマの検証、不正な値は空にフォールバック）
- [x] T17: `src/services/s3Service.ts`（`resolveBucket` と `listFiles`）
- [x] T18: `src/services/networkService.ts`

### グループ4: ストア（グループ3 完了後。並行実行可能）

- [x] T19: `src/stores/snackbarStore.ts`
- [x] T20: `src/stores/settingsStore.ts`
- [x] T21: `src/stores/authStore.ts`（今回は `initialize` だけ。status と email を持つ）
- [x] T22: `src/stores/fileListStore.ts`（requestSeq で古い結果を捨てる、bucketNotSet 状態）（T20、T21 の後）

### グループ5: 画面・コンポーネント（グループ4 完了後）

- [x] T23: コンポーネント（`HeaderBar`、`FileRow`、`ListStateView`、`AppSnackbar`、`MenuSheet`（バケット設定とバージョン表示のみ））（並行実行可能）
- [x] T24: `src/app/_layout.tsx`（起動処理 SEQ-01 から転送関連を除いたもの、PaperProvider とテーマの追従、Error Boundary、env 欠落時の表示）
- [x] T25: `src/app/index.tsx`（SCR-01: 一覧、各状態の表示、プル・トゥ・リフレッシュ、認証状態とバケット設定の変化で再取得）
- [x] T26: `src/app/settings.tsx`（SCR-02: SEQ-07 から確認ダイアログを除いたもの）、`src/app/+not-found.tsx`

### グループ6: 検証（グループ5 完了後）

- [x] T27: `npx eslint .`、`npx tsc --noEmit`、`npx jest --ci`（テストがない状態でも通ることの確認）をすべて通す
- [x] T28: Development Build での動作確認と、詳細設計 0 章 #1 の検証手順を README にまとめてユーザーに渡す（実行はユーザー。AWS 環境と端末が必要なため）

## 参照ドキュメント

- 要件定義: `docs/specs/requirements-definition.md`
- 基本設計: `docs/specs/basic-design.md`
- 詳細設計: `docs/specs/detailed-design.md`
