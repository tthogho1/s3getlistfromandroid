# 基本設計書: s3access

| 項目 | 内容 |
| --- | --- |
| 版数 | 1.0（ドラフト） |
| 作成日 | 2026-12-11 |
| 入力資料 | `docs/specs/requirements-definition.md`（承認済み）、`doc/spec.md`（v2） |

## 0. 設計方針と今回のリリース範囲

- **今回のリリースは Android だけを対象とする。**
  - ビルド、配布、テスト（単体・結合・総合）、実機検証は、すべて Android に限る。
- **iOS は、将来対応できる構成を保つ。**
  - コードベースは iOS / Android 共通（React Native / Expo）とし、iOS 固有のライブラリや処理を排除しない。
  - iOS 固有の処理（ダウンロードの保存先、共有シート）は本書に設計として残す。ただし、実装と検証は iOS 対応時に行う（8-1）。
- **自前の API サーバーと DB は持たない。**
  - アプリから AWS Amplify JS v6 を介して、Amazon Cognito と Amazon S3 を直接呼ぶ。
- **権限は IAM ロールで強制する。**
  - アプリの UI での出し分け（アップロードボタンの表示など）は、利用者の利便のための制御にすぎない。
- **AWS 側の準備（Cognito、IAM、S3 バケット）はスコープ外とする。**
  - 本書では、アプリが前提とする AWS 側の設定だけを記載する（7-2、付録 A）。

### 要件とのトレーサビリティ

| 要件 ID | 機能 | 設計箇所 |
| --- | --- | --- |
| F-01 | 起動・ゲスト利用 | 2-3 SCR-01、7-3 起動シーケンス、7-6 |
| F-02 | Google ログイン | 2-3 MOD-01、7-3、7-4 |
| F-03 | ログアウト | 2-3 MOD-01、7-3 |
| F-04 | 一覧表示 | 2-3 SCR-01、3-1 |
| F-05 | ダウンロード | 2-3 SCR-01、3-1、7-5 |
| F-06 | アップロード | 2-3 SCR-01、3-1、7-5 |
| F-07 | アップロード進捗管理 | 2-3 SCR-01（アップロード進捗パネル） |
| F-08 | バケット設定 | 2-3 SCR-02、6-3 |
| F-09 | メニュー | 2-3 MOD-01 |
| F-10 | エラー通知 | 1-6、2-3 の各画面 |

---

## 1. アーキテクチャ設計

### 1-1. システム構成

Android アプリ（React Native / Expo）から、AWS Amplify を介して Amazon Cognito で一時的な AWS 資格情報を取得し、Amazon S3 に直接アクセスする構成とする。

- **ゲスト**: Cognito ID プールの未認証 ID を使う。
- **ログインユーザー**: Google アカウントを Cognito ユーザープールにフェデレーションしてログインし、ID プールの認証済み ID を使う。
- **バケット**: アクセス先のバケット名は、利用者がアプリの設定画面で入力した値を使う。設定値は端末内に保存する。

```mermaid
graph TB
  User[利用者] --> App[s3access アプリ<br/>React Native / Expo]

  subgraph Device[Android 端末]
    App
    SS[(セキュアストレージ<br/>Android Keystore)]
    AS[(AsyncStorage<br/>バケット設定)]
    DL[(Download フォルダ<br/>MediaStore)]
  end

  subgraph AWS[AWS（事前に用意）]
    UP[Cognito<br/>ユーザープール<br/>Hosted UI]
    IP[Cognito<br/>ID プール]
    S3G[(S3<br/>ゲスト用バケット)]
    S3U[(S3<br/>ログインユーザー用バケット)]
  end

  Google[Google アカウント]

  App -->|トークン保存| SS
  App -->|バケット名保存| AS
  App -->|ダウンロード保存| DL
  App -->|OAuth 2.0 + PKCE / HTTPS| UP
  UP -->|フェデレーション| Google
  App -->|一時資格情報の取得 / HTTPS| IP
  App -->|SigV4 署名付きリクエスト / HTTPS| S3G
  App -->|SigV4 署名付きリクエスト / HTTPS| S3U
```

### 1-2. ソフトウェア構成

| コンポーネント | 製品・技術 | バージョン | 役割 |
| --- | --- | --- | --- |
| アプリ基盤 | React Native / Expo（Development Build、`expo-dev-client`） | Expo SDK の最新安定版 | UI とロジックを iOS / Android で共通化する |
| 画面遷移 | Expo Router | Expo SDK に同梱される版 | ファイルベースのルーティング |
| 言語 | TypeScript（strict） | 5.x | アプリの実装 |
| 認証・AWS アクセス | AWS Amplify JS（`aws-amplify`、`@aws-amplify/react-native`、`@aws-amplify/rtn-web-browser`） | v6 | Cognito 認証、S3 の一覧・アップロード・署名付き URL の発行 |
| 認証基盤 | Amazon Cognito（ユーザープール、ID プール） | — | Google ログイン、ゲスト用とログイン用の一時資格情報 |
| ストレージ | Amazon S3 | — | ファイルの保存 |
| 端末内の機密保存 | `expo-secure-store`（Android Keystore） | — | 認証トークンの保存 |
| 端末内の設定保存 | `@react-native-async-storage/async-storage` | — | バケット設定の保存。Amplify の必須依存でもある |
| ダウンロード | `react-native-blob-util` | — | 進捗付きのダウンロード、MediaStore への保存 |
| ファイル選択 | `expo-document-picker` | — | アップロードするファイルの選択 |
| UI | `react-native-paper`（Material 3） | — | 画面部品、テーマ、Snackbar、ProgressBar |
| 状態管理 | `zustand` | — | 認証状態、バケット設定、一覧、転送キュー |
| 通信状態 | `@react-native-community/netinfo` | — | 未接続の判定。Amplify の必須依存でもある |
| アプリ情報 | `expo-application` | — | バージョンとビルド番号の表示 |
| 共有（iOS 対応時） | `expo-sharing` | — | iOS の共有シート。今回は未使用 |
| ビルド・配布 | EAS Build | — | Android APK のビルドと内部配布 |

### 1-3. ネットワーク構成

- アプリから AWS の各サービスと Google への通信は、すべてインターネット経由の HTTPS（443）で行う。
- 自前のサーバーを持たないため、ファイアウォールや DMZ などの構成は対象外とする。
- アクセス制御は、Cognito が払い出す一時資格情報（有効期限 1 時間。Amplify が自動で更新する）と IAM ポリシーで行う。
- Android は平文通信を無効にする（`usesCleartextTraffic=false`）。

```mermaid
graph LR
  Device[Android 端末<br/>モバイル回線 / Wi-Fi]
  Device -->|HTTPS 443| HostedUI[Cognito Hosted UI<br/>xxxx.auth.region.amazoncognito.com]
  Device -->|HTTPS 443| CognitoIdp[Cognito ユーザープール<br/>cognito-idp.region.amazonaws.com]
  Device -->|HTTPS 443| CognitoId[Cognito ID プール<br/>cognito-identity.region.amazonaws.com]
  Device -->|HTTPS 443| S3[S3<br/>bucket.s3.region.amazonaws.com]
  HostedUI -->|リダイレクト| GoogleAuth[Google 認証画面<br/>accounts.google.com]
  HostedUI -.->|s3access://callback/| Device
```

### 1-4. アプリケーション機能構成

| ID | 機能名 | 概要 | 実装方式 |
| --- | --- | --- | --- |
| F-01 | 起動・ゲスト利用 | 起動時に資格情報を取得し、認証状態に応じたバケットの一覧を表示する | アプリ + Cognito ID プール |
| F-02 | Google ログイン | Hosted UI 経由で Google ログインし、ログインユーザー用バケットへ切り替える | アプリ + Cognito（ユーザープール、ID プール）+ Google |
| F-03 | ログアウト | トークンを破棄してゲストへ戻る | アプリ + Cognito |
| F-04 | 一覧表示 | `files/` 配下を全件取得し、更新日時の降順で段階的に描画する | アプリ + S3 |
| F-05 | ダウンロード | 署名付き URL で取得し、Download フォルダに保存する | アプリ + S3 + Android MediaStore |
| F-06 | アップロード | ファイルを選択し、キューで順次アップロードする（必要ならマルチパート） | アプリ + S3 |
| F-07 | アップロード進捗管理 | 進捗表示、キャンセル、再試行、クリア | アプリ |
| F-08 | バケット設定 | バケット名 2 件を入力・検証し、保存する | アプリ + AsyncStorage |
| F-09 | メニュー | ログイン、ログアウト、アカウント、設定への導線、バージョン | アプリ |
| F-10 | エラー通知 | 例外を分類し、メッセージと復旧の導線を出す | アプリ |

#### アプリ内のレイヤー構成

次の依存方向を守る。

```
画面（app/） → コンポーネント（components/） → ストア（stores/） → サービス（services/） → Amplify / ネイティブモジュール
                                                              ↘ ユーティリティ（utils/）
```

| レイヤー | 責務 | 主な要素 |
| --- | --- | --- |
| 画面 | ルーティング、画面単位のレイアウト | 一覧画面、バケット設定画面 |
| コンポーネント | 表示と操作の受け付け | ファイル行、メニュー、アップロード進捗パネル、確認ダイアログ |
| ストア（zustand） | アプリの状態と、状態遷移のルール | 認証ストア、設定ストア、一覧ストア、転送ストア |
| サービス | 外部（Amplify、OS）呼び出しのラッパー | 認証サービス、S3 サービス、ダウンロード保存サービス、トークン保存、設定保存 |
| ユーティリティ | 副作用のない純粋関数 | 日時・サイズの整形、バケット名の検証、エラー分類、S3 キーの組み立て |

- **S3 キーの組み立て**（`files/` プレフィックスの付与・除去）は、ユーティリティの 1 か所に集約する。将来ユーザー別フォルダ（O-07）を追加するときに、変更箇所を限定するためである。
- **バケットの決定**（認証状態 × 設定値 → 使用するバケット名）は、S3 サービスの 1 か所に集約する。画面やコンポーネントはバケット名を直接扱わない。

### 1-5. 技術スタック

プロジェクト固有のツール選定の正本とする。CLAUDE.md には技術スタックを書かず、本節を参照させる。

| 区分 | 採用技術 | 備考 |
| --- | --- | --- |
| 言語 | TypeScript（strict） | |
| アプリ FW | React Native / Expo（Development Build）、Expo Router | Amplify のネイティブモジュールを使うため、Expo Go では動かない |
| 主要ライブラリ | AWS Amplify JS v6、react-native-paper、zustand、react-native-blob-util、expo-secure-store、expo-document-picker、AsyncStorage、NetInfo、expo-application | 1-2 参照 |
| クラウド | Amazon Cognito（ユーザープール、ID プール、Google IdP）、Amazon S3 | 事前に用意されている前提 |
| 単体・結合テスト（実行手段） | Jest（jest-expo + React Native Testing Library）、jest-junit | ロジック、フック、コンポーネントのテスト。AWS とネイティブモジュールはモックする（`jest-conventions` スキル） |
| 結合・総合テスト（実行手段） | Maestro | Android エミュレータまたは実機で、アプリを操作する E2E テスト（`maestro-conventions` スキル） |
| Lint / フォーマッタ | ESLint（`eslint-config-expo`）、Prettier。型チェックは `tsc --noEmit` | ESLint は、Claude Code の編集後フック（`.claude/hooks/lint-check.sh`）でも検査する |
| CI | GitHub Actions | 1-7 参照 |
| ビルド・配布 | EAS Build（Android APK、内部配布） | 7-9 参照 |
| 対応 OS | Android 8.0（API 26）以上 | iOS は今回対象外。将来対応時は iOS 18 以上とする |

> テストレベル（単体・結合・総合）と実行ツールは 1 対 1 ではない。ツールは、各テストケースの実行手段として選ぶ。

### 1-6. エラー処理の方式

各サービスで発生した例外は、ユーティリティのエラー分類関数で次の**アプリエラー種別**に変換する。画面は種別だけを見てメッセージと復旧の導線を決める（F-10）。

| アプリエラー種別 | 判定元（Amplify / S3 / OS の例外） | 表示メッセージ | 復旧の導線 |
| --- | --- | --- | --- |
| `NETWORK` | NetInfo が未接続、または通信例外（`NetworkError` など） | 「ネットワークに接続できません」 | 再試行ボタン |
| `AUTH_EXPIRED` | 資格情報・トークンの更新失敗（`NotAuthorizedException` など） | 「ログインの有効期限が切れました。ゲストとして表示します」 | ログアウトしてゲストへ戻る（自動） |
| `ACCESS_DENIED` | S3 の 403 / `AccessDenied` | 「この操作は許可されていません。バケット名が正しいか確認してください」 | 設定画面への導線 |
| `BUCKET_NOT_FOUND` | S3 の `NoSuchBucket` | 「バケットが見つかりません」 | 設定画面への導線 |
| `OBJECT_NOT_FOUND` | `getUrl` の存在確認で `NotFound` / 404 | 「ファイルが見つかりません」 | 一覧を自動で再取得 |
| `CANCELED` | ユーザーによるキャンセル（Amplify の `isCancelError`） | なし（状態を「キャンセル」にする） | — |
| `STORAGE_FULL` | 端末の空き容量不足（書き込み例外） | 「端末の空き容量が不足しています」 | ファイル単位で再試行 |
| `BUCKET_NOT_SET` | 使用するバケット名が未設定（アプリ内の判定） | 「バケット名を設定してください」 | 設定画面への導線 |
| `UNKNOWN` | 上記以外 | 「エラーが発生しました」＋エラーコード | 再試行ボタン、またはファイル単位で再試行 |

- エラーメッセージとログには、署名付き URL、トークン、資格情報を含めない（7-8）。

### 1-7. CI（GitHub Actions）

| ワークフロー | トリガー | 処理内容 |
| --- | --- | --- |
| `ci.yml`（品質チェック） | Pull Request、`main` への push | ① `npm ci`<br/>② `npx eslint .`<br/>③ `npx tsc --noEmit`<br/>④ `npx jest --ci --coverage`<br/>⑤ JUnit（`tests/reports/junit.xml`）とカバレッジをアーティファクトとして保存し、テスト結果を PR に表示する |
| `e2e-android.yml`（E2E） | 手動実行（`workflow_dispatch`） | ① EAS Build でテスト用 APK をビルドする（またはビルド済み APK を取得する）<br/>② Android エミュレータを起動してインストールする<br/>③ `maestro test` を実行し、JUnit と証跡（`tests/evidence/`）を保存する |
| `build-android.yml`（配布ビルド） | 手動実行、またはタグ `v*` の push | `eas build --platform android --profile preview`。内部配布用 APK を作る |

- **シークレット**: `EXPO_TOKEN`、テスト環境の `EXPO_PUBLIC_*` の設定値は、GitHub の Secrets / Variables で渡す。
- **E2E の範囲**: Google ログイン画面は外部の画面で、CI 上では不安定（ボット判定など）である。そのため CI の E2E では、ゲストで実行できるフロー（一覧、ダウンロード、バケット設定）だけを実行する。ログインが必要なフロー（アップロード、ログアウト）は `login` タグを付け、ローカルの実機・エミュレータで手動実行する。
- **AWS 環境**: E2E はテスト用の AWS 環境（テスト用バケットと Cognito）に対して実行し、本番バケットには実行しない。

---

## 2. 画面設計

### 2-1. 画面一覧

| ID | 画面名 | 種別 | 概要 | 遷移元 | 遷移先 |
| --- | --- | --- | --- | --- | --- |
| SCR-01 | ファイル一覧画面 | 画面（ルート） | 認証状態に応じたバケットの一覧表示、ダウンロード、アップロード、進捗パネル | 起動、SCR-02 | SCR-02、MOD-01、DLG-01 |
| SCR-02 | バケット設定画面 | 画面（スタック） | ゲスト用とログインユーザー用のバケット名の入力と保存 | SCR-01（空状態・エラー状態の導線）、MOD-01 | SCR-01、DLG-01 |
| MOD-01 | メニュー | ボトムシート | ログイン／ログアウト、アカウント表示、バケット設定への導線、バージョン | SCR-01（ヘッダーのメニューボタン） | SCR-01、SCR-02、DLG-01、外部（Hosted UI） |
| DLG-01 | 確認ダイアログ | ダイアログ | 進行中・待機中のアップロードがあるときの、ログアウトまたはバケット変更の確認 | MOD-01、SCR-02 | 呼び出し元 |
| EXT-01 | Google ログイン画面 | 外部（アプリ内ブラウザ: Custom Tabs） | Cognito Hosted UI と Google のアカウント選択 | MOD-01 | SCR-01 |
| EXT-02 | ファイル選択画面 | 外部（OS のドキュメントピッカー） | アップロードするファイルの選択 | SCR-01（＋ボタン） | SCR-01 |

### 2-2. 画面遷移

```mermaid
flowchart LR
  Start((起動)) --> SCR01[SCR-01<br/>ファイル一覧画面]

  SCR01 -->|メニューボタン| MOD01[MOD-01<br/>メニュー]
  SCR01 -->|空状態・エラー時の<br/>「バケット設定へ」| SCR02[SCR-02<br/>バケット設定画面]
  SCR01 -->|＋ボタン<br/>ログイン時のみ| EXT02[EXT-02<br/>ファイル選択]
  EXT02 -->|選択 / キャンセル| SCR01

  MOD01 -->|Google でログイン| EXT01[EXT-01<br/>Google ログイン]
  EXT01 -->|成功・キャンセル・失敗| SCR01
  MOD01 -->|バケット設定| SCR02
  MOD01 -->|ログアウト| DLG01{DLG-01<br/>確認ダイアログ<br/>アップロード中のみ}
  DLG01 -->|はい / 対象なし| SCR01
  DLG01 -->|いいえ| MOD01

  SCR02 -->|保存| DLG01b{DLG-01<br/>確認ダイアログ<br/>アップロード中に<br/>ログイン用を変更した場合のみ}
  DLG01b -->|はい / 対象なし| SCR01
  DLG01b -->|いいえ| SCR02
  SCR02 -->|戻る| SCR01
```

### 2-3. 画面仕様

文言は日本語とする。テーマ（ライト／ダーク）は端末の設定に追従する。`testID` は `<画面>-<要素>` の形式で付け、Jest と Maestro で共用する（例: `list-upload-fab`）。命名の詳細は詳細設計で定める。

#### SCR-01: ファイル一覧画面

**表示項目**

| 項目名 | 種別 | 説明 | 表示条件 |
| --- | --- | --- | --- |
| タイトル | ヘッダー | 「s3access」 | 常時 |
| ログイン状態バッジ | バッジ（ヘッダー） | 「ゲスト」または「ログイン中」 | 常時 |
| メニューボタン | アイコンボタン（ヘッダー右上） | MOD-01 を開く | 常時 |
| ファイル一覧 | リスト（FlatList） | 行ごとに、ファイル名（1 行で省略）、更新日時（`YYYY/MM/DD HH:mm`）、サイズ（B / KB / MB / GB、小数 1 桁）を表示する | 取得成功かつ 1 件以上 |
| ダウンロード進捗 | 行内のプログレスバー | ダウンロード中・待機中の行に進捗率を表示する。待機中は不確定表示 | 対象の行がダウンロード中・待機中 |
| 読み込み表示 | インジケーター | 初回取得中 | 初回取得中 |
| 空状態 | テキスト | 「ファイルがありません」 | 取得成功かつ 0 件 |
| バケット未設定 | テキスト＋ボタン | 「バケット名を設定してください」と「バケット設定へ」 | 使用するバケット名が未設定 |
| エラー表示 | テキスト＋ボタン | 1-6 のメッセージと「再試行」。`ACCESS_DENIED` と `BUCKET_NOT_FOUND` では「バケット設定へ」も出す | 取得失敗 |
| アップロードボタン | FAB（右下、＋） | EXT-02 を開く | ログイン中のみ |
| アップロード進捗パネル | 折りたたみパネル（画面下部） | 下表を参照 | アップロードタスクが 1 件以上 |
| Snackbar | 通知 | 完了・失敗・ログイン結果などの通知 | イベント発生時 |

**アップロード進捗パネル（F-07）**

| 項目名 | 種別 | 説明 |
| --- | --- | --- |
| 見出し | ヘッダー | 「アップロード（完了 n / 全 m 件）」。タップで折りたたみと展開を切り替える |
| タスク行 | リスト | ファイル名、進捗率（0〜100%）、状態（待機中／送信中／完了／失敗／キャンセル） |
| キャンセル | ボタン（行） | 待機中・送信中のタスクに表示する |
| 再試行 | ボタン（行） | 失敗したタスクに表示する |
| クリア | ボタン（見出し） | 全タスクが終了状態（完了・失敗・キャンセル）のときに表示する |

**処理内容**

| アクション | トリガー | 処理内容 |
| --- | --- | --- |
| 初期表示 | 画面表示（起動後） | 7-3 の起動処理が終わったら、使用するバケットを決めて一覧を取得する。バケット名が未設定なら取得せず、バケット未設定の表示にする |
| 一覧取得 | 初期表示、プル・トゥ・リフレッシュ、再試行、認証状態の変化、バケット設定の保存、アップロードの完了 | ① S3 サービスで `files/` 配下を全件取得する（3-1 の ListObjectsV2）<br/>② 末尾が `/` のキーを除く<br/>③ 更新日時の降順に並べる<br/>④ 初回 50 件を描画し、スクロールで追加描画する<br/>失敗したら、1-6 で分類してエラー表示にする |
| ダウンロード | 行タップ | ダウンロードキュー（同時 1 件）に追加する。実行時は、①署名付き URL を発行する（有効期限 900 秒、存在確認あり）、②一時ファイルにダウンロードして進捗を表示する、③Download フォルダへ保存する（7-5）、④Snackbar で「ダウンロードに保存しました: {ファイル名}」と通知する。`OBJECT_NOT_FOUND` のときは通知して一覧を再取得する。同じファイルがキューにある間の再タップは無視する |
| アップロード | FAB タップ | ① EXT-02（複数選択可、形式制限なし、キャッシュにコピー）を開く<br/>② 選択したファイルごとにタスクを作り、アップロードキューに追加する（同時 2 件）<br/>③ 送信先は「ログインユーザー用バケットの `files/{ファイル名}`」とし、5 MB を超えるファイルは Amplify が自動でマルチパートにする<br/>④ 終了したら一時ファイルを削除する<br/>⑤ 1 件でも完了したら一覧を再取得する |
| アップロードのキャンセル | パネルのキャンセル | 待機中ならキューから外して「キャンセル」にする。送信中なら Amplify の `cancel()` を呼び、マルチパートなら中止（AbortMultipartUpload）される |
| アップロードの再試行 | パネルの再試行 | 同じファイル（一時ファイル）で、タスクを待機中に戻す。一時ファイルを削除済みの場合は、失敗のまま「ファイルを選び直してください」と通知する（詳細設計で判断する） |
| クリア | パネルのクリア | 終了状態のタスクをすべて消し、パネルを閉じる |
| 認証期限切れ | 資格情報の更新失敗 | 送信中・待機中のアップロードを失敗扱いにし、ログアウトしてゲストへ戻す。Snackbar で通知し、一覧を再取得する |

#### SCR-02: バケット設定画面

**表示項目**

| 項目名 | 種別 | 説明 | 入力チェック |
| --- | --- | --- | --- |
| ゲスト用バケット名 | テキスト入力 | 保存済みの値を初期表示する。自動大文字化と自動補完はオフにする | 必須。S3 バケット名の命名規則（下記） |
| ログインユーザー用バケット名 | テキスト入力 | 同上 | 必須。S3 バケット名の命名規則（下記） |
| 説明文 | テキスト | 「AWS 側で用意されたバケット名を入力してください。リージョン: {設定値}」 | — |
| 項目エラー | ヘルパーテキスト（項目の下） | 違反した規則を表示する | — |
| 保存ボタン | ボタン | 入力をチェックして保存する。2 項目とも変更がなければ無効にする | — |

**バケット名の命名規則（保存時にチェックする）**

1. 3〜63 文字
2. 英小文字、数字、`.`、`-` だけを使う
3. 先頭と末尾は、英小文字または数字
4. `..` を含まない
5. IP アドレス形式（例: `192.168.0.1`）ではない

前後の空白は、チェックの前に取り除く。

**処理内容**

| アクション | トリガー | 処理内容 |
| --- | --- | --- |
| 初期表示 | 画面表示 | 設定ストアから保存済みの 2 件を読み込んで表示する |
| 保存 | 保存ボタン | ① 2 項目を命名規則でチェックし、違反があれば項目エラーを表示して終了する<br/>② ログインユーザー用バケット名が変わり、かつ送信中・待機中のアップロードがあれば DLG-01 を出す。「いいえ」なら終了する。「はい」なら全タスクをキャンセルする<br/>③ 設定ストア経由で AsyncStorage に保存する<br/>④ SCR-01 に戻り、一覧を再取得する<br/>⑤ Snackbar で「保存しました」と通知する |
| 戻る | 戻るボタン、戻る操作 | 保存せずに SCR-01 へ戻る |

- バケットの存在やアクセス権は、保存時には確認しない。権限のないバケットは、一覧取得時に `ACCESS_DENIED` / `BUCKET_NOT_FOUND` として扱う。

#### MOD-01: メニュー（ボトムシート）

**表示項目**

| 項目名 | 種別 | 説明 | 表示条件 |
| --- | --- | --- | --- |
| Google でログイン | ボタン | ログインを開始する | 未ログイン |
| アカウント | テキスト | ログイン中のメールアドレス | ログイン中 |
| ログアウト | ボタン | ログアウトする | ログイン中 |
| バケット設定 | リスト項目 | SCR-02 を開く | 常時 |
| バージョン | テキスト | 「バージョン {nativeApplicationVersion} ({nativeBuildVersion})」 | 常時 |

**処理内容**

| アクション | トリガー | 処理内容 |
| --- | --- | --- |
| ログイン | 「Google でログイン」 | ① メニューを閉じる<br/>② `signInWithRedirect({ provider: 'Google' })` で EXT-01 を開く<br/>③ 成功したら認証ストアをログイン中にし、メールアドレスを取得して一覧を再取得する<br/>④ キャンセル・失敗のときはゲストのまま、Snackbar で「ログインをキャンセルしました」または「ログインに失敗しました」と通知する（7-4） |
| ログアウト | 「ログアウト」 | ① 送信中・待機中のアップロードがあれば DLG-01 を出し、「いいえ」なら中止する。「はい」なら全タスクをキャンセルする<br/>② `signOut()` でトークンと Hosted UI のセッションを破棄する<br/>③ 認証ストアをゲストにし、一覧を再取得する |
| バケット設定 | 「バケット設定」 | メニューを閉じて SCR-02 へ遷移する |

#### DLG-01: 確認ダイアログ

| 呼び出し元 | タイトル | 本文 | ボタン |
| --- | --- | --- | --- |
| ログアウト | 「ログアウトしますか？」 | 「進行中のアップロードがあります。ログアウトするとすべてキャンセルされます。」 | 「キャンセル」／「ログアウト」 |
| バケット設定の保存 | 「バケットを変更しますか？」 | 「進行中のアップロードがあります。変更するとすべてキャンセルされます。」 | 「キャンセル」／「変更する」 |

---

## 3. API設計

自前の API は持たない。そのため OpenAPI（`docs/specs/api/openapi.yaml`）は作成しない。代わりに、利用するクラウドサービスと操作を以下に示す。

### 3-1. 利用するクラウドサービスと操作の一覧

| # | サービス | 操作 | Amplify の呼び出し | 呼び出し元の機能 | 必要な IAM 権限（ロール） |
| --- | --- | --- | --- | --- | --- |
| 1 | Cognito ID プール | `GetId`、`GetCredentialsForIdentity` | `fetchAuthSession()`（内部で実行） | F-01、F-02、全 S3 操作の前提 | 不要（ID プールの設定で許可） |
| 2 | Cognito ユーザープール（Hosted UI / OAuth 2.0） | `/oauth2/authorize`、`/oauth2/token`、`/logout` | `signInWithRedirect()`、`signOut()`、トークンの自動更新 | F-02、F-03 | 不要 |
| 3 | Cognito ユーザープール | `GetUser`（ユーザー属性の取得） | `fetchUserAttributes()` | F-02、F-09（メールアドレスの表示） | 不要（アクセストークンで認可）。アプリクライアントのスコープに `aws.cognito.signin.user.admin` を含める必要がある（詳細設計で確認） |
| 4 | S3 | `ListObjectsV2`（`prefix=files/`、全ページ） | `list({ path: 'files/', options: { listAll: true, bucket } })` | F-04 | `s3:ListBucket`（未認証・認証済み） |
| 5 | S3 | `HeadObject`（存在確認） | `getUrl({ options: { validateObjectExistence: true } })` | F-05 | `s3:GetObject`（未認証・認証済み） |
| 6 | S3 | `GetObject`（署名付き URL 経由） | `getUrl()` で発行した URL を `react-native-blob-util` で取得 | F-05 | `s3:GetObject`（未認証・認証済み） |
| 7 | S3 | `PutObject`（5 MB 以下） | `uploadData({ path: 'files/{name}', options: { bucket, contentType } })` | F-06 | `s3:PutObject`（認証済みのみ） |
| 8 | S3 | `CreateMultipartUpload`、`UploadPart`、`CompleteMultipartUpload`、`ListParts`（5 MB 超） | `uploadData()`（自動で切り替え） | F-06 | `s3:PutObject`、`s3:ListMultipartUploadParts`（認証済みのみ） |
| 9 | S3 | `AbortMultipartUpload` | `uploadData()` のタスクの `cancel()` | F-07 | `s3:AbortMultipartUpload`（認証済みのみ） |

- **バケットの指定**: S3 操作では、呼び出しのたびに `options.bucket = { bucketName, region }` を渡す。`bucketName` は設定ストアの値、`region` は設定ファイルの値を使う。
- **Amplify.configure 時のバケット**: `Amplify.configure` の Storage 設定に必須のバケットには、ダミー値ではなく既定のバケットを登録する必要がある可能性がある。実行時にバケットを切り替えられるかは、詳細設計で検証する。
- **ListBucket の権限**: 存在しないキーへの `HeadObject` は、`s3:ListBucket` がないと 404 ではなく 403 を返す。未認証ロールと認証済みロールの両方に、`s3:ListBucket` を付与することを前提とする（付録 A）。

### 3-2. API 仕様

該当なし（自前の API を持たないため）。

---

## 4. バッチ処理設計

該当なし。定期・非同期で実行するサーバー側の処理を持たないため。端末内のキュー処理（アップロード・ダウンロード）は、7-5 と 7-6 で扱う。

---

## 5. 帳票・ファイル設計

該当なし。アプリが生成する帳票や出力ファイルはない。ダウンロードは S3 のファイルをそのまま保存するだけで、形式の変換はしない（保存先は 7-5）。

---

## 6. ストレージ設計

### 6-1. 使用ストレージ

| ストレージ種別 | 製品・技術 | 用途 | 選定理由 |
| --- | --- | --- | --- |
| オブジェクトストレージ | Amazon S3 | 共有するファイルの保存 | 要件で定められたアクセス先。Cognito と IAM による権限の切り替えと相性がよい |
| 端末内の機密保存 | `expo-secure-store`（Android Keystore で暗号化） | 認証トークン（ID、アクセス、リフレッシュ）など | 要件 5-3-2 で、平文ストレージへのトークン保存を禁止しているため |
| 端末内の設定保存 | AsyncStorage | バケット設定、Amplify の非機密データ（Identity ID など） | 秘密情報ではない。Amplify の既定の保存先でもある |
| 端末内のファイル領域 | アプリのキャッシュディレクトリ | ダウンロード中の一時ファイル、アップロード用の一時コピー | 一時的なデータ。OS がキャッシュとして扱う |
| 端末の共有領域 | Android MediaStore（`Download` コレクション） | ダウンロードしたファイルの保存 | Android 10 以降は Scoped Storage のため、MediaStore 経由で保存する必要がある |

DB は持たないため、ER 図とテーブル定義はない。

### 6-2. オブジェクトストレージ（S3）

#### バケット

| バケット | 名前の決め方 | アクセスできる利用者 | 許可する操作 |
| --- | --- | --- | --- |
| ゲスト用バケット | 利用者が SCR-02 で入力する（AWS 側で作成済み） | ゲスト（未認証ロール） | 一覧、取得 |
| ログインユーザー用バケット | 利用者が SCR-02 で入力する（AWS 側で作成済み） | ログインユーザー（認証済みロール） | 一覧、取得、アップロード（マルチパートを含む） |

- 2 つのバケットは、同じリージョン（設定ファイルの値）にあることを前提とする。
- ログインユーザーは、ゲスト用バケットにはアクセスしない。ログイン中の一覧はログインユーザー用バケットだけを表示する（要件の権限表に従う）。

#### キーの命名規則

| 項目 | 規則 |
| --- | --- |
| プレフィックス | `files/`（固定）。アプリはこの配下だけを扱う |
| キー | `files/{ファイル名}`。ファイル名はファイル選択画面が返す名前（`name`）をそのまま使う |
| 表示名 | キーから `files/` を除いた文字列 |
| 階層 | `files/` 配下のサブフォルダは作らない。一覧取得では `files/` 配下をすべて取得するため、他の手段で置かれた `files/a/b.txt` は「a/b.txt」と表示する。末尾が `/` のキー（フォルダ相当）は表示しない |
| 同名 | 上書きする（S3 の標準動作） |
| 文字種 | 制限しない。日本語や空白を含む名前も、Amplify が URL エンコードして送信する |

#### メタデータ

| 項目 | 値 |
| --- | --- |
| `Content-Type` | ファイル選択画面が返す `mimeType`。取得できなければ `application/octet-stream` |
| ユーザー定義メタデータ | 付与しない |

#### 暗号化・ライフサイクル

- アプリ側では指定しない。S3 の既定（SSE-S3）に従う。
- バージョニング、ライフサイクルルール、パブリックアクセスブロックなど、AWS 側で後から設定できるものは対象外とする（要件 6-2）。アプリはこれらの有無に依存しない。

### 6-3. 端末内ストレージ

| 保存先 | キー | 内容 | 保存期間 | 削除タイミング |
| --- | --- | --- | --- | --- |
| セキュアストレージ | Amplify のトークンキー（`CognitoIdentityServiceProvider.{clientId}.{username}.idToken` など） | ID トークン、アクセストークン、リフレッシュトークン、トークンの有効期限など | リフレッシュトークンの有効期限まで（Cognito の設定による） | ログアウト時、更新失敗時。アプリのアンインストール時 |
| AsyncStorage | `s3access.settings.v1` | `{ "guestBucket": string, "userBucket": string }`（JSON） | 無期限 | 設定画面での上書き時。アプリのアンインストール時 |
| AsyncStorage | Amplify の内部キー（Identity ID など） | Cognito の Identity ID（非機密） | Amplify が管理 | Amplify が管理（ログアウト時など） |
| キャッシュディレクトリ | `downloads/{一意 ID}/{ファイル名}` | ダウンロード中の一時ファイル | ダウンロードの間 | MediaStore への保存後、または失敗・中断時に削除する |
| キャッシュディレクトリ | ドキュメントピッカーのコピー先 | アップロード用の一時コピー | アップロードの間 | タスクのクリア時、またはアプリ起動時の掃除（7-6）で削除する |

**セキュアストレージの設計上の注意**

- **差し替えは必須**: Amplify の既定のトークン保存先は AsyncStorage（平文）である。`cognitoUserPoolsTokenProvider.setKeyValueStorage()` で、`expo-secure-store` を使う独自の KeyValueStorage に差し替える。
- **キーの文字種**: `expo-secure-store` のキーに使える文字は、英数字、`.`、`-`、`_` に限られる。Amplify のキーにほかの文字が含まれる場合に備え、キーを変換（エンコード）する。
- **値のサイズ**: `expo-secure-store` は 1 件あたり約 2 KB を超える値を推奨しておらず、JWT がこれを超えることがある。値を分割して保存するなどの対策を詳細設計で決め、実機で確認する。
- **再試行時の一時ファイル**: アップロードを再試行するには、一時コピーが残っている必要がある。そのため、一時コピーはアップロードの完了時ではなく、タスクのクリア時に消す案を基本とする。要件 F-06-6（終了後に一時ファイルを削除）との整合は詳細設計で確定する（8-2）。

---

## 7. モバイルアプリ設計

### 7-1. 対応 OS・端末

| 項目 | 内容 |
| --- | --- |
| 対応 OS（今回） | Android 8.0（API 26）以上 |
| 対応 OS（将来） | iOS 18 以上（今回はビルドも検証も行わない） |
| targetSdkVersion | Expo SDK の既定値（Google Play の最新要件に準拠） |
| 対象端末 | スマートフォン。タブレットは動作を妨げないが、最適化はしない |
| 画面の向き | 縦向き固定（`orientation: 'portrait'`） |
| 表示言語 | 日本語のみ |
| テーマ | ライト／ダーク（`useColorScheme` で端末の設定に追従） |

### 7-2. OS 権限

#### Android

| 権限名 | 必要になる機能 | 要求タイミング | 拒否された場合の動作 |
| --- | --- | --- | --- |
| `INTERNET` | すべての通信 | インストール時（通常の権限） | — |
| `ACCESS_NETWORK_STATE` | NetInfo による接続状態の取得 | インストール時（通常の権限） | — |
| `WRITE_EXTERNAL_STORAGE`（`maxSdkVersion=28`） | Android 8〜9 での Download フォルダへの保存（F-05） | Android 9 以下で、初めてダウンロードを保存する直前 | 保存せず、Snackbar で「ストレージへの書き込みが許可されていません」と通知する。次回のダウンロード時に再度要求する |

- Android 10 以降は MediaStore 経由で保存するため、ストレージ権限は要求しない。
- ファイル選択は、OS のドキュメントピッカー（Storage Access Framework）を使うため、読み取り権限は要求しない。
- 通知、カメラ、位置情報などの権限は使わない。

#### iOS（将来対応時）

- 特別な権限は不要である。Info.plist に、ファイル共有の有効化（`UIFileSharingEnabled`、`LSSupportsOpeningDocumentsInPlace`）を設定する。

### 7-3. 認証フロー

#### 起動とゲスト利用（F-01）

```mermaid
sequenceDiagram
  participant App as アプリ
  participant SS as セキュアストレージ
  participant AS as AsyncStorage
  participant IP as Cognito ID プール
  participant S3 as S3

  App->>App: Amplify.configure（設定ファイルの値）<br/>トークン保存先を SecureStore に差し替える
  App->>AS: バケット設定を読み込む
  App->>SS: 保存済みトークンを読み込む（Amplify 経由）
  alt トークンあり（ログイン済み）
    App->>IP: 認証済み ID の資格情報を取得する<br/>（必要ならトークンを更新）
    App->>App: 認証状態 = ログイン中<br/>使用バケット = ログインユーザー用
  else トークンなし、または更新失敗
    App->>IP: 未認証 ID の資格情報を取得する
    App->>App: 認証状態 = ゲスト<br/>使用バケット = ゲスト用
  end
  alt 使用バケット名が未設定
    App->>App: バケット未設定の表示
  else 設定済み
    App->>S3: ListObjectsV2（files/、全ページ）
    S3-->>App: オブジェクト一覧
    App->>App: ソートして段階的に描画する
  end
```

#### Google ログイン（F-02）とログアウト（F-03）

```mermaid
sequenceDiagram
  actor U as 利用者
  participant App as アプリ
  participant Br as アプリ内ブラウザ<br/>（Custom Tabs）
  participant UP as Cognito Hosted UI
  participant G as Google
  participant SS as セキュアストレージ
  participant IP as Cognito ID プール

  U->>App: 「Google でログイン」
  App->>Br: signInWithRedirect({ provider: 'Google' })<br/>（PKCE、state 付き）
  Br->>UP: /oauth2/authorize
  UP->>G: Google 認証へリダイレクト
  U->>G: アカウントを選択し、同意する
  G-->>UP: 認可コード
  UP-->>Br: s3access://callback/?code=...&state=...
  Br-->>App: ディープリンクでアプリに戻る
  App->>UP: /oauth2/token（code + code_verifier）
  UP-->>App: ID、アクセス、リフレッシュの各トークン
  App->>SS: トークンを保存する
  App->>IP: 認証済み ID の資格情報を取得する
  App->>UP: fetchUserAttributes（メールアドレス）
  App->>App: Hub の signInWithRedirect イベント<br/>→ 認証状態 = ログイン中、一覧を再取得

  U->>App: 「ログアウト」（アップロード中なら DLG-01 で確認）
  App->>App: アップロードをすべてキャンセル
  App->>Br: signOut()（Hosted UI の /logout）
  Br-->>App: s3access://signout/
  App->>SS: トークンを削除する
  App->>IP: 未認証 ID の資格情報を取得する
  App->>App: 認証状態 = ゲスト、一覧を再取得
```

#### トークンの保存と破棄

| 項目 | 内容 |
| --- | --- |
| 保存先 | セキュアストレージ（Android Keystore で暗号化） |
| 保存タイミング | ログイン成功時、トークン更新時（Amplify が自動で行う） |
| 破棄タイミング | ログアウト時。トークン更新失敗時（`AUTH_EXPIRED` のとき、ログアウト処理を行う） |
| 資格情報（AWS の一時キー） | Amplify がメモリ上で管理する。永続化しない |

- **ログインできるユーザー**: 制限しない（要件 7-1）。Google アカウントがあれば、誰でも認証済みロールを得られる。
- **再ログイン時のアカウント選択**: 毎回 Google のアカウント選択画面を出すかどうか（要件 7-2 #1）は、詳細設計で実機検証する。必要なら Hosted UI へ `prompt=select_account` を渡す方法などを確認する。

### 7-4. ディープリンク・カスタム URL スキーム

| URI | 用途 | 受け付けるパラメータ | 検証方法 |
| --- | --- | --- | --- |
| `s3access://callback/` | ログイン後のリダイレクト（Hosted UI → アプリ） | `code`、`state`（成功時）、`error`、`error_description`（失敗時） | Amplify が `state` の照合と PKCE（`code_verifier`）で検証する。アプリ独自の解析はしない |
| `s3access://signout/` | ログアウト後のリダイレクト | なし | Amplify が処理する |

- **スキームの登録**: `app.config.ts` の `scheme: 's3access'` で登録する。
- **それ以外のパス**: 上記以外のディープリンクを受けたら、無視して一覧画面を表示する（Expo Router の未定義ルートを一覧へリダイレクトする）。
- **キャンセルと失敗**: 利用者がブラウザを閉じた場合は Amplify の `UserCancelledException`、`error` パラメータ付きで戻った場合は Hub の `signInWithRedirect_failure` で検知する。

### 7-5. 端末とのファイル連携

| 連携 | Android（今回） | iOS（将来対応時） |
| --- | --- | --- |
| ファイル選択（F-06） | `expo-document-picker`（`multiple: true`、`type: '*/*'`、`copyToCacheDirectory: true`）。OS のドキュメントピッカー（SAF）から選ぶ | 同左（Files アプリのピッカー） |
| アップロード用データ | キャッシュのコピー（`file://`）を `fetch(uri).blob()` で Blob にし、`uploadData` に渡す | 同左 |
| ダウンロード（F-05） | `react-native-blob-util` でキャッシュの `downloads/` にダウンロードする（進捗付き）→ `MediaCollection.copyToMediaStore({ name, parentFolder: '', mimeType }, 'Download', path)` で Download フォルダに保存する → 一時ファイルを削除する | `react-native-blob-util` で Documents に保存する（同名なら ` (1)` などを付ける）→ Snackbar の「共有」で `expo-sharing` の共有シートを開く |
| 同名ファイル | MediaStore が自動でリネームする（例: `report (1).pdf`） | アプリで連番を付ける |
| 保存の通知 | Snackbar「ダウンロードに保存しました: {ファイル名}」 | Snackbar ＋「共有」アクション |

**大きいファイルのアップロード**: `fetch(uri).blob()` で作る Blob はネイティブ側で保持され、Amplify はそれをスライスしてマルチパート送信する。数 GB 規模のファイルで、メモリ使用量と安定性に問題がないかを、詳細設計・実装時に実機で確認する。問題があれば、ファイル URI から分割して読む方式を検討する。

### 7-6. アプリのライフサイクル

| 事象 | 一覧 | アップロード | ダウンロード | 認証 |
| --- | --- | --- | --- | --- |
| バックグラウンドへ移行 | 何もしない | 継続を保証しない（OS が通信を止めうる）。止まって例外になったらタスクを失敗にし、再試行できるようにする | 同左 | Amplify に任せる |
| フォアグラウンドへ復帰 | 自動再取得はしない（プル・トゥ・リフレッシュで更新） | 状態をそのまま表示する | 同左 | 資格情報の期限切れは、次の API 呼び出し時に Amplify が自動で更新する |
| 強制終了 | — | キューは失われる（メモリだけで管理するため）。送信途中のマルチパートは S3 に残りうる（要件で許容済み） | キューは失われる | トークンはセキュアストレージに残り、次回起動時に復元する |
| 次回起動時 | 通常どおり取得する | キャッシュディレクトリに残った一時コピーと `downloads/` を削除する | 同左 | 7-3 のとおり |

### 7-7. 環境ごとの設定値

`app.config.ts` で、環境変数 `APP_ENV`（`development` / `preview` / `production`）と `EXPO_PUBLIC_*` から値を読み込む。EAS Build はクラウドでビルドするため、`EXPO_PUBLIC_*` は EAS の環境変数（`development` / `preview` 環境）に登録し、`eas.json` の各ビルドプロファイルの `environment` で参照する（CI の環境変数はビルドに引き継がれない）。`APP_ENV` はプロファイルの `env` で設定する。ローカルでは `.env.local`（Git 管理外）を使う。リポジトリには雛形の `env.example` だけを置く（`.env*` の名前は作業環境の制約で使えないため）。

| 設定項目 | 変数名（案） | アプリに同梱してよいか | 備考 |
| --- | --- | --- | --- |
| リージョン | `EXPO_PUBLIC_AWS_REGION` | 可 | 例: `ap-northeast-1` |
| Cognito ユーザープール ID | `EXPO_PUBLIC_USER_POOL_ID` | 可（公開識別子） | |
| Cognito アプリクライアント ID | `EXPO_PUBLIC_USER_POOL_CLIENT_ID` | 可（公開識別子。クライアントシークレットなしのアプリクライアントとする） | |
| Cognito ID プール ID | `EXPO_PUBLIC_IDENTITY_POOL_ID` | 可（公開識別子） | |
| Cognito ドメイン | `EXPO_PUBLIC_OAUTH_DOMAIN` | 可 | |
| リダイレクト URI | `app.config.ts` に定数で記述 | 可 | `s3access://callback/`、`s3access://signout/` |
| OAuth スコープ | `app.config.ts` に定数で記述 | 可 | `openid`、`email`、`profile`（3-1 #3 の確認結果によって追加する） |
| 一覧の段階描画件数 | `app.config.ts` に定数で記述 | 可 | 50 |
| アップロードの同時実行数 | `app.config.ts` に定数で記述 | 可 | 2 |
| ダウンロードの同時実行数 | `app.config.ts` に定数で記述 | 可 | 1 |
| 署名付き URL の有効期限 | `app.config.ts` に定数で記述 | 可 | 900 秒 |
| アプリ ID（applicationId） | `app.config.ts`（環境ごとに接尾辞を付ける） | 可 | 例: `com.example.s3access`、`.dev`。正式な ID は未確定（8-2） |
| バケット名 | 持たない | — | 利用者が SCR-02 で入力する |

**アプリに同梱してはいけない値**: 次の値は、コード、設定ファイル、`EXPO_PUBLIC_*` のいずれにも置かない。

- AWS のアクセスキー
- Google の OAuth クライアントシークレット（Cognito 側で保持する）
- Cognito アプリクライアントのシークレット
- `EXPO_TOKEN`

`EXPO_PUBLIC_*` の値はアプリのバンドルに埋め込まれ、誰でも読み出せるという前提で扱う。

### 7-8. セキュリティ・ログ

| 観点 | 設計 |
| --- | --- |
| 通信 | HTTPS だけを使う。Android は `usesCleartextTraffic=false` とする |
| 認可 | IAM ロールで強制する（付録 A）。アプリの UI 制御は補助にすぎない |
| トークン | セキュアストレージに保存する（6-3） |
| ログ | 本番ビルド（`production` / `preview`）では `console.log` を出さない。エラーは、種別とエラーコードだけを出す。署名付き URL、トークン、資格情報、メールアドレスは、どのビルドでもログに出さない |
| 依存ライブラリ | CI で `npm audit --omit=dev` を実行して、結果を確認する（警告のみ。失敗にはしない） |

### 7-9. ビルド・配布・バージョン

| 項目 | 内容 |
| --- | --- |
| ビルド | EAS Build。プロファイルは `development`（Development Build、開発者用）と `preview`（内部配布用 APK、`APP_ENV=preview`）。`production`（AAB、ストア用）は今回使わない |
| 配布 | EAS の内部配布リンクから APK を直接インストールする。ストアには公開しない |
| バージョン名 | `app.config.ts` の `version` に、セマンティックバージョニング（`MAJOR.MINOR.PATCH`）で付ける。初回は `1.0.0` |
| ビルド番号 | Android の `versionCode` は EAS のリモート管理（`appVersionSource: remote`、`autoIncrement: true`）で自動採番する |
| 署名 | EAS が管理するキーストアを使う |
| 表示 | メニューに「バージョン {version} ({versionCode})」と表示する |

---

## 8. 非機能設計のまとめと残課題

### 8-1. 非機能要件への対応

| 要件 | 設計での対応 |
| --- | --- |
| 可用性（AWS マネージドサービスに依存し、独自 SLA なし） | サーバーを持たない構成とする。障害時はエラー表示と再試行で利用者が復旧する（1-6） |
| バックアップなし | 端末側のデータはトークンとバケット設定だけで、再ログインと再入力で復旧できる |
| 性能（1 万件を目安、テストはしない） | 全件取得とクライアント側ソートのあと、段階的に描画する（初回 50 件）。行コンポーネントのメモ化と固定高さの指定（`getItemLayout`）で、スクロールの負荷を抑える。転送の同時実行数を制限する |
| 認証・認可 | Cognito と IAM ロールで行う（7-3、付録 A） |
| 通信・保存データの保護 | HTTPS、セキュアストレージ、同梱してはいけない値の区別（7-7、7-8） |
| ログ | 機密情報を出力しない（7-8） |
| 脆弱性対策 | CI の `npm audit`。キャンセル時はマルチパートを中止する |
| iOS 対応（将来） | 共通コードベースを保ち、OS で分岐する処理をダウンロード保存サービスに閉じ込める。今回、iOS 側の処理は「未対応」エラーを返すだけにし、iOS 対応時に 7-5 の設計どおり実装する |

### 8-2. 詳細設計で確定・検証する事項

| # | 事項 | 関連 |
| --- | --- | --- |
| 1 | `Amplify.configure` の Storage 設定と、実行時にバケットを切り替える方法（呼び出しごとの `bucket` オプションだけで動くか） | 3-1 |
| 2 | `expo-secure-store` のキー変換と、2 KB を超える値の扱い | 6-3 |
| 3 | `fetchUserAttributes()` に必要な OAuth スコープ | 3-1 #3 |
| 4 | 再ログイン時に Google のアカウント選択画面を出すか（`prompt=select_account` など） | 要件 7-2 #1 |
| 5 | アップロード用の一時コピーを削除するタイミング（再試行と、要件 F-06-6 の両立） | 6-3 |
| 6 | 大きいファイルのアップロード時のメモリ使用量 | 7-5 |
| 7 | アプリ ID（applicationId）の正式な値 | 7-7 |
| 8 | エラー分類の判定条件（Amplify の例外名、HTTP ステータス） | 1-6 |

---

## 付録 A. アプリが前提とする AWS 側の設定（参考）

AWS 側の構築はスコープ外とする。以下は、アプリが正しく動作するために AWS 側で満たしている必要がある条件である。

### A-1. Cognito

- **ユーザープール**
  - Google を IdP として追加し、Hosted UI（マネージドログイン）を有効にする。
  - アプリクライアントはシークレットなしとし、認可コードグラントを許可する。
  - コールバック URL は `s3access://callback/`、サインアウト URL は `s3access://signout/` とする。
  - スコープは `openid`、`email`、`profile` を許可する（8-2 #3 で追加の可能性あり）。
- **ID プール**
  - 未認証 ID（ゲストアクセス）を有効にする。
  - 認証プロバイダーとして、上記のユーザープールとアプリクライアントを設定する。

### A-2. IAM ロール（ポリシーの要点）

| ロール | アクション | リソース | 条件 |
| --- | --- | --- | --- |
| 未認証ロール | `s3:ListBucket` | ゲスト用バケットの ARN | `s3:prefix` が `files/*` |
| 未認証ロール | `s3:GetObject` | `ゲスト用バケットの ARN/files/*` | — |
| 認証済みロール | `s3:ListBucket` | ログインユーザー用バケットの ARN | `s3:prefix` が `files/*` |
| 認証済みロール | `s3:GetObject`、`s3:PutObject`、`s3:AbortMultipartUpload`、`s3:ListMultipartUploadParts` | `ログインユーザー用バケットの ARN/files/*` | — |

- **バケットを追加・変更するとき**: アプリの設定画面で別のバケット名を指定して使う場合は、そのバケットを上記ロールのリソースに追加しておく必要がある。許可していないバケットを指定すると、アプリは `ACCESS_DENIED` を表示する。
- **ネイティブアプリからのアクセス**: ブラウザからのアクセスではないため、CORS の設定は不要である。
