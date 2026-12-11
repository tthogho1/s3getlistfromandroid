# 単体テスト仕様書: s3Path（src/utils/s3Path.ts）

## テスト方針

- 対象: `toObjectKey(name)`、`toDisplayName(key)`、`isFolderKey(key)`、`FILES_PREFIX`（詳細設計 4-1、3-3）。
- 純粋関数のためモック不要。実行手段は `jest`。
- `name` は正規化しない仕様（そのまま連結）であることを確認する。

## テストデータ方針

- ファイル名はダミー（`a.txt`、日本語名、スペース・記号入り）を使う。個人情報は使わない。

## テストケース一覧

## UT-S3P-001 FILES_PREFIX の値

- **ID**: UT-S3P-001
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
プレフィックス定数が設計どおり。
### 前提条件
なし。
### 入力
`FILES_PREFIX`
### 期待結果
`'files/'`。

## UT-S3P-002 キーの組み立て（通常名）

- **ID**: UT-S3P-002
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
名前の前に `files/` が付く。
### 前提条件
なし。
### 入力
`toObjectKey('a.txt')`
### 期待結果
`'files/a.txt'`。

## UT-S3P-003 キーの組み立て（日本語・スペース・記号）

- **ID**: UT-S3P-003
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
名前を正規化・エスケープせず、そのまま連結する。
### 前提条件
なし。
### 入力
`toObjectKey('報告 書(1)#.pdf')`、`toObjectKey('a/b.txt')`
### 期待結果
それぞれ `'files/報告 書(1)#.pdf'`、`'files/a/b.txt'`。

## UT-S3P-004 キーの組み立て（空文字）

- **ID**: UT-S3P-004
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
空名でも例外にならず、プレフィックスだけになる。
### 前提条件
なし。
### 入力
`toObjectKey('')`
### 期待結果
`'files/'`。

## UT-S3P-005 表示名への変換（通常）

- **ID**: UT-S3P-005
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
先頭の `files/` が除去される。
### 前提条件
なし。
### 入力
`toDisplayName('files/a.txt')`、`toDisplayName('files/dir/b.txt')`
### 期待結果
それぞれ `'a.txt'`、`'dir/b.txt'`（最初の 1 回だけ除去）。

## UT-S3P-006 表示名への変換（プレフィックスなし・プレフィックスのみ）

- **ID**: UT-S3P-006
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
`files/` で始まらないキーはそのまま返し、`files/` 自体は空文字になる。
### 前提条件
なし。
### 入力
`toDisplayName('other/a.txt')`、`toDisplayName('files/')`、`toDisplayName('')`
### 期待結果
それぞれ `'other/a.txt'`、`''`、`''`。

## UT-S3P-007 toObjectKey と toDisplayName の往復

- **ID**: UT-S3P-007
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
組み立てた後に分解すると元の名前に戻る。
### 前提条件
なし。
### 入力
`toDisplayName(toObjectKey(name))`（name: `'a.txt'`、`'日本語.txt'`、`'files/x'`）
### 期待結果
いずれも入力の `name` と一致。

## UT-S3P-008 フォルダキーの判定（真）

- **ID**: UT-S3P-008
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
末尾が `/` のキーはフォルダ扱い（`files/` 自体を含む）。
### 前提条件
なし。
### 入力
`isFolderKey('files/')`、`isFolderKey('files/dir/')`
### 期待結果
どちらも `true`。

## UT-S3P-009 フォルダキーの判定（偽）

- **ID**: UT-S3P-009
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
末尾が `/` でないキーと空文字はフォルダではない。
### 前提条件
なし。
### 入力
`isFolderKey('files/a.txt')`、`isFolderKey('files')`、`isFolderKey('')`
### 期待結果
すべて `false`。
