# 単体テスト仕様書: s3Service（src/services/s3Service.ts）

## テスト方針

- 対象: `resolveBucket(status, settings, region)`、`sortByLastModifiedDesc(items)`、`listFiles(bucket)`（詳細設計 SEQ-02、4-1、0 章 #1、要件 F-04）。アップロード・ダウンロード用の関数は今回未実装のため対象外。
- 外部依存 `aws-amplify/storage` の `list` を `jest.mock` で差し替え、呼び出し引数と戻り値の加工を検証する。実 S3 への接続は結合テスト以降に委ねる。
- 設計 3-3 の禁止事項（`options.bucket` を省略しない、キーを `s3Path` 経由で扱う）が守られていることを、`list` の引数で確認する。
- 実行手段は `jest`。

## テストデータ方針

- バケット名は `guest-bucket`、`user-bucket`、リージョンは `ap-northeast-1`（ダミー）。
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

## UT-S3S-006 並べ替え（更新日時の降順）

- **ID**: UT-S3S-006
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
新しいファイルが先頭になる。
### 前提条件
`lastModified` が 12/01、12/03、12/02 の 3 件（名前 a、b、c）。
### 入力
`sortByLastModifiedDesc(items)`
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
同一 `lastModified` で名前が `c.txt`、`a.txt`、`b.txt` の 3 件。
### 入力
`sortByLastModifiedDesc(items)`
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
`const r = sortByLastModifiedDesc(items)`
### 期待結果
`r !== items`、`items` の順序は変更前と同じ。空配列を渡すと `[]`、1 件ならその 1 件。

## UT-S3S-009 listFiles は list を正しい引数で呼ぶ

- **ID**: UT-S3S-009
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
プレフィックス、全件取得、呼び出しごとのバケット指定（0 章 #1）。
### 前提条件
`list` が `{ items: [] }` を返す。
### 入力
`listFiles({ bucketName: 'guest-bucket', region: 'ap-northeast-1' })`
### 期待結果
`list` が 1 回、`{ path: 'files/', options: { listAll: true, bucket: { bucketName: 'guest-bucket', region: 'ap-northeast-1' } } }` で呼ばれる。戻り値は `[]`。

## UT-S3S-010 フォルダキーを除外する

- **ID**: UT-S3S-010
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`files/` 自体と、末尾が `/` のキーは一覧に含めない。
### 前提条件
`list` が `files/`、`files/dir/`、`files/a.txt` の 3 件を返す。
### 入力
`listFiles(bucket)`
### 期待結果
戻り値が 1 件のみで `key === 'files/a.txt'`。

## UT-S3S-011 FileItem への変換

- **ID**: UT-S3S-011
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
`path` → `key`、プレフィックス除去 → `name`、`size`、`lastModified`。
### 前提条件
`list` が `{ path: 'files/報告 書.pdf', size: 2048, lastModified: new Date('2026-12-01T00:00:00Z') }` を返す。
### 入力
`listFiles(bucket)`
### 期待結果
`[{ key: 'files/報告 書.pdf', name: '報告 書.pdf', size: 2048, lastModified: <同じ Date> }]`。

## UT-S3S-012 size / lastModified が欠けている場合の既定値

- **ID**: UT-S3S-012
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
size は 0、lastModified は `new Date(0)`（設計 4-1）。
### 前提条件
`list` が `{ path: 'files/a.txt' }` のみの要素を返す。
### 入力
`listFiles(bucket)`
### 期待結果
`size === 0`、`lastModified.getTime() === 0`。`size: 0` が明示されている場合は 0 のまま。

## UT-S3S-013 結果が更新日時の降順に並ぶ

- **ID**: UT-S3S-013
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
`listFiles` の最終結果が並べ替え済み。lastModified 欠落の要素（epoch 扱い）は末尾。
### 前提条件
`list` が更新日時 12/01、欠落、12/03 の順で 3 件を返す。
### 入力
`listFiles(bucket)`
### 期待結果
12/03、12/01、欠落（epoch）の順。

## UT-S3S-014 0 件・フォルダのみ

- **ID**: UT-S3S-014
- **観点**: 繰り返し処理
- **実行手段**: jest
- **理由**: -

### 概要
0 件、およびフォルダキーだけの結果。
### 前提条件
`list` が (a) `{ items: [] }`、(b) `{ items: [{ path: 'files/' }] }` を返す。
### 入力
`listFiles(bucket)`
### 期待結果
どちらも `[]`。

## UT-S3S-015 多数件・サブディレクトリ内のファイル

- **ID**: UT-S3S-015
- **観点**: 繰り返し処理
- **実行手段**: jest
- **理由**: -

### 概要
大量件数でも欠落しない。サブディレクトリ配下のファイル名はプレフィックスのみ除去する。
### 前提条件
`list` が `files/f0.txt` 〜 `files/f999.txt`（1,000 件）と `files/dir/x.txt` を返す。
### 入力
`listFiles(bucket)`
### 期待結果
戻り値が 1,001 件。`files/dir/x.txt` の `name` が `'dir/x.txt'`。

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
`listFiles(bucket)`
### 期待結果
同一の Error インスタンスで reject（AppError に変換されない）。
