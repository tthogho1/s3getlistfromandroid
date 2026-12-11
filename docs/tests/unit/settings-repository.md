# 単体テスト仕様書: settingsRepository（src/services/settingsRepository.ts）

## テスト方針

- 対象: `load()`、`save(s)`（詳細設計 4-2 AsyncStorage、SEQ-07、要件 F-08）。
- 外部依存 `@react-native-async-storage/async-storage` は、公式のジェスト用モック、または `getItem` / `setItem` を `jest.fn` にしたモックに置き換える。`@/utils/logger` もモックし、WARN / ERROR の呼び出しを検証する。
- 設計上、読み込み時は「JSON として読めない・型が違う」を不正とする。実装はさらに、保存後に改ざんされた値を S3 呼び出しに使わないよう、バケット名の命名規則も再検証する（設計の「再検証しない」より厳しい。実装の方針に従い、再検証の挙動をテストで固定する）。
- 実行手段は `jest`。

## テストデータ方針

- バケット名は `guest-bucket`、`user-bucket` などの架空の値。
- 不正 JSON は固定文字列で用意する。各テストの前に `jest.clearAllMocks()` で呼び出し履歴を初期化する。

## テストケース一覧

## UT-SREPO-001 未保存の場合は空の設定

- **ID**: UT-SREPO-001
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
初回起動時。ログは出さない。
### 前提条件
`getItem('s3access.settings.v1')` が `null` を返す。
### 入力
`load()`
### 期待結果
`{ guestBucket: '', userBucket: '' }`。`logger.warn` / `logger.error` は呼ばれない。

## UT-SREPO-002 保存済みの正しい設定を読み込む

- **ID**: UT-SREPO-002
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
読み込みキーが `s3access.settings.v1` で、値が復元される。
### 前提条件
`getItem` が `'{"guestBucket":"guest-bucket","userBucket":"user-bucket"}'` を返す。
### 入力
`load()`
### 期待結果
`{ guestBucket: 'guest-bucket', userBucket: 'user-bucket' }`。`getItem` が引数 `'s3access.settings.v1'` で 1 回呼ばれる。

## UT-SREPO-003 片方が空の設定は許可

- **ID**: UT-SREPO-003
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
空文字は「未設定」として有効。
### 前提条件
`getItem` が (a) `guestBucket` のみ空、(b) `userBucket` のみ空、(c) 両方空の JSON を返す。
### 入力
`load()`
### 期待結果
JSON の内容がそのまま返る。WARN ログは出ない。

## UT-SREPO-004 JSON として読めない → 空の設定と WARN

- **ID**: UT-SREPO-004
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
壊れた文字列。
### 前提条件
`getItem` が `'{not json'` を返す。
### 入力
`load()`
### 期待結果
`{ guestBucket: '', userBucket: '' }`。`logger.warn` が `event: 'settings.invalid'` で 1 回呼ばれる。例外は投げない。

## UT-SREPO-005 JSON だがオブジェクトでない → 空の設定と WARN

- **ID**: UT-SREPO-005
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
`null`、数値、文字列、真偽値の JSON。
### 前提条件
`getItem` が `'null'`、`'123'`、`'"text"'`、`'true'` を返す（4 ケース）。
### 入力
`load()`
### 期待結果
いずれも空の設定。`logger.warn` が `settings.invalid` で呼ばれる。

## UT-SREPO-006 型が違う / キーが欠けている → 空の設定と WARN

- **ID**: UT-SREPO-006
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
各項目が文字列でない、または存在しない。配列も不正。
### 前提条件
`getItem` が `'{"guestBucket":1,"userBucket":"abc"}'`、`'{"guestBucket":"abc"}'`、`'{"guestBucket":null,"userBucket":"abc"}'`、`'["abc","def"]'`、`'{}'` を返す（5 ケース）。
### 入力
`load()`
### 期待結果
いずれも空の設定。`logger.warn` が `settings.invalid` で呼ばれる。

## UT-SREPO-007 命名規則に違反する値（改ざん）→ 空の設定と WARN

- **ID**: UT-SREPO-007
- **観点**: セキュリティ
- **実行手段**: jest
- **理由**: -

### 概要
大文字、記号、2 文字、IP 形式などの不正なバケット名は、どちらか一方が不正でも設定全体を捨てる。
### 前提条件
`getItem` が `guestBucket: 'Bad_Name'`（userBucket は正常）、`userBucket: 'ab'`（guestBucket は正常）、`guestBucket: '192.168.0.1'` を含む JSON を返す（3 ケース）。
### 入力
`load()`
### 期待結果
いずれも `{ guestBucket: '', userBucket: '' }` で、`logger.warn` が `settings.invalid` で呼ばれる。

## UT-SREPO-008 前後に空白を含む値は不正

- **ID**: UT-SREPO-008
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
保存時に trim 済みの値だけを有効とする（trim して通る値でも、保存値そのままではないため不正）。
### 前提条件
`getItem` が `'{"guestBucket":" guest-bucket","userBucket":""}'` を返す。
### 入力
`load()`
### 期待結果
空の設定と WARN（`settings.invalid`）。

## UT-SREPO-009 余分なキーは無視する

- **ID**: UT-SREPO-009
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
将来の追加項目があっても、定義の 2 項目だけを返す。
### 前提条件
`getItem` が `'{"guestBucket":"abc","userBucket":"def","extra":1}'` を返す。
### 入力
`load()`
### 期待結果
`{ guestBucket: 'abc', userBucket: 'def' }`（`extra` を含まない）。

## UT-SREPO-010 読み込み失敗 → 空の設定と ERROR（例外は投げない）

- **ID**: UT-SREPO-010
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
AsyncStorage の失敗でアプリを止めない。
### 前提条件
`getItem` が `name: 'StorageError'` の Error で reject。
### 入力
`load()`
### 期待結果
`{ guestBucket: '', userBucket: '' }`。`logger.error` が `event: 'settings.loadFailed'`、`errorCode: 'StorageError'` で 1 回呼ばれる。

## UT-SREPO-011 load の戻り値を変更しても次回に影響しない

- **ID**: UT-SREPO-011
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
空の設定は呼び出しごとに別のオブジェクトで返る（共有定数の汚染を防ぐ）。
### 前提条件
`getItem` が `null`。
### 入力
`const a = await load(); a.guestBucket = 'x'; const b = await load();`
### 期待結果
`b` が `{ guestBucket: '', userBucket: '' }`。`a !== b`。

## UT-SREPO-012 save が正しいキーと JSON で書き込む

- **ID**: UT-SREPO-012
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
キーと、2 項目だけの JSON。
### 前提条件
`setItem` が resolve。
### 入力
`save({ guestBucket: 'guest-bucket', userBucket: 'user-bucket' })`
### 期待結果
`setItem` が `('s3access.settings.v1', '{"guestBucket":"guest-bucket","userBucket":"user-bucket"}')` で 1 回呼ばれ、`save` は resolve（戻り値 undefined）。

## UT-SREPO-013 save は余分なプロパティを書き込まない

- **ID**: UT-SREPO-013
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
呼び出し元が余分なプロパティを含むオブジェクトを渡しても、JSON は 2 項目だけ。
### 前提条件
`setItem` が resolve。
### 入力
`save({ guestBucket: 'a', userBucket: 'b', loaded: true } as any)`
### 期待結果
`setItem` の第 2 引数 JSON に `loaded` を含まない。

## UT-SREPO-014 save の失敗は ERROR ログを出して再スロー

- **ID**: UT-SREPO-014
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
書き込み失敗は呼び出し側（Snackbar MSG-E09 表示）に伝える。
### 前提条件
`setItem` が `name: 'QuotaError'` の Error で reject。
### 入力
`save({ guestBucket: 'a', userBucket: 'b' })`（上記 `'a'` は 1 文字だが、`save` は検証しない）
### 期待結果
同じ Error で reject。`logger.error` が `event: 'settings.saveFailed'`、`errorCode: 'QuotaError'` で 1 回呼ばれる。

## UT-SREPO-015 save → load の往復

- **ID**: UT-SREPO-015
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
メモリ上のフェイク AsyncStorage（Map）を使い、保存した設定がそのまま読み込める。
### 前提条件
`getItem` / `setItem` を Map ベースのフェイクにする。
### 入力
`save({ guestBucket: 'guest-bucket', userBucket: '' })` → `load()`
### 期待結果
`{ guestBucket: 'guest-bucket', userBucket: '' }`。
