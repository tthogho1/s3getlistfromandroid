# s3access アプリ仕様書（React Native版 ドラフト v2）

> 本書は初版ドラフト（`doc/spec.orig.md`）をレビューし、React Native（Expo）での実装を前提に書き直したものです。
> レビューで見つかった問題点と対応方針は「11. 初版レビュー指摘と対応」にまとめています。

## 1. 概要

| 項目 | 内容 |
|---|---|
| アプリ名 | s3access |
| 目的 | S3上のファイルを一覧表示し、権限に応じて閲覧・アップロード・ダウンロードする |
| 対応OS | iOS / Android（単一コードベース） |
| 実装方式 | React Native（Expo / Development Build）＋ TypeScript |
| 認証 | Amazon Cognito（IDプールのゲストアクセス／ユーザープール経由のGoogleソーシャルログイン） |
| 画面数 | 一覧画面＋メニュー（ボトムシート）＋アップロード進捗パネル |

## 2. 技術スタック

| 用途 | 採用ライブラリ | 備考 |
|---|---|---|
| 基盤 | Expo SDK（最新安定版）＋ `expo-dev-client` | ネイティブモジュールを使うため Expo Go ではなく Development Build を使用 |
| 言語 | TypeScript（strict） | |
| 認証・S3アクセス | AWS Amplify JS v6（`aws-amplify`, `@aws-amplify/react-native`, `@aws-amplify/rtn-web-browser`） | ゲスト資格情報・Googleログイン・資格情報の自動更新・マルチパートアップロードを一括で担う |
| Amplify 必須依存 | `@react-native-async-storage/async-storage`, `@react-native-community/netinfo`, `react-native-get-random-values` | |
| トークン保存 | `expo-secure-store` | Amplify のトークン保存先を差し替えて Keychain / Keystore に保存（4.2参照） |
| ファイル選択 | `expo-document-picker` | `multiple: true`, `type: '*/*'` |
| ダウンロード | `react-native-blob-util` | 進捗取得、Android の MediaStore（Download）保存 |
| 共有（iOS） | `expo-sharing` | 「ファイル」アプリへの保存用に共有シートを表示 |
| UI | `react-native-paper`（Material 3） | ライト／ダークテーマ、Snackbar、ProgressBar |
| 状態管理 | `zustand` | 認証状態・アップロード／ダウンロードキュー |
| アプリ情報 | `expo-application` | バージョン表示 |

## 3. ユーザー種別と権限

| 種別 | 認証状態 | 参照バケット | 可能な操作 |
|---|---|---|---|
| ゲスト | 未ログイン（Cognito IDプールの未認証ID） | ゲスト用バケット | 一覧表示・ダウンロード |
| ログインユーザー | Googleログイン済み（認証済みID） | ログインユーザー用バケット | 一覧表示・アップロード・ダウンロード |

- ゲスト用とログイン用は物理的に別バケットとし、アプリは認証状態に応じて使用バケットを自動で切り替える。
- 対象オブジェクトは各バケットの `files/` プレフィックス配下に限定する（IAM ポリシーの範囲を絞るため）。
- **権限の最終的な強制は IAM ロール側で行う**。アプリ側のボタン非表示はUI上の制御にすぎない（10.2参照）。

## 4. 機能仕様

### 4.1 起動とゲスト利用

1. `Amplify.configure()` を実行する（設定値は8章）。
2. `fetchAuthSession()` で資格情報を取得する。ログイン済みトークンがなければ IDプールの未認証IDで一時クレデンシャルが払い出される（`allowGuestAccess: true`）。
3. `getCurrentUser()` の成否でログイン状態を判定し、使用バケットを決定する。
4. 一覧を取得して表示する。ログインしていなくても一覧表示とダウンロードができる。

### 4.2 Googleログイン

1. メニューの「Googleでログイン」をタップする。
2. `signInWithRedirect({ provider: 'Google' })` を呼び、アプリ内ブラウザ（ASWebAuthenticationSession / Custom Tabs）で Cognito Hosted UI → Google アカウント選択画面を表示する。
3. カスタムURLスキーム（例: `s3access://callback/`）でアプリに戻る。`Hub.listen('auth')` の `signInWithRedirect` イベントで成功を検知する。
4. `fetchAuthSession()` で認証済みIDの一時クレデンシャルを取得し、ログインユーザー用バケットに切り替えて一覧を再取得する。
5. 表示用のアカウント情報（メールアドレス）は `fetchUserAttributes()` で取得する。
6. トークンは `cognitoUserPoolsTokenProvider.setKeyValueStorage()` で `expo-secure-store` を使うカスタムストレージに保存する。
   - **Amplify の既定は AsyncStorage（平文）であり、仕様の「セキュアストレージに保存」を満たさないため差し替えは必須。**
7. キャンセル・失敗時はゲスト状態のまま Snackbar でメッセージを表示する。

### 4.3 ログアウト

1. メニューの「ログアウト」をタップする。
2. 進行中のアップロードがあれば確認ダイアログを表示し、承認されたら全件キャンセルする。
3. `signOut()` を実行し、保存済みトークンを削除する（Hosted UI のセッションも破棄される）。
4. ゲスト状態に戻し、ゲスト用バケットの一覧を再取得する。

### 4.4 一覧取得

- API: `list({ path: 'files/', options: { listAll: true, bucket: { bucketName, region } } })`
- 取得結果を `lastModified` の降順でクライアント側ソートする。
- 表示は `FlatList` で行い、`initialNumToRender` / `onEndReached` による段階的な描画で大量件数でも操作できるようにする。
- **S3 の ListObjectsV2 はキー名順でしか返せないため、「更新日時降順」と「サーバー側ページング」は両立しない**。本版では全件取得→ソート→段階描画とする（11章 指摘1）。
- 表示項目: ファイル名（`files/` を除いたキー）、更新日時、ファイルサイズ。
  - 更新日時: `YYYY/MM/DD HH:mm`（端末のタイムゾーン）
  - サイズ: 1024 単位で B / KB / MB / GB、小数1桁
- `files/` 直下のフォルダ相当（末尾 `/` のキー、サイズ0）は表示しない。
- プル・トゥ・リフレッシュ（`RefreshControl`）に対応する。
- 取得失敗時はエラーメッセージと「再試行」ボタンを表示する。

### 4.5 アップロード（ログイン時のみ）

1. 一覧画面の FAB（＋ボタン）をタップする（ログイン時のみ表示）。
2. `expo-document-picker`（`multiple: true`, `copyToCacheDirectory: true`）でファイルを選択する。形式・サイズの制限は設けない。
3. 選択したファイルごとにアップロードタスクをキューに積み、同時実行数（既定 2）を超えない範囲で順次実行する。
4. 各タスクは以下で実行する。
   ```ts
   const blob = await (await fetch(file.uri)).blob();
   const task = uploadData({
     path: `files/${file.name}`,
     data: blob,
     options: {
       bucket: { bucketName: loginBucket, region },
       contentType: file.mimeType ?? 'application/octet-stream',
       onProgress: ({ transferredBytes, totalBytes }) => { /* 進捗更新 */ },
     },
   });
   await task.result;
   ```
   - 5MB を超えるファイルは Amplify が自動でマルチパートアップロードを行う。
5. 同一キーが存在する場合は上書きする（S3 の標準動作）。
6. 個別キャンセルは `task.cancel()` で行う。マルチパートの途中データは破棄（AbortMultipartUpload）される。
7. 完了・失敗・キャンセル後は、キャッシュにコピーされた一時ファイルを削除する。
8. 1件でも完了したら一覧を再取得する。

### 4.6 ダウンロード

1. 一覧の行タップでダウンロードを開始する。
2. `getUrl({ path, options: { bucket, expiresIn: 900, validateObjectExistence: true } })` で署名付きURLを取得する。
3. `react-native-blob-util` で一時ディレクトリにダウンロードし、`progress` コールバックで進捗を表示する。
4. 保存先
   - **Android**: `MediaCollection.copyToMediaStore({ name, parentFolder: '', mimeType }, 'Download', tmpPath)` で端末の Download フォルダへ保存する。Android 10 以降はストレージ権限不要。Android 9 以下は `WRITE_EXTERNAL_STORAGE` を要求する。
   - **iOS**: アプリの Documents ディレクトリへ移動し、完了後に `expo-sharing` の共有シートを開ける導線を出す。あわせて Info.plist に `UIFileSharingEnabled` と `LSSupportsOpeningDocumentsInPlace` を設定し、「ファイル」アプリの「このiPhone内 > s3access」から参照できるようにする。
5. 完了後は Snackbar で保存先を通知する（例: 「ダウンロードに保存しました: report.pdf」）。iOS は「共有」アクション付き。
6. 同名ファイルが保存先にある場合、Android は MediaStore の自動リネーム、iOS は ` (1)` を付与して保存する。

## 5. 画面仕様

### 5.1 一覧画面

- ヘッダー: タイトル「s3access」、右上にメニューボタン、ログイン状態のバッジ（ゲスト／ログイン中）
- 本体: ファイル一覧（`FlatList`）、プル・トゥ・リフレッシュ
- 行: ファイル名（1行省略表示）、更新日時、サイズ。タップでダウンロード。ダウンロード中は行内に進捗バーを表示
- 空状態: 「ファイルがありません」
- エラー状態: エラーメッセージ＋「再試行」ボタン
- ログイン時のみ右下に FAB（アップロード）を表示

### 5.2 メニュー（ボトムシート）

- 未ログイン時: 「Googleでログイン」
- ログイン時: アカウント表示（メールアドレス）と「ログアウト」
- アプリ情報: バージョン（`expo-application` の `nativeApplicationVersion` と `nativeBuildVersion`）

### 5.3 アップロード進捗パネル

- アップロードが1件以上あると画面下部に折りたたみ式パネルを表示する。
- ファイルごとに ファイル名・進捗率（0〜100%）・状態（待機中／送信中／完了／失敗／キャンセル）を表示する。
- 送信中・待機中は「キャンセル」、失敗は「再試行」ボタンを表示する。
- 全件が終了状態になったら「クリア」で消去できる。

## 6. エラー・例外仕様

| 状況 | 判定方法 | アプリの動作 |
|---|---|---|
| ネットワーク未接続 | NetInfo / 通信例外 | エラー表示と再試行ボタン |
| 認証期限切れ | 資格情報取得の失敗 | Amplify が自動更新。更新失敗時は `signOut()` してゲスト状態へ戻し、その旨を通知 |
| 権限不足（403） | `AccessDenied` | 「この操作は許可されていません」と表示 |
| ファイル不存在（404） | `NotFound`（`validateObjectExistence`） | 「ファイルが見つかりません」と表示し、一覧を再取得 |
| アップロード中断 | ユーザーキャンセル | キャンセル扱いとし、途中データは破棄 |
| 容量・通信エラー | 上記以外の例外 | ファイル単位で失敗表示し、再試行可能にする |
| アプリのバックグラウンド移行 | AppState | 進行中の転送は継続を保証しない。中断した場合は失敗として再試行可能にする |

## 7. 非機能仕様

- オフライン対応は行わない（常に最新を S3 から取得）。
- 通信は HTTPS のみ（Amplify / 署名付きURLは HTTPS）。Android は `usesCleartextTraffic=false`。
- 認証情報（アクセスキー等）はコードに埋め込まない。資格情報は Cognito から都度払い出し、トークンはセキュアストレージで管理する。
- 一覧は大量ファイルでも操作できるよう段階描画する（目安: 1万件までを性能目標とする）。
- 表示言語は日本語。
- ライト／ダークテーマは端末設定に追従する（`useColorScheme`）。
- ログに署名付きURL・トークンを出力しない。

## 8. アプリ設定値

`app.config.ts` の `extra`（または `EXPO_PUBLIC_*` 環境変数）で環境ごとに切り替える。いずれも秘密情報ではないが、コード中に直書きせず設定ファイルで管理する。

| 項目 | 例 |
|---|---|
| リージョン | `ap-northeast-1` |
| ゲスト用バケット名 | `s3access-guest-xxxx` |
| ログインユーザー用バケット名 | `s3access-user-xxxx` |
| Cognito ユーザープールID | `ap-northeast-1_XXXX` |
| Cognito アプリクライアントID | `xxxxxxxx` |
| Cognito IDプールID | `ap-northeast-1:xxxx-...` |
| Cognito ドメイン（Hosted UI） | `xxxx.auth.ap-northeast-1.amazoncognito.com` |
| サインイン／サインアウトのリダイレクトURI | `s3access://callback/`, `s3access://signout/` |
| OAuth スコープ | `openid`, `email`, `profile` |
| 一覧の段階描画件数 | 50 |
| アップロード同時実行数 | 2 |

Google の OAuth クライアントID／シークレットは Cognito のIDプロバイダー設定側に登録し、アプリには持たせない。

## 9. ソース構成（案）

```
src/
  app/                 # 画面（App.tsx, ListScreen）
  components/          # FileRow, MenuSheet, UploadPanel など
  config/              # 設定値読み込み、Amplify 設定
  services/
    auth.ts            # ログイン・ログアウト・状態判定
    secureTokenStorage.ts  # expo-secure-store による KeyValueStorage 実装
    s3.ts              # list / getUrl / uploadData のラッパー（バケット切替を集約）
    download.ts        # react-native-blob-util による保存処理（OS別）
  stores/
    authStore.ts
    transferStore.ts   # アップロード・ダウンロードのキューと進捗
  utils/               # 日付・サイズのフォーマット、エラー分類
```

## 10. AWS 側の前提（アプリ動作に必要な最低限）

### 10.1 Cognito

- IDプール: 未認証IDを有効化（ゲスト用）。認証プロバイダーにユーザープールを設定。
- ユーザープール: Google をフェデレーションIDプロバイダーとして追加。Hosted UI（マネージドログイン）を有効化し、8章のリダイレクトURIを登録。

### 10.2 IAM ロール

| ロール | 許可するアクション | リソース |
|---|---|---|
| 未認証ロール | `s3:ListBucket`（条件 `s3:prefix` = `files/*`）, `s3:GetObject` | ゲスト用バケットのみ |
| 認証済みロール | `s3:ListBucket`, `s3:GetObject`, `s3:PutObject`, `s3:AbortMultipartUpload`, `s3:ListMultipartUploadParts` | ログインユーザー用バケットのみ |

### 10.3 S3

- パブリックアクセスはすべてブロック。
- ライフサイクルルールで「不完全なマルチパートアップロードを 1 日後に削除」を設定（キャンセルやアプリ強制終了で残るパーツの課金対策）。
- ネイティブアプリからのアクセスのため CORS 設定は不要。

## 11. 初版レビュー指摘と対応

| # | 指摘 | 重要度 | 対応 |
|---|---|---|---|
| 1 | 「更新日時降順」と「ページング」は S3 の一覧APIでは両立しない（ListObjectsV2 はキー名順のみ） | 高 | 全件取得→クライアントソート→段階描画に変更。件数が性能目標を超える場合は DynamoDB 等でインデックスを持つ方式を別途検討 |
| 2 | Googleアカウントさえあれば誰でもログインでき、アップロード権限を得てしまう | 高 | 許可ユーザーの制限方法を決める必要あり（12章） |
| 3 | ログインユーザー用バケットを全ユーザーで共有し、同名は上書き → 他人のファイルを上書きできる | 高 | 共有前提で良いか、ユーザー別プレフィックスにするか要確認（12章） |
| 4 | RN 版 Amplify の既定トークン保存先は AsyncStorage（平文）で、「セキュアストレージ保存」を満たさない | 中 | `expo-secure-store` によるカスタムストレージに差し替え（4.2） |
| 5 | Android 10 以降は Download フォルダへ直接書き込めない（Scoped Storage） | 中 | MediaStore 経由で保存（4.6） |
| 6 | iOS の「ファイル」アプリへの共有方法が未定義 | 中 | Documents 保存＋ファイル共有有効化＋共有シート（4.6） |
| 7 | マルチパートのキャンセル・強制終了で不完全パーツが残り課金される | 中 | アプリ側で Abort、S3 側でライフサイクルルール（10.3） |
| 8 | 「サイズ上限なし」はモバイル端末の空き容量・転送時間の制約を受ける。ピッカーがキャッシュへコピーするため一時的に容量を2倍使う | 低 | 一時ファイルを即削除。上限なしの方針は維持するが、端末空き容量不足はエラー扱い |
| 9 | IAM ロールの権限範囲が未記載（アプリのUI制御だけでは権限を守れない） | 中 | 10.2 に最低限の権限を記載 |
| 10 | 認証期限切れ時に「ゲスト状態へ戻す」際、進行中のアップロードの扱いが未定義 | 低 | 失敗扱いとし、再ログイン後に再試行可能 |
| 11 | 初版末尾に会話の問いかけ文が残っていた | 低 | 削除し、12章の未確定事項に移動 |

## 12. 未確定事項

1. **ログイン可能なユーザーの制限方法**（例: Cognito の Pre sign-up Lambda で許可リスト／特定ドメインのみ許可）
2. **ログインユーザー用バケットの共有範囲**（全員共有か、`files/{identityId}/` のようにユーザー別に分けるか）
3. バケット名をアプリに固定で埋め込むか、設定画面などで指定させるか（本版はビルド時固定を前提）
4. 一覧件数の上限想定（1万件を超える場合は一覧方式の見直しが必要）
5. アップロード・ダウンロードの同時実行数（本版の既定値: アップロード 2、ダウンロード 1）
6. バックグラウンド転送の要否（必要なら OS ネイティブのバックグラウンド転送の導入が必要で、工数が大きく増える）
7. ログアウト後に再ログインする際、毎回 Google のアカウント選択を出すか（Google 側セッションの扱い。要検証）
8. カラーテーマ・ロゴ
