# 単体テスト仕様書: fileListStore（src/stores/fileListStore.ts）

## テスト方針

- 対象: `useFileListStore.fetch(mode)` と状態 `status` / `items` / `error`（詳細設計 SEQ-02、5-2 ListStatus、3-2-1、3-2-3、要件 F-04・F-10）。
- 外部依存のモック
  - `@/services/s3Service`: `listFiles` を `jest.fn` に差し替える（`resolveBucket` は実物を使い、認証状態とバケット設定からの決定まで含めて確認する）。
  - `@/services/networkService`: `isConnected` を `jest.fn`（既定 `true`）。
  - `@/config/env`: `getEnv` が `{ region: 'ap-northeast-1' }` を返す。
  - `expo-crypto`: `randomUUID` が固定値（`'op-1'`、`'op-2'`…）を順に返す。
  - `@/utils/logger`: `logger.debug / warn / error` と `stackOf` を `jest.fn` にする（`stackOf` は固定値を返す）。
  - `authStore` と `settingsStore` は実物を使い、`setState` で状態を設定する。
- 古い結果の破棄（`requestSeq`）は、`listFiles` の Promise をテスト側で解決順を制御できる deferred にして検証する。固定時間の待機は使わない。
- 各テストの前に、`__resetRequestSeq()`、`useFileListStore.setState({ status: 'idle', items: [], error: null })`、`useAuthStore.setState({ status: 'guest', email: null })`、`useSettingsStore.setState({ guestBucket: 'guest-bucket', userBucket: 'user-bucket' })`、`jest.clearAllMocks()` を実行する（順序依存の排除）。
- 実 S3 との連携、画面の再取得の契機は結合テスト以降に委ねる。
- 実行手段は `jest`。

## テストデータ方針

- ファイルは `{ key: 'files/a.txt', name: 'a.txt', size: 10, lastModified: new Date('2026-12-01T00:00:00Z') }` などのダミー。
- 例外は `{ name, message, $metadata: { requestId: 'REQ-TEST-001' } }` 形式の架空のもの。

## テストケース一覧

## UT-LIST-001 初期状態

- **ID**: UT-LIST-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
取得前は `idle`。
### 前提条件
ストアを初期化した直後。
### 入力
`getState()`
### 期待結果
`status === 'idle'`、`items` が空、`error === null`。

## UT-LIST-002 initial 取得の成功

- **ID**: UT-LIST-002
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
`idle → loading → success`。
### 前提条件
`listFiles` が 2 件の FileItem を返す（deferred で制御）。
### 入力
`const p = fetch('initial')` → 途中の状態確認 → deferred を resolve → `await p`
### 期待結果
途中: `status === 'loading'`、`error === null`。完了後: `status === 'success'`、`items` が返却された 2 件（順序・内容そのまま）、`error === null`。

## UT-LIST-003 refresh 取得は refreshing になり既存の一覧を保持

- **ID**: UT-LIST-003
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
プル更新中は既存の一覧を消さない。
### 前提条件
`status: 'success'`、`items` に 1 件。`listFiles` は deferred。
### 入力
`const p = fetch('refresh')`
### 期待結果
途中: `status === 'refreshing'`、`items` は元の 1 件のまま。完了後: `status === 'success'`、`items` が新しい結果に置き換わる。

## UT-LIST-004 取得結果が 0 件

- **ID**: UT-LIST-004
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
0 件は success（空表示は画面側）。
### 前提条件
`listFiles` が `[]` を返す。
### 入力
`await fetch('initial')`
### 期待結果
`status === 'success'`、`items` が空、`error === null`。

## UT-LIST-005 ゲストはゲスト用バケットで一覧を取得

- **ID**: UT-LIST-005
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
使用バケットの決定と region の受け渡し。
### 前提条件
`authStore.status = 'guest'`、`guestBucket='guest-bucket'`、`userBucket='user-bucket'`。
### 入力
`await fetch('initial')`
### 期待結果
`listFiles` が 1 回、`{ bucketName: 'guest-bucket', region: 'ap-northeast-1' }` で呼ばれる。

## UT-LIST-006 signedIn はログインユーザー用バケットで取得

- **ID**: UT-LIST-006
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
認証状態の変化によるバケットの切り替え（単体としては引数の確認のみ）。
### 前提条件
`authStore.status = 'signedIn'`。
### 入力
`await fetch('initial')`
### 期待結果
`listFiles` が `{ bucketName: 'user-bucket', region: 'ap-northeast-1' }` で呼ばれる。

## UT-LIST-007 initializing もゲスト用バケットで取得

- **ID**: UT-LIST-007
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`signedIn` 以外はゲスト用。
### 前提条件
`authStore.status = 'initializing'`。
### 入力
`await fetch('initial')`
### 期待結果
`listFiles` が `guest-bucket` で呼ばれる。

## UT-LIST-008 バケット未設定 → bucketNotSet

- **ID**: UT-LIST-008
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
該当バケットが空なら S3 を呼ばない。
### 前提条件
`authStatus='guest'`、`guestBucket=''`。
### 入力
`await fetch('initial')`
### 期待結果
`status === 'bucketNotSet'`、`items` が空、`error` が `AppError`（`type === 'BUCKET_NOT_SET'`）。`listFiles` と `isConnected` は呼ばれない。`loading` を経由しない。

## UT-LIST-009 バケット未設定では既存の一覧を消す

- **ID**: UT-LIST-009
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
バケット設定を空にして再取得したとき、古いバケットの一覧を残さない。
### 前提条件
`status: 'success'`、`items` に 2 件。`guestBucket=''`。
### 入力
`await fetch('refresh')`
### 期待結果
`status === 'bucketNotSet'`、`items` が空。

## UT-LIST-010 signedIn でログインユーザー用バケットだけ未設定

- **ID**: UT-LIST-010
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
ゲスト用が設定済みでも、ログイン中は userBucket を見る（フォールバックしない）。
### 前提条件
`authStatus='signedIn'`、`guestBucket='guest-bucket'`、`userBucket=''`。
### 入力
`await fetch('initial')`
### 期待結果
`status === 'bucketNotSet'`、`listFiles` は呼ばれない。

## UT-LIST-011 失敗 → error（items は空）

- **ID**: UT-LIST-011
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
古い一覧を残さず、分類済みの AppError を保持する。
### 前提条件
`status: 'success'`、`items` に 1 件。`listFiles` が `{ name: 'AccessDenied', message: 'denied' }` で reject。`isConnected` が `true`。
### 入力
`await fetch('refresh')`
### 期待結果
`status === 'error'`、`items` が空、`error.type === 'ACCESS_DENIED'`、`error.code === 'AccessDenied'`。

## UT-LIST-012 エラー種別ごとの分類

- **ID**: UT-LIST-012
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`classifyError` が呼ばれ、各種別が `error.type` に入る。
### 前提条件
`isConnected` が `true`。`listFiles` が次の例外で reject（each）。
### 入力
`{ name: 'NotAuthorizedException' }`、`{ name: 'NoSuchBucket' }`、`{ name: 'AccessDenied' }`、`{ name: 'Foo', $metadata: { httpStatusCode: 404 } }`、`{ name: 'Foo' }`
### 期待結果
`error.type` がそれぞれ `AUTH_EXPIRED`、`BUCKET_NOT_FOUND`、`ACCESS_DENIED`、`OBJECT_NOT_FOUND`、`UNKNOWN`。いずれも `status === 'error'`。

## UT-LIST-013 未接続なら NETWORK として分類

- **ID**: UT-LIST-013
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`isConnected()` の結果が分類に渡される。
### 前提条件
`isConnected` が `false`。`listFiles` が `{ name: 'Foo' }` で reject。
### 入力
`await fetch('initial')`
### 期待結果
`error.type === 'NETWORK'`。

## UT-LIST-014 接続状態が判定不能（null）の場合は例外内容で分類

- **ID**: UT-LIST-014
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
null は未接続とみなさない。
### 前提条件
`isConnected` が `null`。`listFiles` が `{ name: 'Foo' }` で reject。
### 入力
`await fetch('initial')`
### 期待結果
`error.type === 'UNKNOWN'`。

## UT-LIST-015 想定内のエラーは WARN ログ

- **ID**: UT-LIST-015
- **観点**: ログレベル
- **実行手段**: jest
- **理由**: -

### 概要
NETWORK、AUTH_EXPIRED、ACCESS_DENIED などは ERROR にしない（設計 3-2-3）。
### 前提条件
`listFiles` が `{ name: 'AccessDenied', $metadata: { requestId: 'REQ-TEST-001' } }` で reject。UUID は `'op-1'`。
### 入力
`await fetch('initial')`
### 期待結果
`logger.warn` が 1 回、メッセージ `'一覧の取得に失敗しました'`、ctx が `{ opId: 'op-1', event: 'list.failed', errorType: 'ACCESS_DENIED', errorCode: 'AccessDenied', awsRequestId: 'REQ-TEST-001' }`。`logger.error` は呼ばれない。

## UT-LIST-016 UNKNOWN は ERROR ログ（stack 付き）

- **ID**: UT-LIST-016
- **観点**: ログレベル
- **実行手段**: jest
- **理由**: -

### 概要
想定外の失敗は ERROR で、stack を含む。
### 前提条件
`listFiles` が `{ name: 'InternalError', $metadata: { requestId: 'REQ-TEST-002' } }` で reject。`stackOf` は `'STACK'` を返す。
### 入力
`await fetch('initial')`
### 期待結果
`logger.error` が 1 回、ctx に `opId`、`event: 'list.failed'`、`errorType: 'UNKNOWN'`、`errorCode: 'InternalError'`、`awsRequestId: 'REQ-TEST-002'`、`stack: 'STACK'`。`logger.warn` は呼ばれない。

## UT-LIST-017 リクエスト ID が取れない場合は awsRequestId が null

- **ID**: UT-LIST-017
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
requestId の無い例外のログ。
### 前提条件
`listFiles` が `'string error'`（Error でない値）で reject。
### 入力
`await fetch('initial')`
### 期待結果
`error.type === 'UNKNOWN'`、`error.code === 'Unknown'`。ログ ctx の `awsRequestId === null`。

## UT-LIST-018 成功時の DEBUG ログ（件数と opId）

- **ID**: UT-LIST-018
- **観点**: ログの正確性
- **実行手段**: jest
- **理由**: -

### 概要
一覧取得の成功時にログを 1 件出す。
### 前提条件
`listFiles` が 3 件を返す。UUID は `'op-1'`。
### 入力
`await fetch('initial')`
### 期待結果
`logger.debug` が 1 回、ctx が `{ opId: 'op-1', event: 'list.fetched', count: 3 }`。ctx にファイル名・バケット名を含まない。

## UT-LIST-019 操作ごとに新しい opId を採番

- **ID**: UT-LIST-019
- **観点**: ログの正確性
- **実行手段**: jest
- **理由**: -

### 概要
`fetch` 1 回ごとに `randomUUID` が呼ばれ、異なる opId がログに付く。
### 前提条件
`randomUUID` が `'op-1'`、`'op-2'` を順に返す。
### 入力
`await fetch('initial')`、`await fetch('refresh')`
### 期待結果
`randomUUID` が 2 回。`logger.debug` の opId が順に `'op-1'`、`'op-2'`。

## UT-LIST-020 エラーからの再試行で loading → success

- **ID**: UT-LIST-020
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
再試行ボタン相当（`fetch('initial')`）の再実行で error が解消される。
### 前提条件
1 回目 `listFiles` が reject（`status: 'error'`、`error` 設定済み）、2 回目は deferred で成功。
### 入力
`const p = fetch('initial')`
### 期待結果
途中: `status === 'loading'`、`error === null`。完了後: `status === 'success'`、`items` が新しい結果、`error === null`。

## UT-LIST-021 bucketNotSet からの回復

- **ID**: UT-LIST-021
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
バケット設定後の再取得で bucketNotSet が解消される。
### 前提条件
`status: 'bucketNotSet'`、`error` 設定済み。`guestBucket` を `'guest-bucket'` に更新。`listFiles` が成功。
### 入力
`await fetch('initial')`
### 期待結果
`status === 'success'`、`error === null`。

## UT-LIST-022 古い成功結果は破棄される（後発の要求が先に完了）

- **ID**: UT-LIST-022
- **観点**: 非同期処理
- **実行手段**: jest
- **理由**: -

### 概要
要求 A（古い）より要求 B（新しい）が先に完了し、その後 A が完了しても B の結果が残る。
### 前提条件
`listFiles` が呼び出しごとの deferred（A、B）を返す。
### 入力
`pA = fetch('initial')`、`pB = fetch('refresh')` → B を `[itemB]` で resolve → A を `[itemA]` で resolve → 両方 await
### 期待結果
最終 `status === 'success'`、`items` が `[itemB]`。`logger.debug`（list.fetched）は B の 1 回のみ。

## UT-LIST-023 古い要求が先に完了しても破棄される

- **ID**: UT-LIST-023
- **観点**: 非同期処理
- **実行手段**: jest
- **理由**: -

### 概要
A が完了した時点で B が進行中なら、A の結果を反映しない（途中でバケットや認証が変わった場合を想定）。
### 前提条件
UT-LIST-022 と同じ deferred。
### 入力
`pA = fetch('initial')`、`pB = fetch('initial')` → A を `[itemA]` で resolve して await → 状態確認 → B を `[itemB]` で resolve
### 期待結果
A 完了直後: `status === 'loading'`、`items` が空（`itemA` を含まない）。B 完了後: `items === [itemB]`。

## UT-LIST-024 古い要求の失敗は破棄される

- **ID**: UT-LIST-024
- **観点**: 非同期処理
- **実行手段**: jest
- **理由**: -

### 概要
古い要求の例外は、状態にもログにも反映されない。
### 前提条件
UT-LIST-022 と同じ deferred。
### 入力
`pA = fetch('initial')`、`pB = fetch('initial')` → B を `[itemB]` で resolve → A を `{ name: 'AccessDenied' }` で reject → 両方 await
### 期待結果
最終 `status === 'success'`、`items === [itemB]`、`error === null`。`logger.warn` / `logger.error` は呼ばれない。

## UT-LIST-025 進行中の要求は bucketNotSet 到達後に破棄される

- **ID**: UT-LIST-025
- **観点**: 非同期処理
- **実行手段**: jest
- **理由**: -

### 概要
要求 A が進行中にバケット設定が空になり、再取得で bucketNotSet になった場合、後で完了した A が上書きしない。
### 前提条件
`guestBucket='guest-bucket'` で A を開始（deferred）。その後 `guestBucket=''` に変更。
### 入力
`pA = fetch('initial')` → `guestBucket` を空に → `await fetch('initial')`（B）→ A を `[itemA]` で resolve → `await pA`
### 期待結果
B 完了後および A 完了後とも `status === 'bucketNotSet'`、`items` が空。

## UT-LIST-026 要求番号の初期化

- **ID**: UT-LIST-026
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
テスト用 `__resetRequestSeq()` 後でも通常の取得ができる（モジュール状態がテスト間に漏れない）。
### 前提条件
`await fetch('initial')` を 2 回実行済み。
### 入力
`__resetRequestSeq()` → `await fetch('initial')`
### 期待結果
`status === 'success'`。

## UT-LIST-027 失敗時の再接続判定は失敗時のみ

- **ID**: UT-LIST-027
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
成功時は不要な接続確認をしない。
### 前提条件
`listFiles` が成功。
### 入力
`await fetch('initial')`
### 期待結果
`isConnected` の呼び出しが 0 回。

## UT-LIST-028 古い要求の失敗でも接続確認中に新しい要求が完了した場合は破棄される

- **ID**: UT-LIST-028
- **観点**: 非同期処理
- **実行手段**: jest
- **理由**: -

### 概要
`classifyError` に渡す接続確認（非同期）の待機中に新しい要求が開始されても、古い要求のエラーは反映されない。
### 前提条件
`isConnected` が deferred を返す。`listFiles` の 1 回目は reject、2 回目は deferred。
### 入力
`pA = fetch('initial')`（reject 済みで接続確認待ち）→ `pB = fetch('initial')` → 接続確認を resolve(`true`) → `await pA`
### 期待結果
A 完了時点で `status` は `error` にならず（B の `loading` のまま）、`logger.warn` / `logger.error` は呼ばれない。
