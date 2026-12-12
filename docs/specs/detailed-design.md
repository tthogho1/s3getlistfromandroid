# 詳細設計書: s3access

| 項目 | 内容 |
| --- | --- |
| 版数 | 1.1（ドラフト）。2026-12-12: 一覧をバケット全体のフォルダ閲覧に変更（`changes/20261212-folder-browsing/`） |
| 作成日 | 2026-12-11 |
| 入力資料 | `docs/specs/requirements-definition.md`、`docs/specs/basic-design.md`（いずれも承認済み） |
| 対象 | Android（今回のリリース）。iOS 固有の処理は、インターフェースだけを定義する |

## 0. 基本設計の検討事項（8-2）の決定

> **Amplify の使用範囲**: アプリに組み込むクライアントライブラリ（Amplify JS v6）だけを使う。AWS 側には Amplify の設定をしない（Amplify バックエンド / CLI / Hosting は使わない）。AWS 側で用意するのは、基本設計の付録 A にある Cognito、IAM、S3 バケットだけである。

| # | 事項 | 決定 | 実装時の確認 |
| --- | --- | --- | --- |
| 1 | 実行時のバケット切り替え | `Amplify.configure` の Storage 設定には、仮のバケット名（定数 `PLACEHOLDER_BUCKET`）を登録する。S3 操作では呼び出しのたびに `options.bucket = { bucketName, region }` を必ず渡し、設定の既定バケットは使わない。 | 実装の最初のタスクで、仮のバケット名を登録した状態でも呼び出しごとの指定が効くことを確認する。効かない場合は、設定保存時と起動時に `Amplify.configure` を呼び直す方式に切り替える（変更箇所は `amplifyConfig.ts` に限る） |
| 2 | セキュアストレージの制約 | **キー**: 許可されていない文字を `_xHH_`（16 進）にエンコードし、接頭辞 `amp.` を付ける。**値**: 1,800 文字ごとに分割して保存する（4-2）。 | 実機でログインと再起動を行い、トークンが復元されることを確認する |
| 3 | メールアドレスの取得方法 | `fetchUserAttributes()` は使わない。`fetchAuthSession()` で得た ID トークンのペイロードにある `email` クレームを使う。これにより `aws.cognito.signin.user.admin` スコープは不要になり、OAuth スコープは `openid`、`email`、`profile` のままとする。 | — |
| 4 | 再ログイン時のアカウント選択 | 既定の動作とする（強制しない）。ログアウトでは Hosted UI のセッションを破棄する。Google 側のセッションが残っている場合は、アカウント選択画面が省略されうる。 | 実機で確認する。毎回選ばせる必要が出たら、`signInWithRedirect` の `options.prompt` などの対応可否を調べる（要件外の改善として扱う） |
| 5 | アップロード用一時コピーの削除 | **完了時とキャンセル時**: すぐに削除する。**失敗時**: 再試行に備えて残す。そのタスクのクリア時、再試行が成功したとき、または次回起動時の掃除で削除する。要件 F-06-6 もこの内容に合わせて更新する。 | — |
| 6 | 大きいファイルのアップロード | `fetch(uri).blob()` を Amplify に渡す方式とする（基本設計 7-5）。 | 結合テストで 1 GB のファイルをアップロードし、完走することとメモリ使用量を確認する。問題があれば別途方式を検討する |
| 7 | アプリ ID | `com.example.s3access`（開発用は `com.example.s3access.dev`）を仮置きとし、パラメータで差し替えられるようにする（5-1）。 | 配布前に正式な値を決める |
| 8 | エラーの分類条件 | 3-2-2 で定義する。 | 単体テストで、全分岐を検証する |
| 9 | ルートの一覧（2026-12-12 追加） | ルートは `path: ''` で `list` を呼び、`subpathStrategy: { strategy: 'exclude' }` で区切り文字 `/` を指定する。下の階層は `excludedSubpaths`（末尾が `/` のパス）で受け取る。 | Development Build で、ルートとフォルダ内の一覧が取れることを確認する。`path: ''` が Amplify の入力検証で拒否される場合は、ルートだけ別の指定方法に切り替える（変更箇所は `s3Service.listFolder` に限る） |

---

## 1. 処理シーケンス

各図に登場するモジュール名は、2 章のモジュール一覧と一致させる。

### 1-1. 処理フロー図

#### SEQ-01: 起動（F-01）

```mermaid
sequenceDiagram
  participant Root as app/_layout.tsx
  participant Cfg as amplifyConfig
  participant Set as settingsStore
  participant Auth as authStore
  participant AuthSvc as authService
  participant Tmp as tempFileService
  participant List as fileListStore

  Root->>Cfg: configureAmplify()
  Note over Cfg: import '@aws-amplify/react-native'<br/>Amplify.configure(...)<br/>トークン保存先を authStorage に設定
  Root->>AuthSvc: subscribeAuthEvents(handler)（Hub の auth チャネル）
  par
    Root->>Set: load()
    Set-->>Root: { guestBucket, userBucket }（不正・未保存なら空文字）
  and
    Root->>Auth: initialize()
    Auth->>AuthSvc: getAuthState()
    AuthSvc->>AuthSvc: fetchAuthSession()
    alt tokens.idToken あり
      AuthSvc-->>Auth: { status: 'signedIn', email }
    else なし、または例外
      AuthSvc-->>Auth: { status: 'guest' }
    end
  and
    Root->>Tmp: sweepCache()（失敗しても無視して WARN ログ）
  end
  Root->>Root: SplashScreen.hideAsync()
  Root->>List: fetch('initial')（SCR-01 のマウント時）
```

#### SEQ-02: 一覧取得（F-04）

```mermaid
sequenceDiagram
  actor U as 利用者
  participant Scr as SCR-01 index.tsx
  participant List as fileListStore
  participant S3 as s3Service
  participant Amp as Amplify Storage
  participant AWS as Amazon S3

  alt フォルダ行・パスバーのタップ / 上へ / Android の戻る（ルート以外）
    U->>Scr: 操作
    Scr->>List: goTo(prefix) / goUp()
    List->>List: prefix を更新 → fetch('initial')
  else 表示 / プル / 再試行
    U->>Scr: 操作
    Scr->>List: fetch(mode)（現在の prefix）
  end
  List->>S3: resolveBucket(authStatus, settings, env.region)
  alt bucketName が空
    S3-->>List: null
    List-->>Scr: status = 'bucketNotSet'
  else 設定あり
    List->>List: requestSeq += 1、status = 'loading' または 'refreshing'
    List->>S3: listFolder(bucket, prefix)
    S3->>Amp: list({ path: prefix, options: { listAll: true, bucket, subpathStrategy: { strategy: 'exclude' } } })
    Amp->>AWS: ListObjectsV2（prefix、delimiter=/、continuation token で全ページ）
    AWS-->>Amp: Contents[]、CommonPrefixes[]
    Amp-->>S3: items[]、excludedSubpaths[]
    S3->>S3: excludedSubpaths → FolderItem、items（prefix 自身と末尾 / を除く）→ FileItem、sortEntries で並べる
    S3-->>List: ListEntry[]
    alt requestSeq が最新
      List-->>Scr: status = 'success'、items
    else 古い要求（途中でフォルダ、バケット、認証が変わった）
      List->>List: 結果を捨てる
    end
  end
  Note over List: 例外は classifyError で AppError にし、status = 'error'、error = AppError、items = [] とする（古いバケットの一覧を残さない）
```

#### SEQ-03: ダウンロード（F-05）

```mermaid
sequenceDiagram
  actor U as 利用者
  participant Row as FileRow
  participant Tr as transferStore
  participant S3 as s3Service
  participant DL as downloadService
  participant Blob as react-native-blob-util
  participant MS as MediaStore

  U->>Row: ファイル行タップ（どのフォルダでも可）
  Row->>Tr: enqueueDownload(file)
  alt 同じキーがキューにある（待機中・実行中）
    Tr-->>Row: 無視する
  else
    Tr->>Tr: DownloadTask を追加（pending）→ pumpDownloads()
    Tr->>S3: getDownloadUrl(bucket, key)
    S3->>S3: getUrl({ path, options: { bucket, expiresIn: 900, validateObjectExistence: true } })
    alt NotFound
      S3-->>Tr: throw → OBJECT_NOT_FOUND
      Tr-->>Row: Snackbar MSG-E05、fileListStore.fetch('refresh')
    else URL 取得
      Tr->>DL: download({ url, fileName, mimeType, onProgress })
      DL->>Blob: config({ path: Cache/downloads/{taskId}/{fileName} }).fetch('GET', url).progress(...)
      Blob-->>DL: 進捗（250 ms 間隔）
      DL-->>Tr: onProgress(0〜1)
      Blob-->>DL: 完了（HTTP 200）
      alt Android 9 以下
        DL->>DL: PermissionsAndroid.request(WRITE_EXTERNAL_STORAGE)
        Note over DL: 拒否された場合は STORAGE_PERMISSION_DENIED を throw する
      end
      DL->>MS: MediaCollection.copyToMediaStore({ name, parentFolder: '', mimeType }, 'Download', path)
      DL->>DL: 一時ファイルとディレクトリを削除する
      DL-->>Tr: { savedName }
      Tr-->>Row: 状態 = done、Snackbar MSG-I01
    end
  end
  Tr->>Tr: タスクをリストから外し、次の pending を開始する（同時 1 件）
```

#### SEQ-04: アップロード（F-06 / F-07）

```mermaid
sequenceDiagram
  actor U as 利用者
  participant Scr as SCR-01（FAB）
  participant Pick as filePickerService
  participant Tr as transferStore
  participant S3 as s3Service
  participant Amp as Amplify Storage
  participant AWS as Amazon S3
  participant Tmp as tempFileService
  participant List as fileListStore

  U->>Scr: ＋ボタン
  Scr->>Pick: pickFiles()
  Pick->>Pick: getDocumentAsync({ multiple: true, type: '*/*', copyToCacheDirectory: true })
  alt キャンセル
    Pick-->>Scr: []
  else 選択あり
    Pick-->>Scr: PickedFile[]
    Scr->>Tr: enqueueUploads(files, fileListStore.prefix)（送信先は表示中のフォルダ）
    Tr->>Tr: UploadTask を pending で追加 → pumpUploads()
    loop running が 2 件未満で、pending がある間
      Tr->>S3: startUpload(bucket, task.prefix, task.file, onProgress)（prefix は追加時に確定。再試行も同じフォルダへ送る）
      S3->>S3: blob = await (await fetch(uri)).blob()
      S3->>Amp: uploadData({ path: toObjectKey(prefix, name), data: blob, options: { bucket, contentType, onProgress } })
      Amp->>AWS: PutObject、または CreateMultipartUpload / UploadPart... / CompleteMultipartUpload
      S3-->>Tr: { cancel, result }（cancel ハンドルを保持）
    end
    alt 成功
      Tr->>Tmp: deleteFile(uri)
      Tr->>Tr: status = 'done'
      Tr->>List: fetch('refresh')（実行中なら完了後にもう一度取得する）
    else キャンセル（isCancelError）
      Tr->>Tmp: deleteFile(uri)
      Tr->>Tr: status = 'canceled'
    else 失敗
      Tr->>Tr: status = 'failed'、error = classifyError(e)（一時ファイルは残す）
    end
    Tr->>Tr: pumpUploads()
  end
```

#### SEQ-05: Google ログイン（F-02）

```mermaid
sequenceDiagram
  actor U as 利用者
  participant Menu as MenuSheet
  participant Auth as authStore
  participant AuthSvc as authService
  participant Amp as Amplify Auth
  participant Hub as Hub（auth）
  participant List as fileListStore

  U->>Menu: 「Google でログイン」
  Menu->>Auth: signIn()
  Auth->>AuthSvc: signInWithGoogle()
  AuthSvc->>Amp: signInWithRedirect({ provider: 'Google' })
  Note over Amp: Custom Tabs で Hosted UI を開き、<br/>s3access://callback/ で戻ってトークンを交換する
  alt 利用者がブラウザを閉じた
    Amp-->>AuthSvc: throw UserCancelledException
    AuthSvc-->>Auth: throw AppError(SIGN_IN_CANCELED)
    Auth-->>Menu: Snackbar MSG-W01
  else 成功
    Hub-->>AuthSvc: 'signInWithRedirect'
    AuthSvc->>Amp: fetchAuthSession()（idToken.payload.email）
    AuthSvc-->>Auth: onAuthEvent({ type: 'signedIn', email })
    Auth->>Auth: status = 'signedIn'、email
    Auth->>List: fetch('initial')（使用バケットがログインユーザー用に変わる）
  else 失敗
    Hub-->>AuthSvc: 'signInWithRedirect_failure'
    AuthSvc-->>Auth: onAuthEvent({ type: 'signInFailed' })
    Auth-->>Menu: Snackbar MSG-E08
  end
```

#### SEQ-06: ログアウト（F-03）

```mermaid
sequenceDiagram
  actor U as 利用者
  participant Menu as MenuSheet
  participant Dlg as ConfirmDialog
  participant Tr as transferStore
  participant Auth as authStore
  participant AuthSvc as authService
  participant List as fileListStore

  U->>Menu: 「ログアウト」
  Menu->>Tr: hasActiveUploads()
  alt あり
    Menu->>Dlg: 表示（MSG-C01）
    alt 「キャンセル」
      Dlg-->>Menu: 中止
    else 「ログアウト」
      Menu->>Tr: cancelAllUploads()
    end
  end
  Menu->>Auth: signOut()
  Auth->>AuthSvc: signOut()（Amplify signOut。Hosted UI の /logout を含む）
  alt signOut が例外
    AuthSvc->>AuthSvc: signOut({ global: false }) の失敗を WARN ログに出す<br/>ローカルのトークンは Amplify が削除済み
  end
  Auth->>Auth: status = 'guest'、email = null
  Auth->>List: fetch('initial')
```

#### SEQ-07: バケット設定の保存（F-08）

```mermaid
sequenceDiagram
  actor U as 利用者
  participant Scr as SCR-02 settings.tsx
  participant V as validateBucketName
  participant Dlg as ConfirmDialog
  participant Tr as transferStore
  participant Set as settingsStore
  participant Repo as settingsRepository
  participant List as fileListStore

  U->>Scr: 保存
  Scr->>V: validate(guest)、validate(user)（trim 後）
  alt 違反あり
    V-->>Scr: BucketNameError[]
    Scr-->>U: 項目の下に MSG-V01〜V05 を表示
  else OK
    alt userBucket が変更され、かつ hasActiveUploads()
      Scr->>Dlg: 表示（MSG-C02）
      alt 「キャンセル」
        Dlg-->>Scr: 中止
      else 「変更する」
        Scr->>Tr: cancelAllUploads()
      end
    end
    Scr->>Set: save({ guestBucket, userBucket })
    Set->>Repo: AsyncStorage.setItem('s3access.settings.v1', JSON)
    alt 書き込み失敗
      Set-->>Scr: throw → Snackbar MSG-E09（画面に留まる）
    else 成功
      Scr->>List: resetToRoot()、fetch('initial')
      Scr->>Scr: router.back()、Snackbar MSG-I02
    end
  end
```

> 再取得のきっかけ: 設定保存後の再取得は設定画面（SCR-02）が行う。一覧画面（SCR-01）が自分で `resetToRoot()` と `fetch('initial')` を呼ぶのは、認証状態（`authStore.status`）が `initializing` 以外に変わったときだけとする（画面フォーカスのたびには再取得しない）。フォルダの移動による取得は `goTo` / `goUp` が行う。

#### SEQ-08: 認証の期限切れ（F-10 の AUTH_EXPIRED）

```mermaid
sequenceDiagram
  participant Hub as Hub（auth）
  participant AuthSvc as authService
  participant Auth as authStore
  participant Tr as transferStore
  participant List as fileListStore
  participant Snack as snackbarStore

  Hub-->>AuthSvc: 'tokenRefresh_failure'
  AuthSvc-->>Auth: onAuthEvent({ type: 'sessionExpired' })
  Auth->>Tr: failAllUploads(AUTH_EXPIRED)（実行中は cancel し、状態は 'failed' にする）
  Auth->>AuthSvc: signOut()（例外は無視）
  Auth->>Auth: status = 'guest'
  Auth->>Snack: show(MSG-W02)
  Auth->>List: fetch('initial')
```

- S3 操作の途中で `NotAuthorizedException` などが起き、`classifyError` が `AUTH_EXPIRED` を返した場合も、`authStore.handleSessionExpired()` を呼んで同じ処理を行う。二重に実行しないよう、`status === 'guest'` のときは何もしない。

### 1-2. アクティビティ図

#### ACT-01: アップロードキューの制御（transferStore.pumpUploads）

```mermaid
flowchart TD
  Start([pumpUploads 呼び出し]) --> Cnt{running 数 < UPLOAD_CONCURRENCY?}
  Cnt -->|いいえ| End([終了])
  Cnt -->|はい| Next{pending のタスクあり?}
  Next -->|なし| End
  Next -->|あり| Bucket{ログインユーザー用<br/>バケットが解決できる?<br/>status=signedIn かつ userBucket あり}
  Bucket -->|いいえ| Fail[そのタスクを failed にする<br/>error = BUCKET_NOT_SET<br/>または AUTH_EXPIRED] --> Cnt
  Bucket -->|はい| Run[status = running<br/>s3Service.startUpload を開始<br/>cancel ハンドルを Map に保持] --> Cnt
```

- 開始したタスクが終了（成功・失敗・キャンセル）したら、cancel ハンドルを Map から削除し、もう一度 `pumpUploads()` を呼ぶ。
- 進捗の通知は、ストアへの書き込みが過剰にならないよう、タスクごとに 1% 以上変化したときだけ反映する。

#### ACT-02: エラー分類（classifyError）

```mermaid
flowchart TD
  S([例外 e、isConnected]) --> A{e は AppError?}
  A -->|はい| R0[そのまま返す]
  A -->|いいえ| C{isCancelError e}
  C -->|はい| CANCELED
  C -->|いいえ| N{isConnected === false<br/>または e.name が NetworkError<br/>または e.message に Network request failed}
  N -->|はい| NETWORK
  N -->|いいえ| AU{e.name が NotAuthorizedException /<br/>UserUnAuthenticatedException /<br/>NoValidAuthTokens}
  AU -->|はい| AUTH_EXPIRED
  AU -->|いいえ| B{e.name が NoSuchBucket}
  B -->|はい| BUCKET_NOT_FOUND
  B -->|いいえ| D{e.name が AccessDenied /<br/>Forbidden、または<br/>httpStatusCode 403}
  D -->|はい| ACCESS_DENIED
  D -->|いいえ| NF{e.name が NotFound / NoSuchKey、<br/>または httpStatusCode 404}
  NF -->|はい| OBJECT_NOT_FOUND
  NF -->|いいえ| SF{メッセージに ENOSPC /<br/>No space left}
  SF -->|はい| STORAGE_FULL
  SF -->|いいえ| UNKNOWN
```

- `httpStatusCode` は `e.$metadata?.httpStatusCode`、または `e.underlyingError?.$metadata?.httpStatusCode` から読む。
- `UNKNOWN` には、元の `e.name` を `code` として保持する（MSG-E99 に表示する）。

#### ACT-03: バケット名の検証（validateBucketName）

```mermaid
flowchart TD
  S([入力 raw]) --> T[v = raw.trim]
  T --> E{v が空}
  E -->|はい| V01[REQUIRED]
  E -->|いいえ| L{3 ≤ 長さ ≤ 63}
  L -->|いいえ| V02[LENGTH]
  L -->|はい| C{/^[a-z0-9.-]+$/}
  C -->|いいえ| V03[CHARSET]
  C -->|はい| F{/^[a-z0-9].*[a-z0-9]$/ かつ .. を含まない}
  F -->|いいえ| V04[FORMAT]
  F -->|はい| IP{/^\d{1,3}(\.\d{1,3}){3}$/}
  IP -->|はい| V05[IP_ADDRESS]
  IP -->|いいえ| OK([ok: v])
```

- 最初に違反した 1 件だけを返す（メッセージは 5-3 の MSG-V01〜V05）。

---

## 2. クラス設計

関数・フック・ストアを単位とする。ストアは zustand の `create` で作り、状態と操作を 1 つのオブジェクトにまとめる。

### 2-1. クラス図

#### 型（`src/types/`）

```mermaid
classDiagram
  class FileItem {
    +kind: 'file'
    +key: string
    +name: string
    +size: number
    +lastModified: Date
  }
  class FolderItem {
    +kind: 'folder'
    +key: string
    +name: string
  }
  class ListEntry {
    <<union>>
    FolderItem | FileItem
  }
  class PathSegment {
    +label: string
    +prefix: string
  }
  class PickedFile {
    +uri: string
    +name: string
    +size: number|null
    +mimeType: string|null
  }
  class UploadTask {
    +id: string
    +file: PickedFile
    +prefix: string
    +status: UploadStatus
    +progress: number
    +error: AppError|null
    +opId: string
  }
  class DownloadTask {
    +id: string
    +key: string
    +name: string
    +status: DownloadStatus
    +progress: number
    +opId: string
  }
  class AppError {
    +type: AppErrorType
    +code: string|null
    +cause: unknown
  }
  class BucketSettings {
    +guestBucket: string
    +userBucket: string
  }
  class BucketRef {
    +bucketName: string
    +region: string
  }
  UploadTask --> PickedFile
  UploadTask --> AppError
```

#### ストアとサービス

```mermaid
classDiagram
  class authStore {
    +status: AuthStatus
    +email: string|null
    +initialize() Promise~void~
    +signIn() Promise~void~
    +signOut() Promise~void~
    +handleSessionExpired() Promise~void~
    -onAuthEvent(ev: AuthEvent) void
  }
  class settingsStore {
    +guestBucket: string
    +userBucket: string
    +loaded: boolean
    +load() Promise~void~
    +save(s: BucketSettings) Promise~void~
  }
  class fileListStore {
    +status: ListStatus
    +prefix: string
    +bucketName: string|null
    +items: ListEntry[]
    +error: AppError|null
    -requestSeq: number
    -refetchPending: boolean
    +fetch(mode: FetchMode) Promise~void~
    +goTo(prefix: string) Promise~void~
    +goUp() Promise~void~
    +resetToRoot() void
  }
  class transferStore {
    +uploads: UploadTask[]
    +downloads: DownloadTask[]
    +panelExpanded: boolean
    +enqueueUploads(files: PickedFile[], prefix: string) void
    +cancelUpload(id: string) void
    +retryUpload(id: string) void
    +clearUploads() void
    +cancelAllUploads() void
    +failAllUploads(err: AppError) void
    +hasActiveUploads() boolean
    +enqueueDownload(f: FileItem) void
    -pumpUploads() void
    -pumpDownloads() void
  }
  class snackbarStore {
    +current: SnackbarMessage|null
    +queue: SnackbarMessage[]
    +show(msg: SnackbarMessage) void
    +dismiss() void
  }
  class authService {
    +getAuthState() Promise~AuthState~
    +signInWithGoogle() Promise~void~
    +signOut() Promise~void~
    +subscribeAuthEvents(cb) Unsubscribe
  }
  class s3Service {
    +resolveBucket(status, settings, region) BucketRef|null
    +listFolder(bucket: BucketRef, prefix: string) Promise~ListEntry[]~
    +startUpload(bucket, prefix, file, onProgress) UploadHandle
    +getDownloadUrl(bucket, key) Promise~string~
  }
  class downloadService {
    +download(params) Promise~DownloadResult~
  }
  class filePickerService {
    +pickFiles() Promise~PickedFile[]~
  }
  class tempFileService {
    +deleteFile(uri: string) Promise~void~
    +sweepCache() Promise~void~
  }
  class settingsRepository {
    +load() Promise~BucketSettings~
    +save(s: BucketSettings) Promise~void~
  }
  class authStorage {
    +setItem(k, v) Promise~void~
    +getItem(k) Promise~string|null~
    +removeItem(k) Promise~void~
    +clear() Promise~void~
  }
  class logger {
    +debug(msg, ctx) void
    +info(msg, ctx) void
    +warn(msg, ctx) void
    +error(msg, ctx) void
  }

  authStore --> authService
  authStore --> transferStore
  authStore --> fileListStore
  authStore --> snackbarStore
  settingsStore --> settingsRepository
  fileListStore --> s3Service
  fileListStore --> authStore : 状態を参照
  fileListStore --> settingsStore : 状態を参照
  transferStore --> s3Service
  transferStore --> downloadService
  transferStore --> tempFileService
  transferStore --> fileListStore
  transferStore --> snackbarStore
  authService ..> authStorage : Amplify 経由
```

- ストア間の参照は `useXxxStore.getState()` で行う。循環して import しないよう、`authStore` から `transferStore` と `fileListStore` への呼び出しは、関数内での `getState()` に限る（モジュールの初期化時には参照しない）。

### 2-2. モジュール一覧

| モジュール | 配置 | 責務 | 主な依存 |
| --- | --- | --- | --- |
| RootLayout | `src/app/_layout.tsx` | 起動処理（SEQ-01）、Provider（PaperProvider、テーマ）、Stack の定義、Snackbar の常駐表示 | amplifyConfig、各ストア、authService |
| ListScreen | `src/app/index.tsx` | SCR-01。パスバー、一覧（フォルダ行とファイル行）、空状態、エラー状態、FAB、アップロード進捗パネル。Android の戻るボタン（`BackHandler`）をルート以外で `goUp` に割り当てる。購読は `useFocusEffect` で行い、一覧画面がフォーカス中のときだけ有効にする（設定画面を開いている間に戻るボタンを奪わないため）。パスバーの先頭に出すバケット名は `fileListStore.bucketName` を使い、画面でバケットを決めない | fileListStore、transferStore、authStore |
| SettingsScreen | `src/app/settings.tsx` | SCR-02。入力、検証、保存（SEQ-07） | settingsStore、transferStore、validateBucketName |
| NotFoundScreen | `src/app/+not-found.tsx` | 未定義のディープリンクを `/` へリダイレクトする | expo-router |
| HeaderBar | `src/components/HeaderBar.tsx` | 上へボタン（`onUp` が渡されたときだけ表示）、タイトル、ログイン状態バッジ、メニューボタン | authStore |
| PathBar | `src/components/PathBar.tsx` | パスバー。`toPathSegments` の結果を横スクロールで並べ、末尾以外のタップで `onSelect(prefix)` を呼ぶ。先頭のラベルはバケット名 | s3Path |
| FolderRow | `src/components/FolderRow.tsx` | フォルダ行（アイコン、名前、右向き矢印）。高さは `FILE_ROW_HEIGHT`。`React.memo` で包む | — |
| FileRow | `src/components/FileRow.tsx` | 1 行の表示（名前、日時、サイズ、ダウンロード進捗）。`React.memo` で包む。`onPress` は任意で、渡されないときはタップ不可（ダウンロード機能の実装までは渡さない） | format |
| ListStateView | `src/components/ListStateView.tsx` | 読み込み中、空、バケット未設定、エラーの表示と導線ボタン | messages |
| MenuSheet | `src/components/MenuSheet.tsx` | MOD-01（ボトムシート。react-native-paper の `Modal` で実装） | authStore、transferStore、expo-application |
| UploadPanel | `src/components/UploadPanel.tsx` | アップロード進捗パネル（F-07） | transferStore |
| ConfirmDialog | `src/components/ConfirmDialog.tsx` | DLG-01（react-native-paper の `Dialog`、`Portal`） | — |
| AppSnackbar | `src/components/AppSnackbar.tsx` | snackbarStore の内容を表示する | snackbarStore |
| authStore | `src/stores/authStore.ts` | 認証状態と、その変化に連動する処理 | authService、transferStore、fileListStore |
| settingsStore | `src/stores/settingsStore.ts` | バケット設定の保持と永続化 | settingsRepository |
| fileListStore | `src/stores/fileListStore.ts` | 一覧の取得、状態、古い結果の破棄 | s3Service、classifyError |
| transferStore | `src/stores/transferStore.ts` | アップロードとダウンロードのキュー、進捗、キャンセル、再試行 | s3Service、downloadService、tempFileService |
| snackbarStore | `src/stores/snackbarStore.ts` | 通知の表示キュー（1 件ずつ表示する。表示中に `show` されたものは `queue` に積み、`dismiss` で次を `current` にする） | — |
| amplifyConfig | `src/config/amplifyConfig.ts` | `Amplify.configure` と、トークン保存先の差し替え | env、authStorage |
| env | `src/config/env.ts` | `EXPO_PUBLIC_*` と `Constants.expoConfig.extra` の読み込みと必須チェック | expo-constants |
| constants | `src/config/constants.ts` | 固定のパラメータ（5-1 の定数） | — |
| authService | `src/services/authService.ts` | Amplify Auth のラッパーと Hub の購読 | aws-amplify/auth、aws-amplify/utils |
| authStorage | `src/services/authStorage.ts` | `KeyValueStorageInterface` の実装（キーのエンコード、値の分割） | expo-secure-store |
| s3Service | `src/services/s3Service.ts` | バケットの決定、一覧、アップロード、署名付き URL の発行 | aws-amplify/storage、s3Path |
| downloadService | `src/services/downloadService.ts` | ダウンロードと、OS ごとの保存（Android: MediaStore。iOS: 未対応エラー） | react-native-blob-util、PermissionsAndroid |
| filePickerService | `src/services/filePickerService.ts` | ドキュメントピッカーの呼び出しと、PickedFile への変換 | expo-document-picker |
| tempFileService | `src/services/tempFileService.ts` | 一時ファイルの削除と、起動時の掃除 | react-native-blob-util（fs） |
| settingsRepository | `src/services/settingsRepository.ts` | AsyncStorage の読み書きと、スキーマの検証 | AsyncStorage |
| networkService | `src/services/networkService.ts` | 現在の接続状態の取得（`NetInfo.fetch()`） | NetInfo |
| logger | `src/utils/logger.ts` | ログの出力（3-3） | — |
| format | `src/utils/format.ts` | `formatDateTime`、`formatSize` | — |
| s3Path | `src/utils/s3Path.ts` | `ROOT_PREFIX`、`toObjectKey(prefix, name)`、`toDisplayName(key, prefix)`、`isFolderKey(key)`、`folderNameOf(prefix)`、`parentPrefix(prefix)`、`toPathSegments(prefix, rootLabel)` | — |
| validateBucketName | `src/utils/validateBucketName.ts` | ACT-03 | — |
| errors | `src/utils/errors.ts` | `AppError`、`classifyError`（ACT-02）、`toMessage(error)` | messages |
| messages | `src/constants/messages.ts` | 5-3 のメッセージ定数 | — |
| testIds | `src/constants/testIds.ts` | 5-4 の testID 定数 | — |

#### 主要関数のシグネチャ

```ts
// src/types/index.ts
export type AuthStatus = 'initializing' | 'guest' | 'signedIn';
export type ListStatus = 'idle' | 'loading' | 'refreshing' | 'success' | 'error' | 'bucketNotSet';
export type FetchMode = 'initial' | 'refresh';
export type UploadStatus = 'pending' | 'running' | 'done' | 'failed' | 'canceled';
export type DownloadStatus = 'pending' | 'running';
export interface FileItem { kind: 'file'; key: string; name: string; size: number; lastModified: Date }
export interface FolderItem { kind: 'folder'; key: string; name: string } // key は末尾が '/' のパス
export type ListEntry = FolderItem | FileItem;
export interface PathSegment { label: string; prefix: string }
export type AppErrorType =
  | 'NETWORK' | 'AUTH_EXPIRED' | 'ACCESS_DENIED' | 'BUCKET_NOT_FOUND' | 'OBJECT_NOT_FOUND'
  | 'CANCELED' | 'STORAGE_FULL' | 'STORAGE_PERMISSION_DENIED' | 'BUCKET_NOT_SET'
  | 'SIGN_IN_CANCELED' | 'SIGN_IN_FAILED' | 'UNSUPPORTED_PLATFORM' | 'UNKNOWN';

export interface BucketRef { bucketName: string; region: string }
export interface UploadHandle { result: Promise<void>; cancel: () => void }
export type AuthEvent =
  | { type: 'signedIn'; email: string | null }
  | { type: 'signInFailed' }
  | { type: 'signedOut' }
  | { type: 'sessionExpired' };

// src/services/s3Service.ts
export function resolveBucket(status: AuthStatus, s: BucketSettings, region: string): BucketRef | null;
// signedIn → userBucket、それ以外 → guestBucket。空文字なら null。
// region は呼び出し側（ストア）が getEnv().region を渡す（s3Service を env に依存させず、単体テストしやすくするため）
export function listFolder(bucket: BucketRef, prefix: string): Promise<ListEntry[]>;
// prefix はルートなら ''、それ以外は末尾が '/'。現在のフォルダ直下だけを返す
export function sortEntries(entries: ListEntry[]): ListEntry[];
// フォルダ（名前の昇順）→ ファイル（lastModified の降順、同時刻は名前の昇順）
export function startUpload(bucket: BucketRef, prefix: string, file: PickedFile,
  onProgress: (ratio: number) => void): UploadHandle;
export function getDownloadUrl(bucket: BucketRef, key: string): Promise<string>;

// src/services/downloadService.ts
export function download(p: { url: string; fileName: string; mimeType: string;
  taskId: string; onProgress: (ratio: number) => void }): Promise<{ savedName: string }>;

// src/utils/errors.ts
export class AppError extends Error {
  constructor(public type: AppErrorType, public code: string | null = null, public cause?: unknown);
}
export function classifyError(e: unknown, isConnected?: boolean | null): AppError;

// src/utils/validateBucketName.ts
export type BucketNameError = 'REQUIRED' | 'LENGTH' | 'CHARSET' | 'FORMAT' | 'IP_ADDRESS';
export function validateBucketName(raw: string):
  { ok: true; value: string } | { ok: false; error: BucketNameError };

// src/utils/s3Path.ts
export const ROOT_PREFIX = '';
export function toObjectKey(prefix: string, name: string): string;  // prefix + name
export function toDisplayName(key: string, prefix: string): string; // key が prefix で始まれば除く
export function isFolderKey(key: string): boolean;                  // key.endsWith('/')
export function folderNameOf(prefix: string): string;               // 'a/b/' → 'b'、'' → ''
export function parentPrefix(prefix: string): string;               // 'a/b/' → 'a/'、'a/' → ''、'' → ''
export function toPathSegments(prefix: string, rootLabel: string): PathSegment[];
// 'a/b/' → [{ label: rootLabel, prefix: '' }, { label: 'a', prefix: 'a/' }, { label: 'b', prefix: 'a/b/' }]

// src/utils/format.ts
export function formatDateTime(d: Date): string; // 'YYYY/MM/DD HH:mm'（端末のタイムゾーン、ゼロ埋め）
export function formatSize(bytes: number): string;
// < 1024 → '{n} B'（整数）、以降は 1024 で割り、'{x.x} KB' / 'MB' / 'GB'（小数 1 桁、四捨五入）
// 1024 GB 以上も GB で表す
```

#### 共通化の方針

| 共通部品 | 使う側 | 目的 |
| --- | --- | --- |
| `classifyError` と `toMessage` | fileListStore、transferStore、authStore | エラーの分類と文言を 1 か所に集約する |
| `resolveBucket` | fileListStore、transferStore | 認証状態から使用バケットを決める処理を 1 か所に集約する（基本設計 1-4） |
| `s3Path` | s3Service、fileListStore、PathBar | キーの組み立て・分解とフォルダのパス計算を 1 か所に集約する（将来の O-07 への備え） |
| `ConfirmDialog` | MenuSheet、SettingsScreen | 確認ダイアログを共通化する |
| `snackbarStore` | すべてのストアと画面 | 通知の発生源を問わず、表示を 1 か所で行う |

---

## 3. 実装方針

### 3-1. プロジェクト構成

```
project-root/
├── app.config.ts            # Expo 設定（scheme、android.package、権限、plugins、extra）
├── eas.json                 # ビルドプロファイル（development / preview）
├── env.example              # EXPO_PUBLIC_* の雛形（.env.local は Git 管理外。.env* の名前は作業環境の制約で使えないため env.example とする）
├── jest.config.js           # preset: jest-expo、jest-junit
├── jest.setup.ts            # ネイティブモジュールのモック
├── src/
│   ├── app/                 # Expo Router の画面（_layout / index / settings / +not-found）
│   ├── components/          # UI コンポーネント
│   ├── stores/              # zustand ストア
│   ├── services/            # Amplify、ネイティブモジュール、OS 機能のラッパー
│   ├── config/              # env、定数、Amplify の初期化
│   ├── constants/           # メッセージ、testID
│   ├── types/               # 共通の型
│   ├── utils/               # 純粋関数（format、s3Path、errors、validateBucketName、logger）
│   └── test/                # テスト用ヘルパー（render ラッパーなど）
├── e2e/                     # Maestro（flows / subflows / fixtures）
├── tests/                   # reports（JUnit、カバレッジ）、evidence
└── .github/workflows/       # ci.yml / e2e-android.yml / build-android.yml
```

- `app.config.ts` の plugins: `expo-router`、`expo-secure-store`、`expo-build-properties`（`android.minSdkVersion: 26`、`usesCleartextTraffic: false`）、`expo-document-picker`。
- 権限: `android.permissions` に `WRITE_EXTERNAL_STORAGE` を書く。`maxSdkVersion=28` は、config plugin で `AndroidManifest.xml` に付与する。
- エントリーの先頭で `import 'react-native-get-random-values'` と `import '@aws-amplify/react-native'` を読み込む（`amplifyConfig.ts` の冒頭）。

**レイヤーの規則**

| レイヤー | してよいこと | してはいけないこと |
| --- | --- | --- |
| app/、components/ | ストアの状態の購読、操作の呼び出し、`router` による遷移 | services/ や Amplify、ネイティブモジュールの直接呼び出し。`try/catch` での独自のエラー分類 |
| stores/ | ユースケースの流れ、ほかのストアの `getState()`、services/ の呼び出し | React コンポーネントの import。UI 文言の組み立て（messages 経由にする） |
| services/ | 外部ライブラリの呼び出し、戻り値のアプリ型への変換 | ストアの参照。UI の表示 |
| utils/ | 純粋関数（`logger` だけは出力の副作用を許す） | 外部ライブラリの呼び出し（`logger` を除く） |

### 3-2. エラー処理・ログ出力

#### 3-2-1. エラー処理方針

- **AppError への変換**: services/ は外部の例外をそのまま投げる。例外の変換は stores/ で `classifyError(e, await networkService.isConnected())` を呼んで `AppError` にする。
  - 例外: `authStorage` と `settingsRepository` は、自分の失敗を `logger.error` に出したうえで再スローする。
- **画面での表示**: 画面は `AppError.type` だけで表示を分ける（5-3 の対応表）。`e.message` を画面に出してはいけない。

| AppErrorType | 発生箇所 | 利用者への通知 | 後処理 |
| --- | --- | --- | --- |
| NETWORK | 一覧、転送 | 一覧: ListStateView に MSG-E01 と再試行。転送: タスクが failed（MSG-E01） | — |
| AUTH_EXPIRED | 一覧、転送、Hub | Snackbar MSG-W02 | SEQ-08 |
| ACCESS_DENIED | 一覧、転送 | 一覧: MSG-E03 と「バケット設定へ」。転送: タスクが failed | — |
| BUCKET_NOT_FOUND | 一覧、転送 | 一覧: MSG-E04 と「バケット設定へ」 | — |
| OBJECT_NOT_FOUND | ダウンロード | Snackbar MSG-E05 | 一覧を再取得する |
| CANCELED | アップロード | なし | 状態を canceled にする |
| STORAGE_FULL | ダウンロード、アップロード | Snackbar または failed（MSG-E06） | 一時ファイルを削除する |
| STORAGE_PERMISSION_DENIED | ダウンロード（Android 9 以下） | Snackbar MSG-E07 | 一時ファイルを削除する |
| BUCKET_NOT_SET | 一覧、アップロード | 一覧: MSG-E02 と「バケット設定へ」。アップロード: failed | — |
| SIGN_IN_CANCELED | ログイン | Snackbar MSG-W01 | ゲストのまま |
| SIGN_IN_FAILED | ログイン | Snackbar MSG-E08 | ゲストのまま |
| UNSUPPORTED_PLATFORM | ダウンロード（iOS） | Snackbar MSG-E10 | — |
| UNKNOWN | すべて | MSG-E99（エラーコード付き）と再試行 | ERROR ログを出す |

- 想定外の例外で画面が落ちないよう、RootLayout に Error Boundary（Expo Router の `ErrorBoundary` エクスポート）を置き、「エラーが発生しました」と再読み込みボタンを表示する。

#### 3-2-2. 操作のトレーシング

自前のサーバーがないため、トレーシングはリクエスト単位ではなく**利用者の操作単位**で行う。

- 操作（一覧取得 1 回、アップロードタスク 1 件、ダウンロードタスク 1 件、ログイン 1 回、ログアウト 1 回）の開始時に、`opId`（`expo-crypto` の `randomUUID()`）を採番する。その操作の中で出すログにはすべて `opId` を付ける。
- アップロードとダウンロードでは、タスク ID をそのまま `opId` に使う。再試行のときは、同じタスク ID のまま `attempt` を加算してログに出す。
- AWS のリクエスト ID（`e.$metadata.requestId`）が取れる場合は、ERROR ログに `awsRequestId` として付ける。

#### 3-2-3. ログ設計

**出力先**: 端末のコンソール（`console.*`）だけとし、外部への送信はしない。収集基盤がないため、ログは開発中の調査（Metro や `adb logcat`）に使う。

**ログレベル**

| レベル | 意味 | 出力するビルド | 対応方針 | 出力例 |
| --- | --- | --- | --- | --- |
| DEBUG | 処理の中間状態 | development のみ | 対応不要 | 一覧の件数、キューの状態 |
| INFO | 正常系の重要イベント | development のみ | 対応不要 | ログイン成功、アップロード完了、設定の保存 |
| WARN | すぐには困らないが、頻発すると問題になる事象 | すべて | 開発者が次回の作業時に確認する | 起動時の掃除の失敗、ログアウト時の Hosted UI の失敗、未定義のディープリンク |
| ERROR | 想定外の失敗（UNKNOWN、保存の失敗） | すべて | 再現手順を確認し、Issue にする | `classifyError` が UNKNOWN を返した、AsyncStorage への書き込み失敗 |
| CRITICAL | アプリが動作を続けられない | すべて | すぐに修正する | env の必須値の欠落、`Amplify.configure` の失敗、Error Boundary での捕捉 |

- 利用者向けの想定内のエラー（NETWORK、ACCESS_DENIED など）は WARN とし、ERROR にはしない。

**形式**: 1 行の JSON とする。

```json
{"timestamp":"2026-12-11T09:00:00.000Z","level":"ERROR","opId":"6f1c...","event":"upload.failed","message":"アップロード失敗","errorType":"UNKNOWN","errorCode":"InternalError","awsRequestId":"ABCD...","attempt":2,"stack":"..."}
```

| 項目 | 形式 | 必須 |
| --- | --- | --- |
| timestamp | ISO 8601（UTC） | ○ |
| level | DEBUG / INFO / WARN / ERROR / CRITICAL | ○ |
| opId | UUID v4（操作に属さないログは `null`） | ○ |
| event | `<領域>.<事象>`（例: `list.fetched`、`auth.signedIn`） | ○ |
| message | 日本語の説明 | ○ |
| errorType / errorCode | AppErrorType と元の `e.name` | エラー時 |
| stack | スタックトレース | ERROR / CRITICAL |

**出力してはいけない値**（`logger` の内部でマスクする）

- 次のキーの値は `***` に置き換える: `url`、`token`、`idToken`、`accessToken`、`refreshToken`、`credentials`、`email`、`Authorization`、`accessKeyId`、`secretAccessKey`、`sessionToken`、`password`。
- 文字列の中身（`message`・`stack` を含むすべての文字列値）に埋まった秘密も伏せる。例外の message は stack にも入るため、キー名だけのマスクでは漏れる。
  - `accessKeyId=…`、`secretAccessKey: …`、`sessionToken=…`、`idToken=…`、`token=…`、`Authorization: Bearer …` などの「名前=値」「名前: 値」は、値を `***` にする。
  - AWS アクセスキー ID（`AKIA` / `ASIA` で始まる 20 文字）と JWT（`eyJ` で始まり `.` で 3 つに区切られた文字列）は `***` にする。
- `X-Amz-Signature` を含む文字列は、`?` 以降を削除する。

### 3-3. 禁止事項

- Amplify、`expo-secure-store`、`react-native-blob-util`、AsyncStorage を、services/ 以外から import しない。
- バケット名を、`resolveBucket` 以外で決めない。S3 の呼び出しで `options.bucket` を省略しない（Amplify の既定バケットに頼らない）。
- S3 キーやフォルダのパスを、`s3Path` 以外で組み立てたり分解したりしない（`prefix + name` や `split('/')` の直書きは禁止）。
- トークンを AsyncStorage に保存しない（Amplify の既定の保存先を使わない）。
- `console.*` を直接呼ばない。`logger` を使う（ESLint の `no-console` で検出する）。
- `EXPO_PUBLIC_*` に、秘密情報（アクセスキー、クライアントシークレット）を置かない。
- アップロードボタンを非表示にすることを、権限の制御と見なさない。認可は IAM で行う前提で、失敗時の ACCESS_DENIED を必ず処理する。
- 固定時間の待機（`setTimeout` でのポーリングなど）で、非同期処理の完了を待たない。
- 画面に `e.message` などの生のエラー文言を出さない。

---

## 4. ストレージ物理設計

DB を持たないため、テーブル、インデックス、制約の定義はない。一覧の並べ替え（更新日時の降順）はメモリ上で行う。重複実行の防止とキューの検索には、ストア内の配列と `Map`（タスク ID → cancel ハンドル）を使う。

### 4-1. S3

| 項目 | 値 |
| --- | --- |
| バケット | `resolveBucket` が返す `BucketRef`（バケット名は settingsStore、リージョンは `EXPO_PUBLIC_AWS_REGION`） |
| 一覧のプレフィックス | `fileListStore.prefix`。ルートは `ROOT_PREFIX`（`''`）、それ以外は末尾が `/` |
| 区切り文字 | `/`（`subpathStrategy: { strategy: 'exclude' }`。Amplify の既定の区切り文字） |
| フォルダ | `excludedSubpaths` の各要素（例: `a/b/`）を `{ kind: 'folder', key, name: folderNameOf(key) }` にする。`folderNameOf` が空文字（`a//` のように空の要素で終わるキー）のときは `name` に `key` を使う |
| オブジェクトキー | `toObjectKey(prefix, name)` = `prefix + name`。`name` は `PickedFile.name` をそのまま使う（正規化しない） |
| 表示名 | ファイル: `toDisplayName(key, prefix)` = `key.slice(prefix.length)`。フォルダ: `folderNameOf(key)` |
| 除外するキー | `items` のうち `isFolderKey(key)`（現在のフォルダ自身 `prefix` を含む）。下の階層は `items` には含まれない |
| Content-Type | `PickedFile.mimeType ?? 'application/octet-stream'` |
| マルチパートの閾値 | 5 MB（Amplify の既定。アプリでは指定しない） |
| 署名付き URL の有効期限 | 900 秒 |
| ダウンロード時の mimeType | 一覧取得の結果には Content-Type が含まれないため、拡張子から推定する（`application/octet-stream` を既定とする。推定表は `downloadService` 内に置く） |

- `list` の結果の各要素は `{ path, size, lastModified }` である。`size` か `lastModified` が欠けている要素は、それぞれ 0 と `new Date(0)` で補う。

### 4-2. 端末内ストレージ

#### AsyncStorage

| キー | 形式 | 読み込み時の検証 | 書き込み |
| --- | --- | --- | --- |
| `s3access.settings.v1` | `{"guestBucket":"<string>","userBucket":"<string>"}`（UTF-8 の JSON） | JSON として読めない、または型が違う場合は `{ guestBucket: '', userBucket: '' }` として扱い、WARN ログを出す。値も命名規則（ACT-03）で再検証し、違反（前後の空白を含む）があれば同様に未設定として扱う。空文字は未設定として許可する（保存後の改ざんされた値を S3 呼び出しに使わないため） | `settingsRepository.save` だけが書き込む。キーの `v1` は、形式を変えるときに `v2` へ移行するためのもの |

#### セキュアストレージ（`authStorage`）

Amplify の `KeyValueStorageInterface`（`setItem`、`getItem`、`removeItem`、`clear`）を実装する。

| 項目 | 仕様 |
| --- | --- |
| キーの変換 | `encodeKey(k)` = `'amp.' + k.replace(/[^A-Za-z0-9._-]/g, c => '_x' + c.charCodeAt(0).toString(16) + '_')` |
| 値の分割 | 1 件あたり 1,800 文字ごとに分割する。`{key}`（本体）には分割数を `"__chunks:N"` という形で保存し、各断片は `{key}.__0` から `{key}.__{N-1}` に保存する。1,800 文字以下の値は分割せず、`{key}` にそのまま保存する |
| 読み込み | `{key}` の値が `__chunks:N` で始まれば、断片を順に連結する。断片が欠けていれば `null` を返し、WARN ログを出す |
| 書き込み | ①キーを `amp.__index` に先に登録する ②既存の値と断片を削除する ③断片を書き、最後に本体（`__chunks:N`）を書く。③で失敗したら書きかけの断片を削除してから例外を再スローする（途中で中断しても、インデックスに載っているため `clear()` で回収できる） |
| 削除 | `{key}` と断片を削除する。断片は本体の分割数に頼らず、`{key}.__0` から連続して存在する限り削除する（本体が無いまま残った断片も消すため） |
| インデックスの更新 | `amp.__index` の読み出しと書き戻しはモジュール内で直列化する（Amplify が複数のキーを並行に保存しても項目を失わないため） |
| `clear()` | 書き込んだキーの一覧（`amp.__index` に JSON 配列で保存する）を順に削除し、最後に一覧自体も削除する |
| 保存オプション | `keychainAccessible: AFTER_FIRST_UNLOCK`（iOS 対応時の設定。Android では無視される） |

#### キャッシュディレクトリ

| パス | 作成者 | 削除のタイミング |
| --- | --- | --- |
| `{CacheDir}/downloads/{taskId}/{fileName}` | downloadService | MediaStore への保存後、または失敗時（ディレクトリごと削除する）。起動時の掃除 |
| ドキュメントピッカーのコピー（`{CacheDir}/DocumentPicker/...`） | expo-document-picker | アップロードの完了時、キャンセル時、失敗タスクのクリア時。起動時の掃除 |

- **起動時の掃除**（`sweepCache`）: `{CacheDir}/downloads` と `{CacheDir}/DocumentPicker` を、ディレクトリごと削除する。起動直後はキューが空なので、安全に削除できる。

---

## 5. 各種一覧

### 5-1. パラメータ一覧

#### 環境変数（`EXPO_PUBLIC_*`）

アプリに同梱され、誰でも読み出せる値として扱う。秘密情報は置かない。

| パラメータ名 | 説明 | デフォルト値 | 必須 |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_AWS_REGION` | リージョン | — | ○ |
| `EXPO_PUBLIC_USER_POOL_ID` | Cognito ユーザープール ID | — | ○ |
| `EXPO_PUBLIC_USER_POOL_CLIENT_ID` | Cognito アプリクライアント ID（シークレットなし） | — | ○ |
| `EXPO_PUBLIC_IDENTITY_POOL_ID` | Cognito ID プール ID | — | ○ |
| `EXPO_PUBLIC_OAUTH_DOMAIN` | Cognito ドメイン（`https://` なし） | — | ○ |

- 必須の値が欠けている場合は、`env.ts` で CRITICAL ログを出し、RootLayout は「設定が不足しています（{変数名}）」と表示して以降の処理を止める（開発者向けの表示）。

#### ビルド時の変数（`app.config.ts`）

| 変数 | 説明 | 値 |
| --- | --- | --- |
| `APP_ENV` | 環境 | `development` / `preview` |
| `ANDROID_PACKAGE` | アプリ ID | 既定は `com.example.s3access`（development では末尾に `.dev`）。正式な値は未確定 |

#### 固定値（`src/config/constants.ts`）

| 定数名 | 値 | 用途 |
| --- | --- | --- |
| `ROOT_PREFIX` | `''` | ルートのフォルダのパス（`s3Path` から再エクスポートする） |
| `LIST_INITIAL_RENDER` | 50 | FlatList の `initialNumToRender` と `maxToRenderPerBatch` |
| `UPLOAD_CONCURRENCY` | 2 | アップロードの同時実行数 |
| `DOWNLOAD_CONCURRENCY` | 1 | ダウンロードの同時実行数 |
| `PRESIGN_EXPIRES_SEC` | 900 | 署名付き URL の有効期限 |
| `PROGRESS_INTERVAL_MS` | 250 | ダウンロードの進捗を通知する間隔 |
| `OAUTH_SCOPES` | `['openid','email','profile']` | OAuth スコープ |
| `REDIRECT_SIGN_IN` / `REDIRECT_SIGN_OUT` | `'s3access://callback/'` / `'s3access://signout/'` | リダイレクト URI |
| `PLACEHOLDER_BUCKET` | `'s3access-placeholder'` | `Amplify.configure` 用の仮のバケット名（0 章 #1） |
| `SETTINGS_STORAGE_KEY` | `'s3access.settings.v1'` | AsyncStorage のキー |
| `SECURE_CHUNK_SIZE` | 1800 | セキュアストレージの値を分割する長さ |
| `FILE_ROW_HEIGHT` | 72 | `getItemLayout` で使う行の高さ（dp） |

### 5-2. コード一覧

#### AuthStatus（authStore.status）

| コード値 | 表示 | 説明 |
| --- | --- | --- |
| `initializing` | （スプラッシュ） | 起動処理中 |
| `guest` | 「ゲスト」 | 未ログイン（未認証 ID） |
| `signedIn` | 「ログイン中」 | ログイン済み（認証済み ID） |

#### ListStatus（fileListStore.status）

| コード値 | 画面の表示 |
| --- | --- |
| `idle` | なし（取得前） |
| `loading` | 中央のインジケーター（初回取得、フォルダの移動、バケットや認証の変更後） |
| `refreshing` | 既存の一覧と RefreshControl（プル、アップロード完了後） |
| `success` | 一覧（0 件なら MSG-I03） |
| `error` | ListStateView（エラーの種類に応じた文言と導線） |
| `bucketNotSet` | ListStateView（MSG-E02 と「バケット設定へ」） |

#### UploadStatus（UploadTask.status）

| コード値 | 表示名 | 遷移元 → 遷移先 | ボタン |
| --- | --- | --- | --- |
| `pending` | 待機中 | （追加）、failed から再試行 → running、canceled | キャンセル |
| `running` | 送信中 | pending → done、failed、canceled | キャンセル |
| `done` | 完了 | running → （クリア） | — |
| `failed` | 失敗 | running、pending（バケット未解決） → pending（再試行） | 再試行 |
| `canceled` | キャンセル | pending、running → （クリア） | — |

- 「クリア」は、全タスクが `done`、`failed`、`canceled` のいずれかのときだけ表示する。

#### DownloadStatus（DownloadTask.status）

| コード値 | 行の表示 |
| --- | --- |
| `pending` | 不確定のプログレスバー |
| `running` | 進捗率のプログレスバー |

- 終了したタスクは、配列から削除する（結果は Snackbar で通知する）。

#### AppErrorType

3-2-1 の表を参照。

### 5-3. メッセージ一覧

`src/constants/messages.ts` に定義し、画面とストアは ID で参照する。

| メッセージ ID | 種別 | 表示内容 | 表示タイミング |
| --- | --- | --- | --- |
| MSG-I01 | 成功 | ダウンロードに保存しました: {fileName} | ダウンロードの完了 |
| MSG-I02 | 成功 | 保存しました | バケット設定の保存 |
| MSG-I03 | 情報 | ファイルがありません | 一覧が 0 件 |
| MSG-I04 | 成功 | ログインしました | ログインの成功 |
| MSG-I05 | 成功 | ログアウトしました | ログアウトの完了 |
| MSG-W01 | 警告 | ログインをキャンセルしました | SIGN_IN_CANCELED |
| MSG-W02 | 警告 | ログインの有効期限が切れました。ゲストとして表示します | AUTH_EXPIRED |
| MSG-E01 | エラー | ネットワークに接続できません | NETWORK |
| MSG-E02 | エラー | バケット名を設定してください | BUCKET_NOT_SET |
| MSG-E03 | エラー | この操作は許可されていません。バケット名が正しいか確認してください | ACCESS_DENIED |
| MSG-E04 | エラー | バケットが見つかりません | BUCKET_NOT_FOUND |
| MSG-E05 | エラー | ファイルが見つかりません | OBJECT_NOT_FOUND |
| MSG-E06 | エラー | 端末の空き容量が不足しています | STORAGE_FULL |
| MSG-E07 | エラー | ストレージへの書き込みが許可されていません | STORAGE_PERMISSION_DENIED |
| MSG-E08 | エラー | ログインに失敗しました | SIGN_IN_FAILED |
| MSG-E09 | エラー | 設定を保存できませんでした | AsyncStorage への書き込み失敗 |
| MSG-E10 | エラー | この端末ではダウンロードに対応していません | UNSUPPORTED_PLATFORM（iOS） |
| MSG-E99 | エラー | エラーが発生しました（{code}） | UNKNOWN |
| MSG-C01 | 確認 | 「ログアウトしますか？」／「進行中のアップロードがあります。ログアウトするとすべてキャンセルされます。」／「キャンセル」「ログアウト」 | アップロード中のログアウト |
| MSG-C02 | 確認 | 「バケットを変更しますか？」／「進行中のアップロードがあります。変更するとすべてキャンセルされます。」／「キャンセル」「変更する」 | アップロード中のログインユーザー用バケットの変更 |
| MSG-V01 | 入力エラー | バケット名を入力してください | REQUIRED |
| MSG-V02 | 入力エラー | 3〜63 文字で入力してください | LENGTH |
| MSG-V03 | 入力エラー | 英小文字・数字・「.」「-」のみ使用できます | CHARSET |
| MSG-V04 | 入力エラー | 先頭と末尾は英小文字か数字にし、「..」は使用できません | FORMAT |
| MSG-V05 | 入力エラー | IP アドレス形式は使用できません | IP_ADDRESS |
| MSG-L01 | ラベル | バケット設定へ | ListStateView のボタン |
| MSG-L02 | ラベル | 再試行 | ListStateView のボタン、UploadPanel |
| MSG-L03 | ラベル | アップロード（完了 {done} / 全 {total} 件） | UploadPanel の見出し |
| MSG-L04 | ラベル | AWS 側で用意されたバケット名を入力してください。リージョン: {region} | SCR-02 の説明文 |
| MSG-L05 | ラベル | バージョン {version} ({build}) | MenuSheet（取得できない項目は `-` と表示する） |
| MSG-L06 | ラベル | 設定が不足しています（{name}） | env の欠落（開発者向け） |

### 5-4. testID 一覧

Jest と Maestro で共用する。形式は `<画面>-<要素>`。

| testID | 要素 |
| --- | --- |
| `list-header-badge` | ログイン状態バッジ |
| `list-menu-button` | メニューボタン |
| `list-up-button` | 上へボタン（ヘッダー） |
| `list-path-bar` | パスバー |
| `list-path-segment-{index}` | パスバーの要素（`{index}` は 0 始まり。0 がルート） |
| `list-flatlist` | ファイル一覧 |
| `list-folder-{name}` | フォルダ行（`{name}` はフォルダ名） |
| `list-row-{name}` | ファイル行（`{name}` は表示名） |
| `list-row-progress-{name}` | 行内の進捗バー |
| `list-state-message` | 空、未設定、エラーの文言 |
| `list-state-retry` | 再試行ボタン |
| `list-state-settings` | 「バケット設定へ」ボタン |
| `list-upload-fab` | アップロードボタン |
| `upload-panel-header` | 進捗パネルの見出し |
| `upload-task-{id}` / `upload-task-cancel-{id}` / `upload-task-retry-{id}` | タスク行、キャンセル、再試行 |
| `upload-panel-clear` | クリア |
| `menu-sign-in` / `menu-sign-out` / `menu-account` / `menu-settings` / `menu-version` | メニュー項目 |
| `settings-guest-input` / `settings-user-input` | バケット名の入力欄 |
| `settings-guest-error` / `settings-user-error` | 入力エラー |
| `settings-save` | 保存ボタン |
| `dialog-confirm` / `dialog-cancel` | 確認ダイアログのボタン |
| `snackbar` | Snackbar |

---

## 6. 外部インターフェース設計

### 6-1. Amazon Cognito

**接続先・操作方法**

| 項目 | 内容 |
| --- | --- |
| 接続先 | Hosted UI `https://{EXPO_PUBLIC_OAUTH_DOMAIN}`、`cognito-idp.{region}.amazonaws.com`、`cognito-identity.{region}.amazonaws.com` |
| 操作 | `/oauth2/authorize`、`/oauth2/token`、`/logout`、`GetId`、`GetCredentialsForIdentity` |
| 操作方法 | Amplify v6 の `signInWithRedirect`、`signOut`、`fetchAuthSession`、`Hub.listen('auth')` |

**Amplify の設定**

```ts
Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId, userPoolClientId, identityPoolId,
      allowGuestAccess: true,
      loginWith: { oauth: {
        domain, scopes: OAUTH_SCOPES,
        redirectSignIn: [REDIRECT_SIGN_IN], redirectSignOut: [REDIRECT_SIGN_OUT],
        responseType: 'code', providers: ['Google'],
      } },
    },
  },
  Storage: { S3: { bucket: PLACEHOLDER_BUCKET, region } },
});
cognitoUserPoolsTokenProvider.setKeyValueStorage(authStorage);
```

**プロトコル・データ形式・認証**

| 項目 | 内容 |
| --- | --- |
| プロトコル | HTTPS。OAuth 2.0 の認可コード + PKCE |
| データ形式 | JWT（ID、アクセス、リフレッシュ）、AWS の一時資格情報 |
| 認証情報の管理 | トークンは authStorage に保存する。資格情報はメモリだけで扱う |

**Hub イベントの対応**

| イベント | 処理 |
| --- | --- |
| `signInWithRedirect` | `onAuthEvent({ type: 'signedIn', email })`（SEQ-05） |
| `signInWithRedirect_failure` | `onAuthEvent({ type: 'signInFailed' })` |
| `tokenRefresh_failure` | `onAuthEvent({ type: 'sessionExpired' })`（SEQ-08） |
| `signedOut` | `status` が `signedIn` のときだけ、ゲストへ戻す（二重処理を防ぐ） |

### 6-2. Amazon S3

| 項目 | 内容 |
| --- | --- |
| 接続先 | `https://{bucket}.s3.{region}.amazonaws.com` |
| 操作 | ListObjectsV2、HeadObject、GetObject（署名付き URL）、PutObject、マルチパート一式、AbortMultipartUpload |
| 操作方法 | Amplify v6 の `list`、`getUrl`、`uploadData`。ファイル本体の取得は `react-native-blob-util` |
| データ形式 | 一覧: `{ items: { path, size, lastModified }[], excludedSubpaths?: string[] }`。本体: バイナリ |
| 認証 | Cognito の一時資格情報による SigV4 署名。署名付き URL は有効期限 900 秒 |
| 権限 | 基本設計の付録 A のとおり |

**エラー処理**: ACT-02 で分類し、3-2-1 の表に従って処理する。

- 自動の再試行は Amplify の既定（SDK のリトライ）に任せ、アプリ独自の自動再試行はしない。
- 利用者は、再試行ボタンで操作をやり直す。

### 6-3. OS 機能（Android）

| 機能 | API | 失敗時の処理 |
| --- | --- | --- |
| ファイル選択 | `DocumentPicker.getDocumentAsync` | `canceled: true` なら何もしない。例外は UNKNOWN |
| Download フォルダへの保存 | `ReactNativeBlobUtil.MediaCollection.copyToMediaStore` | ENOSPC なら STORAGE_FULL、それ以外は UNKNOWN |
| ストレージ権限（API 28 以下） | `PermissionsAndroid.request(WRITE_EXTERNAL_STORAGE)` | 拒否なら STORAGE_PERMISSION_DENIED |
| ディープリンク | Expo Router と Amplify（`@aws-amplify/rtn-web-browser`） | 未定義のパスは `/` へリダイレクトし、WARN ログを出す |

---

## 7. テスト方針の概要

テストレベルごとの仕様書は、`testspec-writer` で `docs/tests/{unit,integration,system}/` に作成する。

| レベル | 実行手段 | 対象 | 方針 |
| --- | --- | --- | --- |
| 単体 | Jest | utils/ の全関数、services/（Amplify とネイティブモジュールはモック）、stores/ の状態遷移、主要なコンポーネント | ACT-02 と ACT-03 は全分岐を網羅する。`format` は境界値（1023 / 1024 B、日付のゼロ埋め）を確認する。`authStorage` は分割の境界（1,800 / 1,801 文字）を確認する。`transferStore` は同時実行数、キャンセル、再試行、クリアの遷移を確認する |
| 結合 | Jest（ストアとサービスの連携、AWS はモック）、Maestro（テスト用の AWS 環境） | SEQ-01〜08 の流れ | 認証状態の変化 → バケットの切り替え → 一覧の再取得、ログアウト時の転送キャンセルの連鎖を確認する。0 章 #1、#2、#6 の実機での確認もここで行う |
| 総合 | Maestro（Android エミュレータ、実機） | 要件 F-01〜F-10 を利用者の視点で確認する | CI では、ゲストで操作できるフロー（一覧、ダウンロード、設定）を実行する。ログインが必要なフローは `login` タグを付け、手動で実行する。iOS と性能テストは対象外 |

- **カバレッジ**: 目標は utils/ で 90% 以上、stores/ と services/ で 80% 以上とする（CI では計測だけ行い、未達でも失敗にはしない）。
- **テストデータ**: テスト用バケットのルートに E2E 用のファイル（小 1 KB、中 6 MB、日本語名）を、フォルダ `docs/`（ファイル 1 件）と `docs/sub/`（ファイル 1 件）、空のフォルダ `empty/`（キー `empty/` の空オブジェクト）を事前に配置する。
