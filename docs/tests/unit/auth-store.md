# 単体テスト仕様書: authStore（src/stores/authStore.ts）

## テスト方針

- 対象: `useAuthStore` の `initialize()` と状態 `status` / `email`（詳細設計 SEQ-01、要件 F-01）。ログイン・ログアウト・セッション期限切れは今回未実装のため対象外。
- 外部依存 `@/services/authService` の `getAuthState` を `jest.mock` で差し替える。
- 各テストの前に `useAuthStore.setState({ status: 'initializing', email: null })` で初期化する。
- 実行手段は `jest`。

## テストデータ方針

- email は `user@example.com`（ダミー）。

## テストケース一覧

## UT-ASTORE-001 初期状態

- **ID**: UT-ASTORE-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
起動直後は `initializing`。
### 前提条件
モジュール読み込み直後（`jest.isolateModules`）。
### 入力
`getState()`
### 期待結果
`status === 'initializing'`、`email === null`。

## UT-ASTORE-002 トークンあり → signedIn と email

- **ID**: UT-ASTORE-002
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
`getAuthState` の結果を状態に反映する。
### 前提条件
`getAuthState` が `{ status: 'signedIn', email: 'user@example.com' }` を resolve。
### 入力
`await initialize()`
### 期待結果
`status === 'signedIn'`、`email === 'user@example.com'`。

## UT-ASTORE-003 トークンなし → guest

- **ID**: UT-ASTORE-003
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
未ログイン（またはトークン復元の失敗）。
### 前提条件
`getAuthState` が `{ status: 'guest', email: null }` を resolve。
### 入力
`await initialize()`
### 期待結果
`status === 'guest'`、`email === null`。

## UT-ASTORE-004 email が null の signedIn

- **ID**: UT-ASTORE-004
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
email クレームが取れなくてもログイン状態を保つ。
### 前提条件
`getAuthState` が `{ status: 'signedIn', email: null }` を resolve。
### 入力
`await initialize()`
### 期待結果
`status === 'signedIn'`、`email === null`。

## UT-ASTORE-005 initialize は 1 回の呼び出しで getAuthState を 1 回だけ呼ぶ

- **ID**: UT-ASTORE-005
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
余計な再取得をしない。
### 前提条件
`getAuthState` が guest を resolve。
### 入力
`await initialize()`
### 期待結果
`getAuthState` の呼び出しが 1 回。

## UT-ASTORE-006 initialize の完了前は initializing のまま

- **ID**: UT-ASTORE-006
- **観点**: 非同期処理
- **実行手段**: jest
- **理由**: -

### 概要
解決待ちの間はスプラッシュ維持のため `initializing` を保つ。
### 前提条件
`getAuthState` が、テスト側で制御できる Promise（deferred）を返す。
### 入力
`const p = initialize()`（未解決）→ 状態を確認 → deferred を resolve → `await p`
### 期待結果
確認時点は `initializing`。解決後に `signedIn` へ遷移。

## UT-ASTORE-007 再度の initialize で状態が更新される

- **ID**: UT-ASTORE-007
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
2 回目の結果で状態が上書きされる（状態が残らない）。
### 前提条件
1 回目は signedIn、2 回目は guest を返す。
### 入力
`initialize()` を 2 回
### 期待結果
最終状態が `status === 'guest'`、`email === null`。

## UT-ASTORE-008 getAuthState が reject した場合は状態を変えない

- **ID**: UT-ASTORE-008
- **観点**: 例外の発生
- **実行手段**: jest
- **理由**: -

### 概要
サービスは例外を投げない契約だが、投げられた場合にストアが誤った状態へ遷移しない。
### 前提条件
`getAuthState` が `Error('x')` で reject。
### 入力
`initialize()`
### 期待結果
同じ Error で reject。`status === 'initializing'`、`email === null` のまま。
