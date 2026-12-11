# 単体テスト仕様書: networkService（src/services/networkService.ts）

## テスト方針

- 対象: `isConnected()`（詳細設計 2-2、エラー分類の判定材料）。
- 外部依存 `@react-native-community/netinfo` の `fetch` を `jest.mock` で差し替える。
- 実行手段は `jest`。

## テストデータ方針

- NetInfo の状態は `{ isConnected: true/false/null }` のみを使うダミー。

## テストケース一覧

## UT-NET-001 接続中

- **ID**: UT-NET-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
接続状態がそのまま返る。
### 前提条件
`NetInfo.fetch` が `{ isConnected: true }` を返す。
### 入力
`isConnected()`
### 期待結果
`true`。

## UT-NET-002 未接続

- **ID**: UT-NET-002
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
未接続が false で返る。
### 前提条件
`NetInfo.fetch` が `{ isConnected: false }` を返す。
### 入力
`isConnected()`
### 期待結果
`false`。

## UT-NET-003 判定不能（isConnected が null）

- **ID**: UT-NET-003
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
未確定の状態は null のまま返す。
### 前提条件
`NetInfo.fetch` が `{ isConnected: null }` を返す。
### 入力
`isConnected()`
### 期待結果
`null`。

## UT-NET-004 NetInfo が例外 → null

- **ID**: UT-NET-004
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
接続状態の取得失敗で呼び出し元（エラー分類）を巻き込まない。
### 前提条件
`NetInfo.fetch` が reject。
### 入力
`isConnected()`
### 期待結果
reject せず `null`。
