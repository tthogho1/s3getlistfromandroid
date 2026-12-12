# 単体テスト仕様書: s3Path（src/utils/s3Path.ts）

## テスト方針

- 対象: `ROOT_PREFIX`、`toObjectKey(prefix, name)`、`toDisplayName(key, prefix)`、`isFolderKey(key)`、`folderNameOf(prefix)`、`parentPrefix(prefix)`、`toPathSegments(prefix, rootLabel)`（詳細設計 4-1、3-3、2-1 PathSegment、要件 フォルダ閲覧）。
- フォルダのパス（prefix）の規約は「ルートは `''`、それ以外は末尾が `/`（例: `'a/b/'`）」。この規約どおりの入力を正常値とし、規約外（末尾 `/` なし）の入力は異常値ケースで挙動を固定する。
- 純粋関数のためモック不要。実行手段は `jest`。
- `name` は正規化・エスケープしない仕様（そのまま連結）であることを確認する。
- 旧 API（`FILES_PREFIX` = `'files/'`、`toObjectKey(name)`、`toDisplayName(key)`）は廃止。バージョン 1.1 以降は本仕様書のケースが正本（旧 UT-S3P-001〜009 は新 API 向けに置き換え済み）。

## テストデータ方針

- ファイル名・フォルダ名はダミー（`a.txt`、`docs/`、日本語名、スペース・記号入り）を使う。個人情報は使わない。
- バケット名（`rootLabel`）は `'bkt'` などのダミー。

## テストケース一覧

## UT-S3P-001 ROOT_PREFIX の値

- **ID**: UT-S3P-001
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
ルートを表す定数が設計どおり（旧 `FILES_PREFIX` の置き換え）。
### 前提条件
なし。
### 入力
`ROOT_PREFIX`
### 期待結果
空文字 `''`。

## UT-S3P-002 キーの組み立て（ルート・フォルダ内）

- **ID**: UT-S3P-002
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
フォルダのパスの後ろに名前が連結される。ルートでは名前そのもの。
### 前提条件
なし。
### 入力
`toObjectKey('', 'a.txt')`、`toObjectKey('docs/sub/', 'a.txt')`
### 期待結果
それぞれ `'a.txt'`、`'docs/sub/a.txt'`。

## UT-S3P-003 キーの組み立て（日本語・スペース・記号）

- **ID**: UT-S3P-003
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
名前・フォルダ名を正規化・エスケープせず、そのまま連結する。
### 前提条件
なし。
### 入力
`toObjectKey('資料/', '報告 書(1)#.pdf')`、`toObjectKey('', 'a/b.txt')`
### 期待結果
それぞれ `'資料/報告 書(1)#.pdf'`、`'a/b.txt'`。

## UT-S3P-004 キーの組み立て（空文字）

- **ID**: UT-S3P-004
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
空名・空プレフィックスでも例外にならない。
### 前提条件
なし。
### 入力
`toObjectKey('', '')`、`toObjectKey('a/', '')`
### 期待結果
それぞれ `''`、`'a/'`。

## UT-S3P-005 表示名への変換（通常）

- **ID**: UT-S3P-005
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
現在のフォルダのパスが先頭から除去される。ルートではキーがそのまま表示名。
### 前提条件
なし。
### 入力
`toDisplayName('a.txt', '')`、`toDisplayName('docs/b.txt', 'docs/')`
### 期待結果
それぞれ `'a.txt'`、`'b.txt'`。

## UT-S3P-006 表示名への変換（プレフィックスで始まらない・プレフィックスのみ）

- **ID**: UT-S3P-006
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
prefix で始まらないキーはそのまま返し、prefix 自体は空文字になる。
### 前提条件
なし。
### 入力
`toDisplayName('other/a.txt', 'docs/')`、`toDisplayName('docs/', 'docs/')`、`toDisplayName('', '')`
### 期待結果
それぞれ `'other/a.txt'`、`''`、`''`。

## UT-S3P-007 toObjectKey と toDisplayName の往復

- **ID**: UT-S3P-007
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
組み立てた後に分解すると元の名前に戻る（each）。
### 前提条件
なし。
### 入力
`toDisplayName(toObjectKey(prefix, name), prefix)`（`(prefix, name)`: `('', 'a.txt')`、`('docs/', '日本語.txt')`、`('a/b/', 'x')`）
### 期待結果
いずれも入力の `name` と一致。

## UT-S3P-008 フォルダキーの判定（真）

- **ID**: UT-S3P-008
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
末尾が `/` のキーはフォルダ扱い。
### 前提条件
なし。
### 入力
`isFolderKey('docs/')`、`isFolderKey('docs/sub/')`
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
`isFolderKey('docs/a.txt')`、`isFolderKey('docs')`、`isFolderKey('')`
### 期待結果
すべて `false`。

## UT-S3P-010 フォルダ名の取り出し

- **ID**: UT-S3P-010
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
末尾の階層の名前を返す。ルートは空文字。
### 前提条件
なし。
### 入力
`folderNameOf('a/')`、`folderNameOf('a/b/')`、`folderNameOf('')`
### 期待結果
それぞれ `'a'`、`'b'`、`''`。

## UT-S3P-011 親フォルダのパス

- **ID**: UT-S3P-011
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
2 階層以上は一つ上、1 階層はルート、ルートはルートのまま。
### 前提条件
なし。
### 入力
`parentPrefix('a/b/')`、`parentPrefix('a/')`、`parentPrefix('')`
### 期待結果
それぞれ `'a/'`、`''`、`''`。

## UT-S3P-012 パスバーの要素

- **ID**: UT-S3P-012
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
先頭にルート（ラベル = rootLabel、prefix `''`）、続いて各階層（累積した prefix）。
### 前提条件
なし。
### 入力
`toPathSegments('', 'bkt')`、`toPathSegments('a/b/', 'bkt')`
### 期待結果
前者 `[{ label: 'bkt', prefix: '' }]`。後者 `[{ label: 'bkt', prefix: '' }, { label: 'a', prefix: 'a/' }, { label: 'b', prefix: 'a/b/' }]`。

## UT-S3P-013 フォルダ名・親パスの深い階層と日本語

- **ID**: UT-S3P-013
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
3 階層以上、日本語・スペース・記号を含む階層名でも正しく分解される。
### 前提条件
なし。
### 入力
`folderNameOf('資料/報告 書(1)/2026/')`、`parentPrefix('資料/報告 書(1)/2026/')`、`parentPrefix('資料/報告 書(1)/')`
### 期待結果
それぞれ `'2026'`、`'資料/報告 書(1)/'`、`'資料/'`。

## UT-S3P-014 パスバーの要素（深い階層・日本語・ルートラベルが空）

- **ID**: UT-S3P-014
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
階層数が多くても各要素の prefix が累積される。`rootLabel` が空文字でも先頭要素は 1 つ作られる。
### 前提条件
なし。
### 入力
`toPathSegments('資料/2026/12/', 'bkt')`、`toPathSegments('a/', '')`
### 期待結果
前者 4 要素: `bkt→''`、`資料→'資料/'`、`2026→'資料/2026/'`、`12→'資料/2026/12/'`。後者 `[{ label: '', prefix: '' }, { label: 'a', prefix: 'a/' }]`。

## UT-S3P-015 パスバーの最後の要素と parentPrefix の整合

- **ID**: UT-S3P-015
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
`toPathSegments` の末尾から 2 番目の要素の prefix が `parentPrefix(prefix)` と一致する（パスバーのタップ先と「上へ」の移動先が食い違わない）。
### 前提条件
なし。
### 入力
`prefix` が `'a/'`、`'a/b/'`、`'a/b/c/'`（each）で `toPathSegments(prefix, 'bkt')` を取り、末尾から 2 番目の要素を `parentPrefix(prefix)` と比較
### 期待結果
いずれも一致。末尾の要素の prefix は入力 `prefix` と一致。

## UT-S3P-016 規約外の入力（末尾が `/` でないパス）

- **ID**: UT-S3P-016
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
prefix の規約（末尾 `/`）に反する入力でも例外にならず、ルート相当として扱われる（階層として認識されない）。呼び出し側（stores / components）は規約どおりの prefix しか渡さないため、挙動の固定のみを目的とする。
### 前提条件
なし。
### 入力
`folderNameOf('a')`、`parentPrefix('a')`、`toPathSegments('a', 'bkt')`
### 期待結果
それぞれ `''`、`''`、`[{ label: 'bkt', prefix: '' }]`。いずれも例外を投げない。
