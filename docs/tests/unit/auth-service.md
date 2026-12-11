# 単体テスト仕様書: authService（src/services/authService.ts）

## テスト方針

- 対象: `getAuthState()`（詳細設計 SEQ-01、0 章 #3、要件 F-01 のトークン復元）。今回の実装範囲はログイン状態の判定のみ。ログイン・ログアウト・Hub 購読は対象外。
- `aws-amplify/auth` の `fetchAuthSession` を `jest.mock` で差し替える。`@/utils/logger` もモックして WARN ログを検証する。
- 実行手段は `jest`。

## テストデータ方針

- ID トークンは `{ payload: { email: 'user@example.com' } }` のようなダミーオブジェクト。実際の JWT 文字列は使わない。

## テストケース一覧

## UT-ASVC-001 ID トークンあり（email あり）→ signedIn

- **ID**: UT-ASVC-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
保存済みトークンが復元でき、email が ID トークンのペイロードから取得される。
### 前提条件
`fetchAuthSession` が `{ tokens: { idToken: { payload: { email: 'user@example.com' } } } }` を返す。
### 入力
`getAuthState()`
### 期待結果
`{ status: 'signedIn', email: 'user@example.com' }`。

## UT-ASVC-002 ID トークンあり（email クレームなし）→ signedIn・email は null

- **ID**: UT-ASVC-002
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
email が無くてもログイン状態は維持する。
### 前提条件
`fetchAuthSession` が `{ tokens: { idToken: { payload: {} } } }` を返す。
### 入力
`getAuthState()`
### 期待結果
`{ status: 'signedIn', email: null }`。

## UT-ASVC-003 email クレームが文字列でない → email は null

- **ID**: UT-ASVC-003
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
型が不正な値を採用しない。
### 前提条件
`payload.email` が数値 `123`、真偽値、配列の各ケース。
### 入力
`getAuthState()`
### 期待結果
いずれも `{ status: 'signedIn', email: null }`。

## UT-ASVC-004 トークンなし（ゲスト）→ guest

- **ID**: UT-ASVC-004
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
未ログイン時の状態。`tokens` が undefined の場合と、`tokens` はあるが `idToken` が無い場合の両方。
### 前提条件
`fetchAuthSession` が (a) `{}`、(b) `{ tokens: {} }`、(c) `{ tokens: undefined, identityId: 'x' }` を返す。
### 入力
`getAuthState()`
### 期待結果
いずれも `{ status: 'guest', email: null }`。WARN ログは出ない。

## UT-ASVC-005 fetchAuthSession が例外 → guest（WARN ログ）

- **ID**: UT-ASVC-005
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
トークンの復元に失敗してもアプリを止めず、ゲストとして扱う。
### 前提条件
`fetchAuthSession` が `name: 'NetworkError'` の Error で reject。
### 入力
`getAuthState()`
### 期待結果
reject せず `{ status: 'guest', email: null }` を返す。`logger.warn` が `event: 'auth.restoreFailed'`、`errorCode: 'NetworkError'` で 1 回呼ばれる。ログに email やトークンを含まない。

## UT-ASVC-006 例外が Error でない値

- **ID**: UT-ASVC-006
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
文字列などが reject されても同様に guest。
### 前提条件
`fetchAuthSession` が `'boom'` で reject。
### 入力
`getAuthState()`
### 期待結果
`{ status: 'guest', email: null }`。`logger.warn` の `errorCode` は `'Unknown'`。
