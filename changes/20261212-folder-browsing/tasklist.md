# タスクリスト: バケット全体のフォルダ閲覧

作成日: 2026-12-12  
ステータス: 完了

## 機能概要

一覧の対象を固定の `files/` 配下から、選択中のバケット全体に広げる。バケットは従来どおり 1 つ（認証状態に応じてゲスト用／ログインユーザー用を `resolveBucket` で決める）。

- 一覧はバケットのルートから始まり、現在のフォルダ直下のフォルダとファイルだけを表示する（S3 の区切り文字 `/` による階層表示。Amplify `list` の `subpathStrategy: { strategy: 'exclude' }`）。
- フォルダをタップすると中に入る。上の階層へは次の 3 つで戻れる。
  - パスバー（`バケット名 / a / b`）の各要素をタップして、その階層へ移動する。
  - ヘッダーの「上へ」ボタンで 1 つ上へ戻る（ルートでは表示しない）。
  - Android の戻るボタンで 1 つ上へ戻る（ルートではアプリ既定の動作）。
- 並び順: フォルダを先に名前の昇順、その後にファイルを更新日時の降順（同時刻は名前の昇順）。
- バケットの切り替え（設定の保存）と認証状態の変化では、ルートに戻す。
- 仕様の変更（実装は次回以降の /feature）
  - ダウンロード（F-05）: どのフォルダのファイルでもダウンロードできる。
  - アップロード（F-06）: 送信先は現在のフォルダ（`{現在のフォルダ}{ファイル名}`）。
  - IAM（基本設計 付録 A-2）: 未認証ロール・認証済みロールとも、バケット全体の `s3:ListBucket`（prefix 条件なし）と `s3:GetObject`。認証済みロールの `s3:PutObject` 等もバケット全体。
- AWS 側（実施済み）: ID プール `s3access`、未認証ロール `s3access-guest-role`（全バケットの ListBucket / GetObject）。

## 受け入れ条件

- **ルート表示**: 一覧画面を開くと、ゲスト用バケットのルート直下のフォルダとファイルが表示される。
  - フォルダ行: フォルダアイコン、フォルダ名、右向き矢印。
  - ファイル行: 従来どおり、ファイル名、`YYYY/MM/DD HH:mm` 形式の更新日時、サイズ。
  - 並び順は「フォルダ（名前の昇順）→ ファイル（更新日時の降順）」。
  - 現在のフォルダ自身を表すキー（末尾が `/`）は表示しない。
- **フォルダ移動**
  - フォルダ行をタップすると、そのフォルダ直下が表示され、パスバーにフォルダ名が追加される。
  - パスバーの要素をタップすると、その階層へ移動する。先頭要素（バケット名）はルート。
  - ヘッダーの「上へ」でひとつ上へ戻る。ルートでは「上へ」を表示しない。
  - Android の戻るボタンで、ルート以外ではひとつ上へ戻る。ルートではアプリ既定の動作（終了）。
- **状態**
  - 0 件のフォルダでは「ファイルがありません」を表示する（パスバーと「上へ」は表示したまま）。
  - プル・トゥ・リフレッシュと「再試行」は、現在のフォルダを再取得する。
  - エラー表示中もパスバーと「上へ」で移動できる。
  - フォルダ移動中に前のフォルダの結果が遅れて届いても、表示しない（requestSeq）。
  - バケット設定の保存後と認証状態の変化後は、ルートを表示する。
- **品質チェック**: `npx eslint .`、`npx tsc --noEmit`、`npx jest --ci` がすべて通る。
- **実機確認（ユーザー実施）**: Development Build で、ルートのパス（`path: ''`）とフォルダ内の一覧が取れること、Android の戻るボタンの動作。

## タスク

### グループ1: 設計書の更新（先に方針を確定する）
- [x] T1: 要件定義書 — F-04 の説明・詳細手順（フォルダ階層、並び順、移動方法）、F-05（任意のフォルダから）、F-06（送信先は現在のフォルダ）、5 章の IAM の記述、O-07 の扱い
- [x] T2: 基本設計書 — 2-3 SCR-01（パスバー、上へ、フォルダ行、戻るボタン）、2-3 の処理表、3-1 の S3 操作一覧（`subpathStrategy`、`path`）、6-2 S3（プレフィックス・キー・表示名・階層）、7-x の一覧シーケンス、付録 A-2
- [x] T3: 詳細設計書 — SEQ-02 一覧取得（フォルダ移動を含む）、SEQ-03/04 のキー、2-1 型（`FolderItem`・`ListEntry`）、2-1 fileListStore（`prefix`、`openFolder`、`goUp`、`goTo`、`resetToRoot`）、2-2 モジュール一覧（FolderRow、PathBar）、3-3 禁止事項、4-1 S3、5-1 固定値、5-4 testID、7 章テストデータ

### グループ2: 型・ユーティリティ・サービス（T3 完了後、T4〜T6 は並行実行可能）
- [x] T4: `src/types/index.ts` — `FolderItem`（`kind: 'folder'`、`key`、`name`）、`FileItem` に `kind: 'file'`、`ListEntry = FolderItem | FileItem`
- [x] T5: `src/utils/s3Path.ts` と `src/config/constants.ts` — `FILES_PREFIX` を廃止し `ROOT_PREFIX = ''`。`toObjectKey(prefix, name)`、`toDisplayName(key, prefix)`、`isFolderKey`、`folderNameOf(prefix)`、`parentPrefix(prefix)`、`toPathSegments(prefix)`
- [x] T6: `src/constants/testIds.ts` — `listFolderRow(name)`、`listPathBar`、`listPathSegment(index)`、`listUpButton`

### グループ3: S3 サービスとストア（T4〜T6 完了後）
- [x] T7: `src/services/s3Service.ts` — `listFiles` を `listFolder(bucket, prefix): Promise<ListEntry[]>` に置き換える。`excludedSubpaths` からフォルダ、`items` からファイル（`prefix` 自身と末尾 `/` を除く）。並び替え `sortEntries`
- [x] T8: `src/stores/fileListStore.ts` — `prefix` 状態、`openFolder`・`goUp`・`goTo`（移動して取得）、`resetToRoot`。`fetch` は現在の `prefix` を使う
- [x] T9: 設定保存（`src/app/settings.tsx`）と認証状態の変化（`src/app/index.tsx` の effect）で `resetToRoot` してから取得する

### グループ4: 画面（T8 完了後、T10〜T12 は並行実行可能）
- [x] T10: `src/components/FolderRow.tsx` — フォルダ行（`FILE_ROW_HEIGHT` と同じ高さ、`React.memo`）
- [x] T11: `src/components/PathBar.tsx` — 横スクロールのパスバー。先頭はバケット名、現在の階層は強調してタップ不可
- [x] T12: `src/components/HeaderBar.tsx` — `onUp` が渡されたら「上へ」ボタン（`Appbar.BackAction`）を表示
- [x] T13: `src/app/index.tsx` — `ListEntry` を `kind` で FolderRow / FileRow に描き分け、PathBar と「上へ」を接続、`BackHandler` で 1 つ上へ（T10〜T12 完了後）

### グループ5: 単体・結合テストの既存コード更新（T13 完了後）
- [x] T14: 既存テストの追従 — `s3Path`、`s3Service`、`fileListStore`、`FileRow`、`HeaderBar` の単体テストと、`src/integration/list*.test.tsx`・`settings.test.tsx` の結合テストを新仕様に合わせて修正し、`npx eslint .`・`npx tsc --noEmit`・`npx jest --ci` を通す

## 参照ドキュメント
- 要件定義: `docs/specs/requirements-definition.md`
- 基本設計: `docs/specs/basic-design.md`
- 詳細設計: `docs/specs/detailed-design.md`
- 前回の機能追加: `changes/20261211-foundation-and-file-list/tasklist.md`
