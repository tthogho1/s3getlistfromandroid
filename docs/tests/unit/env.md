# 単体テスト仕様書: env（src/config/env.ts）

## テスト方針

- 対象: `readEnv(source)`（詳細設計 5-1 環境変数）。第 1 引数にソースを注入できるため、`process.env` に依存せずテストする。
- `getEnv()` はモジュール内キャッシュ（グローバル状態）を持つため、単体テストの対象外とし、fileListStore など利用側ではモックする。
- 実行手段は `jest`。

## テストデータ方針

- 値はダミー（`ap-northeast-1`、`pool-id` 等）。実在の Cognito ID は使わない。

## テストケース一覧

## UT-ENV-001 全項目が揃っている

- **ID**: UT-ENV-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
5 変数すべてがあれば ok で Env に写像される。
### 前提条件
なし。
### 入力
`EXPO_PUBLIC_AWS_REGION='ap-northeast-1'`、`USER_POOL_ID='up'`、`USER_POOL_CLIENT_ID='uc'`、`IDENTITY_POOL_ID='ip'`、`OAUTH_DOMAIN='auth.example.com'`
### 期待結果
`{ ok: true, env: { region: 'ap-northeast-1', userPoolId: 'up', userPoolClientId: 'uc', identityPoolId: 'ip', oauthDomain: 'auth.example.com' } }`。

## UT-ENV-002 すべて未定義

- **ID**: UT-ENV-002
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
欠落した全変数名が一覧で返る。
### 前提条件
なし。
### 入力
`readEnv({})`
### 期待結果
`{ ok: false, missing: [5 つの変数名を定義順（REGION, USER_POOL_ID, USER_POOL_CLIENT_ID, IDENTITY_POOL_ID, OAUTH_DOMAIN）] }`。

## UT-ENV-003 一部だけ欠落

- **ID**: UT-ENV-003
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
欠けている変数だけが missing に入る。
### 前提条件
なし。
### 入力
5 変数のうち `EXPO_PUBLIC_IDENTITY_POOL_ID` だけを省略
### 期待結果
`{ ok: false, missing: ['EXPO_PUBLIC_IDENTITY_POOL_ID'] }`。

## UT-ENV-004 空文字・空白のみは欠落扱い

- **ID**: UT-ENV-004
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
`''` と `'   '` は未設定と同じ。
### 前提条件
なし。
### 入力
`EXPO_PUBLIC_AWS_REGION: ''`、`EXPO_PUBLIC_USER_POOL_ID: '   '`、他は有効値
### 期待結果
`missing` が `['EXPO_PUBLIC_AWS_REGION', 'EXPO_PUBLIC_USER_POOL_ID']`。

## UT-ENV-005 値の前後空白を除去する

- **ID**: UT-ENV-005
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
前後の空白が trim される。
### 前提条件
なし。
### 入力
`EXPO_PUBLIC_AWS_REGION: '  ap-northeast-1 '`（他は有効値）
### 期待結果
`env.region === 'ap-northeast-1'`。

## UT-ENV-006 OAuth ドメインのスキームを除去する

- **ID**: UT-ENV-006
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`https://` / `http://` 付きで設定されても、スキームなしになる（設計は「`https://` なし」）。
### 前提条件
なし。
### 入力
`EXPO_PUBLIC_OAUTH_DOMAIN` を `'https://auth.example.com'`、`'http://auth.example.com'`、`'auth.example.com'` の 3 通り
### 期待結果
いずれも `env.oauthDomain === 'auth.example.com'`。
