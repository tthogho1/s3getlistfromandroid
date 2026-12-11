# 単体テスト仕様書: validateBucketName（src/utils/validateBucketName.ts）

## テスト方針

- 対象: `validateBucketName(raw)` と `BUCKET_NAME_ERROR_MESSAGE`（詳細設計 ACT-03、MSG-V01〜V05、要件 F-08）。
- ACT-03 の全分岐（REQUIRED / LENGTH / CHARSET / FORMAT / IP_ADDRESS / OK）を網羅する。
- 「最初に違反した 1 件だけを返す」ため、複数違反が重なる入力で判定順序を確認する。
- 純粋関数のためモック不要。実行手段は `jest`。

## テストデータ方針

- バケット名は架空の値（`my-bucket` 等）を使う。実在のバケット名・アカウント情報は使わない。
- 長さの境界は `'a'.repeat(n)` で生成する。

## テストケース一覧

## UT-BKT-001 正常なバケット名

- **ID**: UT-BKT-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
一般的な名前が ok になる。
### 前提条件
なし。
### 入力
`'my-bucket'`、`'my.bucket-01'`、`'abc'`
### 期待結果
`{ ok: true, value: <入力そのまま> }`。

## UT-BKT-002 前後の空白は trim して成功

- **ID**: UT-BKT-002
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
trim 後の値が `value` に入る。
### 前提条件
なし。
### 入力
`'  my-bucket \t'`
### 期待結果
`{ ok: true, value: 'my-bucket' }`。

## UT-BKT-003 空文字は REQUIRED

- **ID**: UT-BKT-003
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
必須入力が空の場合。
### 前提条件
なし。
### 入力
`''`
### 期待結果
`{ ok: false, error: 'REQUIRED' }`。

## UT-BKT-004 空白のみは REQUIRED

- **ID**: UT-BKT-004
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
trim 後に空になる入力は REQUIRED（LENGTH ではない）。
### 前提条件
なし。
### 入力
`'   '`、`'\t\n'`
### 期待結果
どちらも `{ ok: false, error: 'REQUIRED' }`。

## UT-BKT-005 2 文字は LENGTH（下限の 1 つ手前）

- **ID**: UT-BKT-005
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
最小長 3 未満。
### 前提条件
なし。
### 入力
`'ab'`
### 期待結果
`{ ok: false, error: 'LENGTH' }`。

## UT-BKT-006 3 文字は成功（下限）

- **ID**: UT-BKT-006
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
最小長ちょうど。
### 前提条件
なし。
### 入力
`'abc'`
### 期待結果
`{ ok: true, value: 'abc' }`。

## UT-BKT-007 63 文字は成功（上限）

- **ID**: UT-BKT-007
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
最大長ちょうど。
### 前提条件
なし。
### 入力
`'a'.repeat(63)`
### 期待結果
`{ ok: true, value: <同じ 63 文字> }`。

## UT-BKT-008 64 文字は LENGTH（上限の 1 つ上）

- **ID**: UT-BKT-008
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
最大長超過。
### 前提条件
なし。
### 入力
`'a'.repeat(64)`
### 期待結果
`{ ok: false, error: 'LENGTH' }`。

## UT-BKT-009 長さは trim 後で判定

- **ID**: UT-BKT-009
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
空白を含めて 64 文字でも、trim 後 63 文字なら成功。trim 後 2 文字なら LENGTH。
### 前提条件
なし。
### 入力
`' ' + 'a'.repeat(63)`、`'  ab  '`
### 期待結果
それぞれ ok、`LENGTH`。

## UT-BKT-010 大文字は CHARSET

- **ID**: UT-BKT-010
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
英大文字は使用不可。
### 前提条件
なし。
### 入力
`'My-Bucket'`
### 期待結果
`{ ok: false, error: 'CHARSET' }`。

## UT-BKT-011 使用できない記号・空白は CHARSET

- **ID**: UT-BKT-011
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
アンダースコア、スペース、スラッシュ、HTML タグ、日本語、絵文字を拒否する。
### 前提条件
なし。
### 入力
`'my_bucket'`、`'my bucket'`、`'my/bucket'`、`'<b>abc</b>'`、`'バケット名'`、`'abc😀'`
### 期待結果
すべて `{ ok: false, error: 'CHARSET' }`。

## UT-BKT-012 先頭がハイフン・ドットは FORMAT

- **ID**: UT-BKT-012
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
先頭は英小文字か数字のみ。
### 前提条件
なし。
### 入力
`'-bucket'`、`'.bucket'`
### 期待結果
どちらも `{ ok: false, error: 'FORMAT' }`。

## UT-BKT-013 末尾がハイフン・ドットは FORMAT

- **ID**: UT-BKT-013
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
末尾は英小文字か数字のみ。
### 前提条件
なし。
### 入力
`'bucket-'`、`'bucket.'`
### 期待結果
どちらも `{ ok: false, error: 'FORMAT' }`。

## UT-BKT-014 連続するドットは FORMAT

- **ID**: UT-BKT-014
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
`..` を含む名前を拒否する。
### 前提条件
なし。
### 入力
`'my..bucket'`
### 期待結果
`{ ok: false, error: 'FORMAT' }`。

## UT-BKT-015 IP アドレス形式は IP_ADDRESS

- **ID**: UT-BKT-015
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
`数字 1〜3 桁 × 4` の形式を拒否する（各桁の範囲 0〜255 は見ない）。
### 前提条件
なし。
### 入力
`'192.168.0.1'`、`'999.999.999.999'`
### 期待結果
どちらも `{ ok: false, error: 'IP_ADDRESS' }`。

## UT-BKT-016 IP アドレスに似ているが形式が違う名前は成功

- **ID**: UT-BKT-016
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
3 区切り、5 区切り、4 桁の数字を含む名前は IP 形式ではない。
### 前提条件
なし。
### 入力
`'192.168.0'`、`'1.2.3.4.5'`、`'1234.1.1.1'`、`'192.168.0.a'`
### 期待結果
すべて `{ ok: true, value: <入力> }`。

## UT-BKT-017 判定の優先順位（REQUIRED > LENGTH > CHARSET > FORMAT > IP）

- **ID**: UT-BKT-017
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
複数違反があるとき、最初に違反した 1 件のみ返す。
### 前提条件
なし。
### 入力
`'A'`（LENGTH と CHARSET に違反）、`'A'.repeat(3)`（CHARSET と FORMAT に違反）、`'-a-'`（FORMAT のみ）
### 期待結果
それぞれ `LENGTH`、`CHARSET`、`FORMAT`。

## UT-BKT-018 エラーとメッセージ ID の対応

- **ID**: UT-BKT-018
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
`BUCKET_NAME_ERROR_MESSAGE` が設計 5-3 の MSG-V01〜V05 と対応する。
### 前提条件
なし。
### 入力
`BUCKET_NAME_ERROR_MESSAGE`
### 期待結果
`REQUIRED→MSG-V01`、`LENGTH→MSG-V02`、`CHARSET→MSG-V03`、`FORMAT→MSG-V04`、`IP_ADDRESS→MSG-V05`。
