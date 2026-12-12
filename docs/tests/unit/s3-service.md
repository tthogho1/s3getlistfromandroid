# 単体テスト仕様書: s3Service（src/services/s3Service.ts）

## テスト方針

- 対象: `resolveBucket(status, settings, region)`、`sortEntries(entries)`、`listFolder(bucket, prefix)`（詳細設計 SEQ-02、2-1 FolderItem / FileItem / ListEntry、4-1、0 章 #1、要件 F-04・フォルダ閲覧）。アップロード・ダウンロード用の関数は今回未実装のため対象外。
- 外部依存 `aws-amplify/storage` の `list` を `jest.mock` で差し替え、呼び出し引数と戻り値の加工を検証する。実 S3 への接続は結合テスト以降に委ねる。
- 設計 3-3 の禁止事項（`options.bucket` を省略しない、キーを `s3Path` 経由で扱う）が守られていることを、`list` の引数と変換結果で確認する。`s3Path` は実物を使う。
- フォルダの取得は `list` の `subpathStrategy: { strategy: 'exclude' }` により、直下のファイルは `items`、直下のフォルダは `excludedSubpaths` で返る前提。
- 旧 API（`listFiles(bucket)`、`sortByLastModifiedDesc`）は廃止。UT-S3S-006〜017 は新 API（`sortEntries` / `listFolder`）向けに置き換え済み。
- 実行手段は `jest`。

## テストデータ方針

- バケット名は `guest-bucket`、`user-bucket`、リージョンは `ap-northeast-1`（ダミー）。
- フォルダ名・ファイル名はダミー（`docs/`、`docs/sub/`、`a.txt`、日本語名）。
- `lastModified` は固定の `new Date('2026-12-01T00:00:00Z')` 等を使い、現在時刻に依存しない。

## テストケース一覧

## UT-S3S-001 signedIn はログインユーザー用バケット

- **ID**: UT-S3S-001
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
認証状態からの使用バケット決定（基本設計 1-4）。
### 前提条件
なし。
### 入力
`resolveBucket('signedIn', { guestBucket: 'guest-bucket', userBucket: 'user-bucket' }, 'ap-northeast-1')`
### 期待結果
`{ bucketName: 'user-bucket', region: 'ap-northeast-1' }`。

## UT-S3S-002 guest はゲスト用バケット

- **ID**: UT-S3S-002
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
未ログイン時。
### 前提条件
なし。
### 入力
`resolveBucket('guest', { guestBucket: 'guest-bucket', userBucket: 'user-bucket' }, 'ap-northeast-1')`
### 期待結果
`{ bucketName: 'guest-bucket', region: 'ap-northeast-1' }`。

## UT-S3S-003 initializing もゲスト用バケット

- **ID**: UT-S3S-003
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`signedIn` 以外はすべてゲスト扱い。
### 前提条件
なし。
### 入力
`resolveBucket('initializing', { guestBucket: 'guest-bucket', userBucket: 'user-bucket' }, 'r')`
### 期待結果
`{ bucketName: 'guest-bucket', region: 'r' }`。

## UT-S3S-004 該当バケットが空文字なら null

- **ID**: UT-S3S-004
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
設定が空のとき一覧取得を行わない判断材料（bucketNotSet）。
### 前提条件
なし。
### 入力
`resolveBucket('guest', { guestBucket: '', userBucket: 'user-bucket' }, 'r')`、`resolveBucket('signedIn', { guestBucket: 'guest-bucket', userBucket: '' }, 'r')`
### 期待結果
どちらも `null`（他方のバケットへフォールバックしない）。

## UT-S3S-005 空白のみは null、前後の空白は除去

- **ID**: UT-S3S-005
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
trim 後の値で判断する。
### 前提条件
なし。
### 入力
`resolveBucket('guest', { guestBucket: '   ', userBucket: '' }, 'r')`、`resolveBucket('guest', { guestBucket: ' guest-bucket ', userBucket: '' }, 'r')`
### 期待結果
`null`、`{ bucketName: 'guest-bucket', region: 'r' }`。

## UT-S3S-006 並べ替え（ファイルは更新日時の降順）

- **ID**: UT-S3S-006
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
ファイル同士は新しいものが先頭になる（旧 `sortByLastModifiedDesc` の置き換え）。
### 前提条件
FileItem が `lastModified` 12/01、12/03、12/02 の 3 件（名前 a、b、c）。
### 入力
`sortEntries(items)`
### 期待結果
名前の順序が `b`、`c`、`a`。

## UT-S3S-007 同時刻はファイル名の昇順

- **ID**: UT-S3S-007
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
同じ更新日時では順序が安定する。
### 前提条件
同一 `lastModified` で名前が `c.txt`、`a.txt`、`b.txt` の FileItem 3 件。
### 入力
`sortEntries(items)`
### 期待結果
`a.txt`、`b.txt`、`c.txt` の順。

## UT-S3S-008 並べ替えは元の配列を変更しない

- **ID**: UT-S3S-008
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
新しい配列を返す。
### 前提条件
未ソートの配列 `items`。
### 入力
`const r = sortEntries(items)`
### 期待結果
`r !== items`、`items` の順序は変更前と同じ。空配列を渡すと `[]`、1 件ならその 1 件。

## UT-S3S-009 listFolder は list を正しい引数で呼ぶ

- **ID**: UT-S3S-009
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
`path` に現在のフォルダのパス、全件取得、直下のみ取得（`subpathStrategy: exclude`）、呼び出しごとのバケット指定（0 章 #1）。
### 前提条件
`list` が `{ items: [] }` を返す。
### 入力
`listFolder({ bucketName: 'guest-bucket', region: 'ap-northeast-1' }, '')`、続けて `listFolder(bucket, 'docs/')`
### 期待結果
1 回目: `list` が 1 回、`{ path: '', options: { listAll: true, bucket: { bucketName: 'guest-bucket', region: 'ap-northeast-1' }, subpathStrategy: { strategy: 'exclude' } } }` で呼ばれ、戻り値は `[]`。2 回目: `path === 'docs/'`。

## UT-S3S-010 フォルダ相当のキー（現在のフォルダ自身を含む）をファイルから除外する

- **ID**: UT-S3S-010
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
現在のフォルダ自身のマーカーキー（キー = prefix）と、末尾が `/` の他のキーは `items` に含まれていてもファイルとして返さない。
### 前提条件
`list` が `{ items: [{ path: 'docs/' }, { path: 'docs/x/' }, { path: 'docs/a.txt' }] }` を返す。
### 入力
`listFolder(bucket, 'docs/')`
### 期待結果
戻り値が 1 件のみで `key === 'docs/a.txt'`。

## UT-S3S-011 FileItem への変換（表示名は現在のフォルダを除く）

- **ID**: UT-S3S-011
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
`kind: 'file'`、`path` → `key`、現在のフォルダのパスを除去 → `name`、`size`、`lastModified`。
### 前提条件
`list` が `{ items: [{ path: '資料/報告 書.pdf', size: 2048, lastModified: new Date('2026-12-01T00:00:00Z') }] }` を返す。
### 入力
`listFolder(bucket, '資料/')`
### 期待結果
`[{ kind: 'file', key: '資料/報告 書.pdf', name: '報告 書.pdf', size: 2048, lastModified: <同じ Date> }]`。

## UT-S3S-012 size / lastModified が欠けている場合の既定値

- **ID**: UT-S3S-012
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
size は 0、lastModified は `new Date(0)`（設計 4-1）。
### 前提条件
`list` が `{ items: [{ path: 'a.txt' }] }` を返す。
### 入力
`listFolder(bucket, '')`
### 期待結果
`size === 0`、`lastModified.getTime() === 0`。`size: 0` が明示されている場合は 0 のまま。

## UT-S3S-013 結果がフォルダ→ファイル（更新日時の降順）に並ぶ

- **ID**: UT-S3S-013
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
`listFolder` の最終結果が並べ替え済み。フォルダが先頭、その中は名前の昇順。ファイルは更新日時の降順で、lastModified 欠落（epoch 扱い）は末尾。
### 前提条件
`list` が `items`: `a.txt`（12/01）、`b.txt`（欠落）、`c.txt`（12/03）、`excludedSubpaths`: `['z/', 'm/']` を返す。
### 入力
`listFolder(bucket, '')`
### 期待結果
名前の順序が `m`、`z`、`c.txt`、`a.txt`、`b.txt`。

## UT-S3S-014 0 件・フォルダ自身のみ・excludedSubpaths なし

- **ID**: UT-S3S-014
- **観点**: 繰り返し処理
- **実行手段**: jest
- **理由**: -

### 概要
0 件、フォルダ自身のマーカーのみの結果、`excludedSubpaths` が未定義の結果で例外にならず空配列。
### 前提条件
`list` が (a) `{ items: [] }`（`excludedSubpaths` 未定義）、(b) `{ items: [{ path: 'docs/' }] }` を返す。
### 入力
(a) `listFolder(bucket, '')`、(b) `listFolder(bucket, 'docs/')`
### 期待結果
どちらも `[]`。

## UT-S3S-015 excludedSubpaths を FolderItem に変換する

- **ID**: UT-S3S-015
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
直下のフォルダが `kind: 'folder'`、`key` = フルパス、`name` = `folderNameOf` の結果になる。日本語名を含む。
### 前提条件
`list` が `{ items: [], excludedSubpaths: ['docs/sub/', 'docs/日本語/'] }` を返す。
### 入力
`listFolder(bucket, 'docs/')`
### 期待結果
`[{ kind: 'folder', key: 'docs/sub/', name: 'sub' }, { kind: 'folder', key: 'docs/日本語/', name: '日本語' }]`。

## UT-S3S-016 list の例外はそのまま伝播する

- **ID**: UT-S3S-016
- **観点**: 例外の発生
- **実行手段**: jest
- **理由**: -

### 概要
services は例外を変換しない（変換は stores で行う、設計 3-2-1）。
### 前提条件
`list` が `name: 'AccessDenied'` の Error で reject。
### 入力
`listFolder(bucket, '')`
### 期待結果
同一の Error インスタンスで reject（AppError に変換されない）。

## UT-S3S-017 フォルダが先（名前の昇順）、その後にファイル

- **ID**: UT-S3S-017
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`sortEntries` で種別が異なる要素はフォルダが常に先。ファイルの更新日時が新しくても、フォルダより後ろになる。
### 前提条件
`new.txt`（12/03）、フォルダ `zeta`、`old.txt`（12/01）、フォルダ `alpha` の 4 件（この順）。
### 入力
`sortEntries(entries)`
### 期待結果
名前の順序が `alpha`、`zeta`、`new.txt`、`old.txt`。

## UT-S3S-018 フォルダ名が取り出せない場合はパスをそのまま名前にする

- **ID**: UT-S3S-018
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
`folderNameOf` の結果が空文字になるパス（`/` のみ、`/` を含まない文字列）は、名前が空にならないようキー（パス）自体を名前にする（設計 4-1）。
### 前提条件
`list` が `{ items: [], excludedSubpaths: ['/', 'x'] }` を返す。
### 入力
`listFolder(bucket, '')`
### 期待結果
`'/'` の要素: `key === '/'`、`name === '/'`。`'x'` の要素: `key === 'x'`、`name === 'x'`。どちらも `kind === 'folder'`、`name` は空文字でない。

## UT-S3S-019 多数件とフォルダ混在

- **ID**: UT-S3S-019
- **観点**: 繰り返し処理
- **実行手段**: jest
- **理由**: -

### 概要
大量件数でも欠落せず、フォルダが先頭に並ぶ。
### 前提条件
`list` が `f0.txt` 〜 `f999.txt`（1,000 件、`lastModified` は固定）の `items` と、`excludedSubpaths` 3 件（`c/`、`a/`、`b/`）を返す。
### 入力
`listFolder(bucket, '')`
### 期待結果
戻り値が 1,003 件。先頭 3 件が `a`、`b`、`c`（folder）。残り 1,000 件がすべて `kind === 'file'`。

## UT-S3S-020 同名のフォルダとファイルが混在してもそれぞれ保持する

- **ID**: UT-S3S-020
- **観点**: 組み合わせ
- **実行手段**: jest
- **理由**: -

### 概要
S3 では `a`（ファイル）と `a/`（フォルダ）が同じ階層に共存できる。どちらも結果に残り、フォルダが先になる。
### 前提条件
`list` が `{ items: [{ path: 'a' }], excludedSubpaths: ['a/'] }` を返す。
### 入力
`listFolder(bucket, '')`
### 期待結果
2 件。1 件目: `{ kind: 'folder', key: 'a/', name: 'a' }`。2 件目: `kind: 'file'`、`key: 'a'`、`name: 'a'`。
