# 単体テスト仕様書: settingsStore（src/stores/settingsStore.ts）

## テスト方針

- 対象: `useSettingsStore` の `load` / `save` と状態 `guestBucket` / `userBucket` / `loaded`（詳細設計 2-2、SEQ-01、SEQ-07）。
- 外部依存 `@/services/settingsRepository` を `jest.mock` で差し替える（AsyncStorage に触れない）。
- 各テストの前に `useSettingsStore.setState({ guestBucket: '', userBucket: '', loaded: false })` で初期化する。
- 検証（ACT-03）と画面遷移は設定画面側の責務のため、このストアでは検証しない。
- 実行手段は `jest`。

## テストデータ方針

- バケット名は `guest-bucket`、`user-bucket` などのダミー値。

## テストケース一覧

## UT-SSTORE-001 初期状態

- **ID**: UT-SSTORE-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
読み込み前は空で `loaded: false`。
### 前提条件
モジュール読み込み直後（`jest.isolateModules`）。
### 入力
`getState()`
### 期待結果
`guestBucket === ''`、`userBucket === ''`、`loaded === false`。

## UT-SSTORE-002 load で保存済みの設定が反映される

- **ID**: UT-SSTORE-002
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
リポジトリの値を状態にコピーし、`loaded` を true にする。
### 前提条件
`settingsRepository.load` が `{ guestBucket: 'guest-bucket', userBucket: 'user-bucket' }` を resolve。
### 入力
`await load()`
### 期待結果
`guestBucket === 'guest-bucket'`、`userBucket === 'user-bucket'`、`loaded === true`。`settingsRepository.load` が 1 回呼ばれる。

## UT-SSTORE-003 load で未保存（空の設定）でも loaded は true

- **ID**: UT-SSTORE-003
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
空でも「読み込み済み」になる。
### 前提条件
`settingsRepository.load` が `{ guestBucket: '', userBucket: '' }` を resolve。
### 入力
`await load()`
### 期待結果
両バケットが空、`loaded === true`。

## UT-SSTORE-004 load 失敗時は状態を変えない

- **ID**: UT-SSTORE-004
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
リポジトリが予期せず reject した場合（通常は空の設定を返すが、防御的に確認）。
### 前提条件
`settingsRepository.load` が `Error('x')` で reject。事前の状態は初期値。
### 入力
`load()`
### 期待結果
同じ Error で reject。`loaded === false`、バケットは空のまま。

## UT-SSTORE-005 save 成功で永続化し、状態を更新する

- **ID**: UT-SSTORE-005
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
リポジトリの保存後に状態へ反映する。
### 前提条件
`settingsRepository.save` が resolve。
### 入力
`await save({ guestBucket: 'g-new', userBucket: 'u-new' })`
### 期待結果
`settingsRepository.save` が同じ引数で 1 回呼ばれる。`guestBucket === 'g-new'`、`userBucket === 'u-new'`。

## UT-SSTORE-006 save 失敗時は状態を変えず再スロー

- **ID**: UT-SSTORE-006
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
永続化に失敗した設定を画面に反映しない（MSG-E09 表示は画面側）。
### 前提条件
状態が `guestBucket: 'old-g'`、`userBucket: 'old-u'`。`settingsRepository.save` が `Error('disk')` で reject。
### 入力
`save({ guestBucket: 'new-g', userBucket: 'new-u' })`
### 期待結果
`'disk'` で reject。状態は `old-g` / `old-u` のまま。

## UT-SSTORE-007 save は loaded を変更しない

- **ID**: UT-SSTORE-007
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
`loaded` は `load` でのみ true になる。
### 前提条件
`loaded === false`、`save` は resolve。
### 入力
`await save({ guestBucket: 'a-bucket', userBucket: '' })`
### 期待結果
`loaded === false` のまま、バケット値は更新される。

## UT-SSTORE-008 空文字での save（設定の解除）

- **ID**: UT-SSTORE-008
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
空文字を保存すると、未設定状態に戻せる。
### 前提条件
状態が `guestBucket: 'g-bucket'`。
### 入力
`await save({ guestBucket: '', userBucket: '' })`
### 期待結果
両方 `''`。`settingsRepository.save` に空文字で渡される。
