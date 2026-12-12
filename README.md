# s3access

S3 バケットのファイル一覧を表示・ダウンロード・アップロードする Android アプリ（Expo / React Native）。
設計は `docs/specs/` を参照してください（要件定義 → 基本設計 → 詳細設計）。

現在の実装範囲（`changes/20261211-foundation-and-file-list/`、`changes/20261212-folder-browsing/`）: 起動・ゲスト認証・トークン復元・バケット設定・ファイル一覧（バケット全体のフォルダ閲覧）・メニュー（設定とバージョン表示）。
ログイン / ログアウト、ダウンロード、アップロードは今後の機能追加で実装します。

## 前提

- Node.js 22
- Android 実機またはエミュレータ（Android 8.0 / API 26 以上）
- Expo アカウント（EAS Build を使う場合）
- AWS 側の準備（基本設計 付録 A）: Cognito ユーザープール / ID プール、IAM ロール、S3 バケット。AWS 側に Amplify の設定は不要です。

## セットアップ

```bash
npm ci
cp env.example .env.local   # 値を記入する。.env.local はコミットしない
```

`.env.local` には `EXPO_PUBLIC_*` の 5 項目（リージョン、ユーザープール ID、クライアント ID、ID プール ID、OAuth ドメイン）だけを書きます。
AWS のアクセスキー、クライアントシークレット、`EXPO_TOKEN` は絶対に書かないでください（アプリに同梱されます）。

## 開発コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run lint` | ESLint（Prettier 含む） |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Jest（結果は `tests/reports/junit.xml`） |
| `npm run android` | 開発サーバーを起動して Android で開く |

## Development Build での動作確認

本アプリはネイティブモジュール（SecureStore、Amplify の RN モジュールなど）を使うため、Expo Go では動きません。Development Build を使います。

```bash
npx eas build --platform android --profile development   # APK を作成して端末にインストール
npx expo start --dev-client
```

ローカルでビルドする場合は `npx expo run:android` でも構いません（`android/` フォルダが生成されますが、手で編集しないでください）。

### 確認手順（詳細設計 0 章 #1: 実行時のバケット切り替え）

`Amplify.configure` には仮のバケット名を登録し、S3 操作ごとにバケットを指定する方式が実機で効くことを確認します。

1. アプリを起動し、一覧画面に「バケットが未設定」の案内が出ることを確認する。
2. 右上メニュー →「設定」で、ゲスト用バケット名に **テスト環境の** バケット名を入力して保存する（本番バケットは使わない）。
3. 一覧画面に戻り、バケットのルート直下のフォルダ（名前順）とファイル（更新日時の新しい順）が表示されることを確認する（詳細設計 0 章 #9: `path: ''` でのルートの一覧）。フォルダをタップして中身が出ること、パスバー・「上へ」・Android の戻るボタンで戻れることも確認する。
4. 存在しないバケット名に変更して保存し、「バケットが見つからない」旨のエラーと「設定」ボタンが表示されることを確認する。
5. 正しいバケット名に戻すと再び一覧が表示されることを確認する。

手順 3 で一覧が出ず、仮のバケット名（`s3access-placeholder`）に対するエラーになる場合は、呼び出しごとの指定が効いていません。
その場合は詳細設計 0 章 #1 のとおり、`src/config/amplifyConfig.ts` で設定保存時に `Amplify.configure` を呼び直す方式に切り替えます。

### その他の確認

- 機内モードで一覧を開き、ネットワークエラーが表示され、「再試行」で回復すること。
- 一覧を下に引っ張ると再取得されること。
- メニューの「バージョン」にアプリのバージョンとビルド番号が表示されること。

## CI / 配布

- `.github/workflows/ci.yml`: PR と main への push で lint・型チェック・テストを実行します。
- `.github/workflows/build-android.yml`: 手動実行または `v*` タグで EAS Build（preview の APK）を実行します。
  GitHub の Secrets に `EXPO_TOKEN` を登録してください。
  `EXPO_PUBLIC_*` の 5 項目は、クラウドビルドに GitHub の環境変数が引き継がれないため、EAS の環境変数に登録します（`eas.json` の各プロファイルが `environment` で参照します）。

  ```bash
  npx eas env:create --environment preview --name EXPO_PUBLIC_AWS_REGION --value ap-northeast-1 --visibility plaintext
  # 残りの 4 項目も同様に登録する。development プロファイルを使う場合は --environment development にも登録する
  ```
