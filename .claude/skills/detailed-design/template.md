# 詳細設計書テンプレート

## 1. 処理シーケンス

### 1-1. 処理フロー図

機能の特性に応じてシーケンス図・アクティビティ図を使い分ける。兼用・組み合わせも可。[mermaid で表現しきれない場合は draw.io 等で作成する。]

- **シーケンス図**: API呼び出し・DB操作など、複数オブジェクト間の通信が中心の機能に使う
- **アクティビティ図**: 条件分岐・ループが多いバッチ処理や複雑な業務フローに使う

> 記入例について: 1-1 は自前のAPI・DBを持つ Web システムの例と、モバイルアプリ（React Native + AWS）の例を併記している。2章のクラス設計・3-1 のプロジェクト構成・5-1・6-1 はモバイルアプリの例。プロジェクトに合わせて置き換える。

#### [機能名] — 例: タスク作成（Web システムの例）

```mermaid
sequenceDiagram
  actor User as ユーザー
  participant Browser as ブラウザ(React)
  participant API as APIサーバ(Django)
  participant DB as データベース(PostgreSQL)

  User->>Browser: タスク作成フォームを送信
  Browser->>API: POST /api/v1/tasks
  API->>API: リクエストのバリデーション
  alt バリデーションエラー
    API-->>Browser: 400 Bad Request（エラー内容）
    Browser-->>User: エラーメッセージを表示
  else バリデーション成功
    API->>DB: INSERT INTO tasks
    DB-->>API: 作成されたタスク
    API-->>Browser: 201 Created（タスクデータ）
    Browser-->>User: タスク一覧画面へ遷移
  end
```

#### [機能名] — 例: ファイルのアップロード（モバイルアプリの例）

```mermaid
sequenceDiagram
  actor User as 利用者
  participant Screen as 一覧画面
  participant Store as transferStore
  participant S3Svc as s3.ts（Amplify Storage）
  participant S3 as Amazon S3

  User->>Screen: アップロードボタンをタップし、ファイルを選択
  Screen->>Store: アップロードタスクを追加（待機中）
  Store->>S3Svc: uploadData(path, blob, onProgress)
  S3Svc->>S3: CreateMultipartUpload / UploadPart（5MB 超の場合）
  S3-->>S3Svc: 進捗
  S3Svc-->>Store: onProgress（進捗率を更新）
  alt 利用者がキャンセル
    User->>Screen: キャンセルをタップ
    Screen->>Store: cancel(taskId)
    Store->>S3Svc: task.cancel()
    S3Svc->>S3: AbortMultipartUpload
    Store-->>Screen: 状態 = キャンセル
  else 完了
    S3-->>S3Svc: CompleteMultipartUpload 成功
    Store-->>Screen: 状態 = 完了、一覧を再取得
  else 失敗（403 / 通信エラー）
    Store-->>Screen: 状態 = 失敗（再試行ボタンを表示）
  end
```

#### [機能名] — 例: ログイン（Web システムの例）

```mermaid
sequenceDiagram
  actor User as ユーザー
  participant Browser as ブラウザ(React)
  participant API as APIサーバ(Django)
  participant DB as データベース(PostgreSQL)

  User->>Browser: メールアドレス・パスワードを入力して送信
  Browser->>API: POST /api/v1/auth/login
  API->>DB: SELECT * FROM users WHERE email = ?
  DB-->>API: ユーザー情報
  alt ユーザーが存在しない or パスワード不一致
    API-->>Browser: 401 Unauthorized
    Browser-->>User: 認証エラーメッセージを表示
  else 認証成功
    API->>API: JWT を生成
    API-->>Browser: 200 OK（JWT）
    Browser->>Browser: JWT をローカルストレージに保存
    Browser-->>User: タスク一覧画面へ遷移
  end
```

### 1-2. アクティビティ図

制御フロー（分岐・繰り返し処理）を示す。[mermaid で表現しきれない場合は draw.io 等で作成する。]

#### [処理名] — 例: 期日超過通知バッチ

```mermaid
flowchart TD
  Start([開始]) --> FetchTasks[期日超過・未完了タスクを取得]
  FetchTasks --> HasTasks{対象タスクあり?}
  HasTasks -->|なし| End([終了])
  HasTasks -->|あり| GroupByUser[担当者ごとにグルーピング]
  GroupByUser --> LoopUser[担当者ループ]
  LoopUser --> SendMail[通知メールを送信]
  SendMail --> MailResult{送信成功?}
  MailResult -->|成功| LogSuccess[成功ログを記録]
  MailResult -->|失敗・リトライ上限| LogError[エラーログを記録]
  LogSuccess --> NextUser{次の担当者あり?}
  LogError --> NextUser
  NextUser -->|あり| LoopUser
  NextUser -->|なし| End
```

---

## 2. クラス設計

### 2-1. クラス図

[mermaid で表現しきれない場合は draw.io 等で作成する。]

```mermaid
classDiagram
  class TaskRepository {
    +list(filters: TaskFilters) List~Task~
    +get(id: int) Task
    +create(data: TaskCreateInput) Task
    +update(id: int, data: TaskUpdateInput) Task
    +delete(id: int) void
  }

  class TaskService {
    -repo: TaskRepository
    +list_tasks(filters: TaskFilters) List~Task~
    +get_task(id: int) Task
    +create_task(user_id: int, data: TaskCreateInput) Task
    +update_task(id: int, data: TaskUpdateInput) Task
    +delete_task(id: int) void
    +export_csv(filters: TaskFilters) bytes
  }

  class TaskViewSet {
    -service: TaskService
    +list(request) Response
    +retrieve(request, id) Response
    +create(request) Response
    +update(request, id) Response
    +destroy(request, id) Response
    +export(request) Response
  }

  class Task {
    +id: int
    +assignee_id: int
    +created_by: int
    +title: str
    +description: str
    +status: str
    +due_date: date
    +created_at: datetime
    +updated_at: datetime
  }

  class NotificationService {
    +notify_overdue_tasks() void
    -fetch_overdue_tasks() List~Task~
    -send_mail(user: User, tasks: List~Task~) void
  }

  TaskViewSet --> TaskService : uses
  TaskService --> TaskRepository : uses
  TaskRepository --> Task : manages
  NotificationService --> TaskRepository : uses
```

### 2-2. クラス一覧

React Native ではクラスより関数・フック・ストアが単位になるため、「モジュール一覧」として同じ表で書いてよい。

| モジュール | 配置 | 責務 | 主な依存 |
| --- | --- | --- | --- |
| ListScreen | src/app/ListScreen.tsx | 一覧の表示・更新・ダウンロード開始 | useFiles, transferStore |
| useFiles | src/hooks/useFiles.ts | 一覧の取得・ソート・再取得 | s3.ts, authStore |
| authStore | src/stores/authStore.ts | 認証状態（ゲスト / ログイン）と使用バケット | auth.ts |
| transferStore | src/stores/transferStore.ts | アップロード／ダウンロードのキュー・進捗・キャンセル | s3.ts, download.ts |
| auth.ts | src/services/auth.ts | ログイン・ログアウト・状態判定 | aws-amplify/auth |
| s3.ts | src/services/s3.ts | 一覧・アップロード・署名付きURLの取得（バケット切替を集約） | aws-amplify/storage |
| download.ts | src/services/download.ts | ダウンロードと OS 別の保存処理 | react-native-blob-util, expo-sharing |
| secureTokenStorage.ts | src/services/secureTokenStorage.ts | 認証トークンのセキュア保存 | expo-secure-store |

---

## 3. 実装方針

命名規則・インデント・フォーマットは lint / フォーマッタ（ESLint / Prettier / TypeScript の型チェック 等）に委ねる。ここではツールで強制できない判断基準を定義する。

### 3-1. プロジェクト構成

```
project-root/
├── app.config.ts        # Expo 設定（環境ごとの設定値・権限・URLスキーム）
├── src/
│   ├── app/             # 画面
│   ├── components/      # 再利用可能な UI コンポーネント
│   ├── hooks/           # カスタムフック
│   ├── services/        # AWS・OS 機能の呼び出し（auth / s3 / download など）
│   ├── stores/          # 状態管理（zustand）
│   ├── config/          # 設定値の読み込み・Amplify の初期化
│   └── utils/           # 共通ユーティリティ（日付・サイズのフォーマット、エラー分類）
├── e2e/                 # maestro のフロー
└── tests/               # レポート・証跡の出力先
```

**レイヤー分割の方針**

- 画面・コンポーネント: 表示と操作の受付のみ。AWS や OS 機能を直接呼ばない
- フック・ストア: 画面の状態とユースケースの流れを担う。外部呼び出しは services を通す
- services: Amplify・ネイティブモジュールの呼び出しをここに集約する（テストではここをモックする）

### 3-2. エラー処理・ログ出力

**エラー処理方針**

| エラー種別 | HTTPステータス | 対応方針 |
| --- | --- | --- |
| バリデーションエラー | 400 | エラー内容をレスポンスに含めてクライアントに返す |
| 認証エラー | 401 | エラーメッセージのみ返す（詳細は返さない） |
| 権限エラー | 403 | エラーメッセージのみ返す |
| リソース未存在 | 404 | エラーメッセージを返す |
| サーバー内部エラー | 500 | エラーログを出力し、詳細をクライアントに返さない |

**リクエストトレーシング**

リクエスト受信時に UUID v4 のリクエストIDを採番し、そのリクエストで出力するすべてのログに付与する。レスポンスヘッダ（`X-Request-ID`）にも含め、クライアントからの問い合わせ時に追跡できるようにする。

```
# ログ出力例
{"timestamp": "2026-05-06T09:00:00Z", "level": "INFO", "request_id": "550e8400-e29b-41d4-a716-446655440000", "message": "タスク作成成功", "task_id": 42}
```

**ログレベル定義**

| レベル | 意味 | 対応方針 | 出力例 |
| --- | --- | --- | --- |
| DEBUG | 開発・調査時の詳細情報。本番では原則出力しない | 対応不要 | クエリパラメータ、処理の中間状態 |
| INFO | 正常系の重要イベントの記録 | 対応不要（定期的な傾向確認は推奨） | ログイン成功、タスク作成完了 |
| WARN | 今すぐ致命的ではないが、放置・頻発するとシステムに影響が出る事象 | 翌営業日までに原因を確認 | リトライ発生、外部API遅延、非推奨APIの呼び出し |
| ERROR | 即時対応が必要な障害。アラート通知と連動させる | 発生から30分以内に担当者が確認 | DB接続失敗、予期しない例外、データ不整合 |
| CRITICAL | システム全体が停止・継続不能な致命的障害 | 即時エスカレーション | アプリ起動失敗、設定ファイル読み込み不能 |

**ログに含める項目**

| 項目 | 形式 | 必須 |
| --- | --- | --- |
| timestamp | ISO 8601（UTC） | ○ |
| level | DEBUG / INFO / WARN / ERROR / CRITICAL | ○ |
| request_id | UUID v4 | ○ |
| message | 自然言語による説明 | ○ |
| stack_trace | エラー発生時のみ | エラー時のみ |
| error_code | アプリ定義のエラーコード | エラー時のみ |

### 3-3. 禁止事項

- SQL のハードコーディング禁止（ORM を使用すること）
- パスワード・シークレットキーのソースコードへの直書き禁止（環境変数で管理）
- フロントエンドでのビジネスロジック実装禁止（API サーバに実装すること）
- `print()` によるデバッグ出力禁止（ロガーを使用すること）

---

## 4. ストレージ物理設計

基本設計のスキーマ定義（`docs/specs/basic-design.md`）を実装レベルに具体化する。

### 4-1. インデックス設計

| テーブル名 | インデックス名 | 対象カラム | 種別 | 目的 |
| --- | --- | --- | --- | --- |
| tasks | idx_tasks_assignee_id | assignee_id | 通常 | 担当者によるタスク絞り込み |
| tasks | idx_tasks_status | status | 通常 | ステータスによる絞り込み |
| tasks | idx_tasks_due_date | due_date | 通常 | 期日超過タスク検索（バッチ処理） |
| users | idx_users_email | email | UNIQUE | ログイン時のメールアドレス検索 |

### 4-2. 制約・デフォルト値の詳細

#### tasks テーブル

| カラム名 | 追加制約 | デフォルト値 | 備考 |
| --- | --- | --- | --- |
| status | CHECK (status IN ('todo', 'in_progress', 'done')) | 'todo' | 3値のみ許容 |
| created_at | — | NOW() | INSERT 時に自動設定 |
| updated_at | — | NOW() | UPDATE 時にトリガーで自動更新 |

---

## 5. 各種一覧

### 5-1. パラメータ一覧（環境変数）

`EXPO_PUBLIC_*` の値はアプリに同梱され、**誰でも読める**。秘密にすべき値（アクセスキー、OAuth クライアントシークレット等）は置かない。

| パラメータ名 | 説明 | デフォルト値 | 必須 |
| --- | --- | --- | --- |
| EXPO_PUBLIC_AWS_REGION | リージョン | ap-northeast-1 | ○ |
| EXPO_PUBLIC_GUEST_BUCKET | ゲスト用バケット名 | — | ○ |
| EXPO_PUBLIC_USER_BUCKET | ログインユーザー用バケット名 | — | ○ |
| EXPO_PUBLIC_USER_POOL_ID | Cognito ユーザープールID | — | ○ |
| EXPO_PUBLIC_USER_POOL_CLIENT_ID | Cognito アプリクライアントID | — | ○ |
| EXPO_PUBLIC_IDENTITY_POOL_ID | Cognito IDプールID | — | ○ |
| EXPO_PUBLIC_OAUTH_DOMAIN | Cognito ドメイン | — | ○ |
| EXPO_PUBLIC_UPLOAD_CONCURRENCY | アップロード同時実行数 | 2 | — |

### 5-2. コード一覧

#### タスクステータス（tasks.status）

| コード値 | 表示名 | 説明 |
| --- | --- | --- |
| todo | 未着手 | 作成直後の初期ステータス |
| in_progress | 進行中 | 着手済みのタスク |
| done | 完了 | 完了したタスク |

### 5-3. メッセージ一覧

| メッセージID | 種別 | 表示内容 | 表示タイミング |
| --- | --- | --- | --- |
| MSG-001 | エラー | メールアドレスまたはパスワードが正しくありません | ログイン失敗時 |
| MSG-002 | エラー | タイトルは必須です | タスク保存時のバリデーションエラー |
| MSG-003 | エラー | タイトルは200文字以内で入力してください | タスク保存時のバリデーションエラー |
| MSG-004 | 確認 | タスクを削除しますか？この操作は取り消せません | タスク削除ボタン押下時 |
| MSG-005 | 成功 | タスクを作成しました | タスク作成完了時 |
| MSG-006 | 成功 | タスクを更新しました | タスク更新完了時 |
| MSG-007 | 成功 | タスクを削除しました | タスク削除完了時 |

---

## 6. 外部インターフェース設計

外部システムとの連携がない場合はこのセクションを削除する。

### 6-1. [外部システム名] — 例: Amazon S3

**接続先・操作方法**

| 項目 | 内容 |
| --- | --- |
| 接続先 | リージョンの S3 エンドポイント（バケット名は 5-1 の設定値） |
| 操作 | ListObjectsV2 / PutObject・マルチパート / GetObject（署名付きURL） |
| 操作方法 | AWS Amplify v6 の `list` / `uploadData` / `getUrl` を使用 |

**プロトコル・データ形式**

| 項目 | 内容 |
| --- | --- |
| プロトコル | HTTPS |
| データ形式 | 一覧は Amplify が返すオブジェクト、ファイル本体はバイナリ |
| キー命名 | `files/<ファイル名>` |

**認証・セキュリティ**

| 項目 | 内容 |
| --- | --- |
| 認証方式 | Cognito IDプールが払い出す一時資格情報による SigV4 署名 |
| 認証情報の管理 | アプリには持たない。トークンは expo-secure-store に保存 |
| 権限 | IAM ロール（未認証 / 認証済み）でバケット・操作を制限 |

**エラー・例外処理**

| エラー種別 | 対応方針 |
| --- | --- |
| 通信エラー・タイムアウト | 画面にエラーと再試行ボタンを表示（アップロードはファイル単位で失敗表示） |
| 403 AccessDenied | 「この操作は許可されていません」を表示 |
| 404 NotFound | 「ファイルが見つかりません」を表示し一覧を再取得 |
| 資格情報の期限切れ | Amplify が自動更新。失敗時はゲスト状態へ戻す |
