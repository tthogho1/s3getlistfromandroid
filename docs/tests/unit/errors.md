# 単体テスト仕様書: errors（src/utils/errors.ts）

## テスト方針

- 対象: `AppError`、`classifyError(e, isConnected)`（詳細設計 ACT-02）、`toMessage(error)`、`needsSettingsLink(type)`、`awsRequestIdOf(e)`（3-2-1、3-2-2、5-3）。
- 0 章 #8「エラーの分類条件は単体テストで全分岐を検証する」に従い、ACT-02 の全分岐と、判定順序（先に一致した分類が勝つ）を確認する。
- 純粋関数のためモック不要。実行手段は `jest`。例外オブジェクトは `{ name, message, $metadata }` 形式のプレーンオブジェクトまたは `Error` で生成する。
- 画面には `e.message` を出さない（3-3）ため、`toMessage` が元の例外文言を含まないことを確認する。

## テストデータ方針

- 例外はテスト内で生成する架空のもの。リクエスト ID は `'REQ-TEST-001'` のようなダミー値。

## テストケース一覧

## UT-ERR-001 AppError の構築（既定値）

- **ID**: UT-ERR-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
type だけを渡したときの既定値と継承関係。
### 前提条件
なし。
### 入力
`new AppError('NETWORK')`
### 期待結果
`type === 'NETWORK'`、`code === null`、`cause === undefined`、`name === 'AppError'`、`message === 'NETWORK'`、`instanceof Error`。

## UT-ERR-002 AppError の構築（code・cause 指定）

- **ID**: UT-ERR-002
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
code と cause を保持する。
### 前提条件
なし。
### 入力
`new AppError('UNKNOWN', 'Foo', origErr)`
### 期待結果
`code === 'Foo'`、`cause === origErr`（同一参照）。

## UT-ERR-003 既存の AppError はそのまま返す

- **ID**: UT-ERR-003
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
AppError は再分類せず同一インスタンスを返す（`isConnected === false` でも変わらない）。
### 前提条件
なし。
### 入力
`classifyError(new AppError('BUCKET_NOT_SET'), false)`
### 期待結果
戻り値が入力と同一参照で、`type === 'BUCKET_NOT_SET'`。

## UT-ERR-004 キャンセル → CANCELED

- **ID**: UT-ERR-004
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`name === 'CanceledError'` を CANCELED とする。
### 前提条件
なし。
### 入力
`classifyError({ name: 'CanceledError', message: 'x' })`
### 期待結果
`type === 'CANCELED'`、`code === 'CanceledError'`、`cause` は入力。

## UT-ERR-005 キャンセル判定がネットワーク判定より優先

- **ID**: UT-ERR-005
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
ACT-02 の順序（C が N より先）の確認。
### 前提条件
なし。
### 入力
`classifyError({ name: 'CanceledError' }, false)`
### 期待結果
`type === 'CANCELED'`。

## UT-ERR-006 未接続（isConnected === false）→ NETWORK

- **ID**: UT-ERR-006
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
接続状態が false なら、例外の中身に関係なく NETWORK。
### 前提条件
なし。
### 入力
`classifyError({ name: 'AccessDenied' }, false)`
### 期待結果
`type === 'NETWORK'`（ACCESS_DENIED ではない）。

## UT-ERR-007 name が NetworkError → NETWORK

- **ID**: UT-ERR-007
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
接続状態が true / null / 未指定でも name で NETWORK になる。
### 前提条件
なし。
### 入力
`classifyError({ name: 'NetworkError' }, true)`
### 期待結果
`type === 'NETWORK'`、`code === 'NetworkError'`。

## UT-ERR-008 message に Network request failed → NETWORK

- **ID**: UT-ERR-008
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`TypeError: Network request failed`（fetch の失敗）を NETWORK にする。underlyingError.message に含まれる場合も同様。
### 前提条件
なし。
### 入力
`classifyError(new TypeError('Network request failed'), true)`、`classifyError({ name: 'Foo', underlyingError: { message: 'Network request failed' } }, true)`
### 期待結果
どちらも `type === 'NETWORK'`。

## UT-ERR-009 isConnected が true / null / 未指定のとき NETWORK にしない

- **ID**: UT-ERR-009
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
接続状態が「判定不能（null）」でも未接続とみなさない。
### 前提条件
なし。
### 入力
`classifyError({ name: 'Foo' }, null)`、`classifyError({ name: 'Foo' }, true)`、`classifyError({ name: 'Foo' })`
### 期待結果
すべて `type === 'UNKNOWN'`。

## UT-ERR-010 認証エラー名 → AUTH_EXPIRED

- **ID**: UT-ERR-010
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
3 つの名前すべてを AUTH_EXPIRED にする。
### 前提条件
なし。
### 入力
name が `NotAuthorizedException`、`UserUnAuthenticatedException`、`NoValidAuthTokens` の例外（3 件）
### 期待結果
すべて `type === 'AUTH_EXPIRED'`、`code` は各 name。

## UT-ERR-011 NoSuchBucket → BUCKET_NOT_FOUND

- **ID**: UT-ERR-011
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
バケット不存在。404 が付いていても OBJECT_NOT_FOUND ではなく BUCKET_NOT_FOUND（判定順）。
### 前提条件
なし。
### 入力
`classifyError({ name: 'NoSuchBucket', $metadata: { httpStatusCode: 404 } })`
### 期待結果
`type === 'BUCKET_NOT_FOUND'`。

## UT-ERR-012 AccessDenied / Forbidden → ACCESS_DENIED

- **ID**: UT-ERR-012
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
name による判定。
### 前提条件
なし。
### 入力
`{ name: 'AccessDenied' }`、`{ name: 'Forbidden' }`
### 期待結果
どちらも `type === 'ACCESS_DENIED'`。

## UT-ERR-013 HTTP 403 → ACCESS_DENIED

- **ID**: UT-ERR-013
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
name が未知でも、`$metadata.httpStatusCode === 403`、または `underlyingError.$metadata.httpStatusCode === 403` なら ACCESS_DENIED。
### 前提条件
なし。
### 入力
`{ name: 'Foo', $metadata: { httpStatusCode: 403 } }`、`{ name: 'Foo', underlyingError: { $metadata: { httpStatusCode: 403 } } }`
### 期待結果
どちらも `type === 'ACCESS_DENIED'`。

## UT-ERR-014 NotFound / NoSuchKey → OBJECT_NOT_FOUND

- **ID**: UT-ERR-014
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
name による判定。
### 前提条件
なし。
### 入力
`{ name: 'NotFound' }`、`{ name: 'NoSuchKey' }`
### 期待結果
どちらも `type === 'OBJECT_NOT_FOUND'`。

## UT-ERR-015 HTTP 404 → OBJECT_NOT_FOUND

- **ID**: UT-ERR-015
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`$metadata` 直下、または `underlyingError.$metadata` の 404。
### 前提条件
なし。
### 入力
`{ name: 'Foo', $metadata: { httpStatusCode: 404 } }`、`{ name: 'Foo', underlyingError: { $metadata: { httpStatusCode: 404 } } }`
### 期待結果
どちらも `type === 'OBJECT_NOT_FOUND'`。

## UT-ERR-016 ENOSPC / No space left → STORAGE_FULL

- **ID**: UT-ERR-016
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
メッセージ文言による判定。
### 前提条件
なし。
### 入力
`{ name: 'Error', message: 'write failed: ENOSPC' }`、`{ name: 'Error', message: 'No space left on device' }`
### 期待結果
どちらも `type === 'STORAGE_FULL'`。

## UT-ERR-017 上記に該当しない → UNKNOWN（元の name を code に保持）

- **ID**: UT-ERR-017
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
最終分岐。code に元の `e.name` が入る（MSG-E99 用）。
### 前提条件
なし。
### 入力
`classifyError({ name: 'InternalError', message: 'oops', $metadata: { httpStatusCode: 500 } })`
### 期待結果
`type === 'UNKNOWN'`、`code === 'InternalError'`、`cause` は入力。

## UT-ERR-018 name が無い例外 → UNKNOWN（code は Unknown）

- **ID**: UT-ERR-018
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
name が取れないとき code は文字列 `'Unknown'`。
### 前提条件
なし。
### 入力
`{ message: 'x' }`
### 期待結果
`type === 'UNKNOWN'`、`code === 'Unknown'`。

## UT-ERR-019 例外がオブジェクトでない値

- **ID**: UT-ERR-019
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
文字列・数値・null・undefined が投げられても例外にならず UNKNOWN。`isConnected === false` なら NETWORK。
### 前提条件
なし。
### 入力
`classifyError('boom')`、`classifyError(42)`、`classifyError(null)`、`classifyError(undefined)`、`classifyError('boom', false)`
### 期待結果
前 4 件は `type === 'UNKNOWN'`、`code === 'Unknown'`。最後は `type === 'NETWORK'`。

## UT-ERR-020 name / httpStatusCode の型が不正

- **ID**: UT-ERR-020
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
name が数値、httpStatusCode が文字列 `'403'` のとき、判定に使わない。
### 前提条件
なし。
### 入力
`{ name: 123, $metadata: { httpStatusCode: '403' } }`
### 期待結果
`type === 'UNKNOWN'`、`code === 'Unknown'`。

## UT-ERR-021 underlyingError の name でも分類する

- **ID**: UT-ERR-021
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
ラップされた例外の内側の name を判定に使う。code は外側の name を優先する。
### 前提条件
なし。
### 入力
`{ name: 'StorageError', underlyingError: { name: 'NoSuchBucket' } }`
### 期待結果
`type === 'BUCKET_NOT_FOUND'`、`code === 'StorageError'`。

## UT-ERR-022 判定順序（認証 > バケット > アクセス拒否 > 404）

- **ID**: UT-ERR-022
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
複数条件を満たす例外で、ACT-02 の順に最初の分類が採用される。
### 前提条件
なし。
### 入力
(a) `{ name: 'NotAuthorizedException', $metadata: { httpStatusCode: 403 } }`、(b) `{ name: 'NotFound', $metadata: { httpStatusCode: 403 } }`、(c) `{ name: 'Foo', message: 'ENOSPC', $metadata: { httpStatusCode: 404 } }`
### 期待結果
(a) `AUTH_EXPIRED`、(b) `ACCESS_DENIED`（name の NotFound より先に 403 が評価される）、(c) `OBJECT_NOT_FOUND`。

## UT-ERR-023 toMessage の種別ごとの対応

- **ID**: UT-ERR-023
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
AppErrorType と MSG ID の対応（設計 3-2-1 / 5-3）。
### 前提条件
なし。
### 入力
各 type の `new AppError(type)` を `toMessage` に渡す
### 期待結果
`NETWORK→MSG-E01`、`AUTH_EXPIRED→MSG-W02`、`BUCKET_NOT_SET→MSG-E02`、`ACCESS_DENIED→MSG-E03`、`BUCKET_NOT_FOUND→MSG-E04`、`OBJECT_NOT_FOUND→MSG-E05`、`STORAGE_FULL→MSG-E06`、`STORAGE_PERMISSION_DENIED→MSG-E07`、`SIGN_IN_CANCELED→MSG-W01`、`SIGN_IN_FAILED→MSG-E08`、`UNSUPPORTED_PLATFORM→MSG-E10` の文言（messages.ts の定義と完全一致）。

## UT-ERR-024 toMessage（UNKNOWN は code 付き MSG-E99）

- **ID**: UT-ERR-024
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
UNKNOWN と CANCELED（対応表なし）は MSG-E99。code が null なら type 名を使う。
### 前提条件
なし。
### 入力
`new AppError('UNKNOWN', 'InternalError')`、`new AppError('UNKNOWN')`、`new AppError('CANCELED')`
### 期待結果
それぞれ `'エラーが発生しました（InternalError）'`、`'エラーが発生しました（UNKNOWN）'`、`'エラーが発生しました（CANCELED）'`。

## UT-ERR-025 toMessage は元の例外メッセージを含まない

- **ID**: UT-ERR-025
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
`e.message` を画面に出さない（3-3）。
### 前提条件
なし。
### 入力
`toMessage(classifyError({ name: 'Foo', message: 'secret-detail-xyz' }))`
### 期待結果
戻り値に `'secret-detail-xyz'` を含まない。

## UT-ERR-026 needsSettingsLink

- **ID**: UT-ERR-026
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
「バケット設定へ」を出す種別だけ true。
### 前提条件
なし。
### 入力
全 AppErrorType（13 種）
### 期待結果
`ACCESS_DENIED`、`BUCKET_NOT_FOUND`、`BUCKET_NOT_SET` のみ `true`。他は `false`。

## UT-ERR-027 awsRequestIdOf

- **ID**: UT-ERR-027
- **観点**: ログの正確性
- **実行手段**: jest
- **理由**: -

### 概要
`$metadata.requestId`、なければ `underlyingError.$metadata.requestId` を返す。取れなければ null。
### 前提条件
なし。
### 入力
`{ $metadata: { requestId: 'REQ-TEST-001' } }`、`{ underlyingError: { $metadata: { requestId: 'REQ-TEST-002' } } }`、`{}`、`{ $metadata: { requestId: 123 } }`、`'str'`、`null`
### 期待結果
`'REQ-TEST-001'`、`'REQ-TEST-002'`、`null`、`null`、`null`、`null`。
