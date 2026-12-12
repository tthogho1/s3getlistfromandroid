# 単体テスト仕様書: components（FileRow / FolderRow / PathBar / ListStateView / HeaderBar / MenuSheet / AppSnackbar）

## テスト方針

- 対象: `src/components/` の FileRow、FolderRow、PathBar、ListStateView、HeaderBar、MenuSheet、AppSnackbar の主要な表示分岐とコールバック（詳細設計 2-2 モジュール一覧、5-2 ListStatus、5-3 メッセージ、5-4 testID、要件 フォルダ閲覧）。UploadPanel、ConfirmDialog は今回未実装のため対象外。
- テストツールは `@testing-library/react-native`（v14）。`render` は `react-native-paper` の `PaperProvider` で包むヘルパー（`src/test/` のラッパー）を使う。要素の特定は設計 5-4 の testID（`TEST_IDS`）または表示文言で行う。
- 外部依存のモック
  - `expo-application`: `nativeApplicationVersion` / `nativeBuildVersion`（MenuSheet）。
  - AppSnackbar は `useSnackbarStore` の実物を使い、`setState` で状態を設定する。
  - FileRow の表示は `format` の実物を使う（整形結果そのものを確認する）。メモ化の検証のみ `formatDateTime` をスパイする。
  - PathBar は `toPathSegments`（`s3Path` の実物）を使い、分割結果は s3-path の仕様書で確認済みのため、ここでは「どの要素が表示され何を渡すか」を確認する。
- 画面の文言を直書きせず、メッセージ ID の文言（`msg('MSG-xxx')`）との一致で確認してよい。ただし MSG の内容自体は errors / messages の仕様で確認済みのため、ここでは「どの MSG が表示されるか」を確認する。
- 非機能（レイアウト・色・アニメーション・スクロール位置の見た目）は単体テストの対象外とし、総合テスト（Maestro）で確認する。
- 実行手段は `jest`。

## テストデータ方針

- FileItem は `{ kind: 'file', key: 'a.txt', name: 'a.txt', size: 2048, lastModified: new Date(2026, 11, 1, 9, 5) }`（ローカル時刻で生成）等のダミー（旧 `files/` プレフィックス付きのキーは使わない）。
- FolderItem は `{ kind: 'folder', key: 'docs/', name: 'docs' }` 等のダミー。
- PathBar の `rootLabel` は `'bkt'`、`prefix` は `''`、`'a/'`、`'a/b/'` 等のダミー。
- AppError は `new AppError('NETWORK')` 等をテスト内で生成。

## テストケース一覧

## UT-ROW-001 名前・更新日時・サイズの表示

- **ID**: UT-ROW-001
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
1 行に名前、整形済み日時、整形済みサイズが出る。
### 前提条件
なし。
### 入力
`<FileRow item={a.txt, 2048 B, 2026/12/01 09:05} />`
### 期待結果
`list-row-a.txt` が存在し、`a.txt`、`2026/12/01 09:05`、`2.0 KB` の 3 つのテキストが表示される。

## UT-ROW-002 日本語・長い名前・記号を含む名前

- **ID**: UT-ROW-002
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
名前はそのまま表示され、testID は `list-row-{name}` 形式。名前のテキストは 1 行（`numberOfLines=1`）で中間を省略する設定。
### 前提条件
なし。
### 入力
`name = '報告 書(1)#' + 'x'.repeat(200) + '.pdf'` の FileItem
### 期待結果
`list-row-<name>` が存在し、名前テキストの props が `numberOfLines === 1`、`ellipsizeMode === 'middle'`。

## UT-ROW-003 サイズ 0 バイトと日時の欠落値（epoch）

- **ID**: UT-ROW-003
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
`size: 0`、`lastModified: new Date(0)`（s3Service の既定値）でも例外なく表示される。
### 前提条件
なし。
### 入力
`size: 0`、`lastModified: new Date(0)` の FileItem
### 期待結果
`0 B` が表示される。日時は `formatDateTime(new Date(0))` の戻り値と一致する文字列が表示される。

## UT-ROW-004 onPress 指定時のタップ

- **ID**: UT-ROW-004
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
タップで item が渡される。
### 前提条件
`onPress = jest.fn()`。
### 入力
`fireEvent.press(list-row-a.txt)`
### 期待結果
`onPress` が 1 回、引数が表示した `item`（同一参照）で呼ばれる。

## UT-ROW-005 onPress 未指定時はタップ不可

- **ID**: UT-ROW-005
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
ダウンロード機能の実装までは行が操作できない（設計 2-2 FileRow）。
### 前提条件
`onPress` を渡さない。
### 入力
`fireEvent.press(list-row-a.txt)`
### 期待結果
例外が発生しない。行の `accessibilityState.disabled === true`（または disabled 属性が true）。

## UT-ROW-006 同じ props での再描画で再計算しない（メモ化）

- **ID**: UT-ROW-006
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
`React.memo` により、同一の `item` / `onPress` の再レンダリングで整形処理が再実行されない。
### 前提条件
`formatDateTime` をスパイ。
### 入力
`render` → 同じ props で `rerender` → 別の item で `rerender`
### 期待結果
`formatDateTime` の呼び出し回数が、1 回目 1 回、同一 props の再描画後も 1 回、別 item の後は 2 回。

## UT-FLD-001 フォルダ名の表示と testID

- **ID**: UT-FLD-001
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
フォルダ名が表示され、testID が `list-folder-{name}` 形式。更新日時・サイズは表示しない。
### 前提条件
なし。
### 入力
`<FolderRow item={{ kind: 'folder', key: 'docs/', name: 'docs' }} onPress={fn} />`
### 期待結果
`list-folder-docs` が存在し、`docs` が表示される。日時・サイズ形式（`KB`、`B`、`/` 区切りの日付）のテキストは存在しない。

## UT-FLD-002 日本語・長い名前・記号を含む名前

- **ID**: UT-FLD-002
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
名前はそのまま表示され、1 行（`numberOfLines=1`）で中間を省略する設定（ファイル行と同じ）。
### 前提条件
なし。
### 入力
`name = '資料 (1)#' + 'x'.repeat(200)` の FolderItem
### 期待結果
`list-folder-<name>` が存在し、名前テキストの props が `numberOfLines === 1`、`ellipsizeMode === 'middle'`。

## UT-FLD-003 タップで item が渡される

- **ID**: UT-FLD-003
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
フォルダ移動のきっかけとなる `onPress` の引数確認（`key` からフォルダのパスを得るのは呼び出し側）。
### 前提条件
`onPress = jest.fn()`。
### 入力
`fireEvent.press(list-folder-docs)`
### 期待結果
`onPress` が 1 回、引数が表示した `item`（同一参照）で呼ばれる。

## UT-FLD-004 行の高さはファイル行と同じ固定値

- **ID**: UT-FLD-004
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
FlatList の `getItemLayout` を共通にするため、`FILE_ROW_HEIGHT`（72）と一致する。
### 前提条件
なし。
### 入力
`FolderRow` を描画し、`list-folder-docs` の `style` をフラット化して取得
### 期待結果
`height === FILE_ROW_HEIGHT`（72）。同じ条件で描画した FileRow の `height` とも一致。

## UT-FLD-005 同じ props での再描画で再描画されない（メモ化）

- **ID**: UT-FLD-005
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
`React.memo` が適用されている。
### 前提条件
なし。
### 入力
`FolderRow` が `memo` でラップされていること（`FolderRow.$$typeof === Symbol.for('react.memo')`）を確認し、同一 props で `rerender`、別 item で `rerender`
### 期待結果
`$$typeof` が memo。再描画後も `list-folder-docs` が 1 つだけ存在し、別 item の後は新しい名前の testID に置き換わる。

## UT-PTH-001 ルートのパスバー

- **ID**: UT-PTH-001
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
ルートではバケット名のみが表示され、タップできない（現在の階層）。
### 前提条件
`onSelect = jest.fn()`。
### 入力
`<PathBar rootLabel="bkt" prefix="" onSelect={onSelect} />`
### 期待結果
`list-path-bar` が存在。`list-path-segment-0` が存在し文言 `bkt`。`list-path-segment-1` は存在しない。`list-path-segment-0` の `accessibilityState.disabled === true`。

## UT-PTH-002 フォルダ内のパスバー（要素と順序）

- **ID**: UT-PTH-002
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
バケット名が先頭、続いて各階層名が順に並ぶ。区切りの `/` が階層の間に表示される。
### 前提条件
なし。
### 入力
`<PathBar rootLabel="bkt" prefix="a/b/" onSelect={fn} />`
### 期待結果
`list-path-segment-0`、`-1`、`-2` の文言が順に `bkt`、`a`、`b`。`list-path-segment-3` は存在しない。区切り `/` が 2 つ表示される。

## UT-PTH-003 最後の要素は無効、それ以外は有効

- **ID**: UT-PTH-003
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
現在の階層（末尾）はタップ不可、親階層は操作できる。
### 前提条件
UT-PTH-002 と同じ描画。
### 入力
各要素の `accessibilityState.disabled` を確認
### 期待結果
`list-path-segment-2` は `disabled === true`。`list-path-segment-0`、`-1` は `disabled === false`（または未指定）。

## UT-PTH-004 要素のタップで prefix が渡される

- **ID**: UT-PTH-004
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
親階層をタップするとその階層のパスで `onSelect` が呼ばれる。ルート（バケット名）は `''`。
### 前提条件
`onSelect = jest.fn()`、`prefix="a/b/"`。
### 入力
`fireEvent.press(list-path-segment-1)`、`fireEvent.press(list-path-segment-0)`
### 期待結果
`onSelect` が順に `'a/'`、`''` で 1 回ずつ（計 2 回）呼ばれる。

## UT-PTH-005 末尾の要素のタップでは onSelect が呼ばれない

- **ID**: UT-PTH-005
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
無効化された現在の階層は押しても何も起きない。
### 前提条件
`onSelect = jest.fn()`、`prefix="a/b/"`。
### 入力
`fireEvent.press(list-path-segment-2)`
### 期待結果
`onSelect` は呼ばれない。例外も発生しない。

## UT-PTH-006 日本語・長い階層名・記号

- **ID**: UT-PTH-006
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
階層名・バケット名をそのまま表示し、タップ時の prefix も加工しない。
### 前提条件
`onSelect = jest.fn()`。
### 入力
1. `<PathBar rootLabel="バケット(1)" prefix="資料/報告 書#/" onSelect={fn} />` を描画する。
2. 描画し直し、`<PathBar rootLabel="バケット(1)" prefix="資料/報告 書#/2026/" onSelect={fn} />` で `list-path-segment-2`（`報告 書#`）を押下する。
### 期待結果
1. 各要素の文言が `バケット(1)`、`資料`、`報告 書#` の順で表示される。
2. `onSelect` が `'資料/報告 書#/'` で 1 回呼ばれる。

## UT-PTH-007 prefix 変更時の再描画

- **ID**: UT-PTH-007
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
`goTo` / `goUp` で `prefix` が変わったとき、要素が追従する。
### 前提条件
`prefix="a/b/"` で描画済み。
### 入力
`rerender` で `prefix="a/"`、続けて `prefix=""`
### 期待結果
`prefix="a/"` では要素が 2 つ（`bkt`、`a`）で `list-path-segment-1` が無効、`list-path-segment-2` は存在しない。`prefix=""` では要素が 1 つ（`bkt`）。

## UT-HDR-001 ゲストのバッジ表示

- **ID**: UT-HDR-001
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`guest` と `initializing` はいずれも「ゲスト」。
### 前提条件
なし。
### 入力
`<HeaderBar authStatus="guest" onMenu={fn} />`、`authStatus="initializing"`（each）
### 期待結果
`list-header-badge` に `ゲスト` が表示され、`ログイン中` は表示されない。

## UT-HDR-002 ログイン中のバッジ表示

- **ID**: UT-HDR-002
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`signedIn` は「ログイン中」。
### 前提条件
なし。
### 入力
`authStatus="signedIn"`
### 期待結果
`list-header-badge` に `ログイン中` が表示され、`ゲスト` は表示されない。

## UT-HDR-003 タイトルとメニューボタン

- **ID**: UT-HDR-003
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
アプリ名の表示と、メニューボタンのアクセシビリティラベル。
### 前提条件
なし。
### 入力
`<HeaderBar authStatus="guest" onMenu={fn} />`
### 期待結果
`s3access` が表示される。`list-menu-button` が存在し、アクセシビリティラベルが `メニュー`。

## UT-HDR-004 メニューボタンの押下

- **ID**: UT-HDR-004
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
`onMenu` が呼ばれる。
### 前提条件
`onMenu = jest.fn()`。
### 入力
`fireEvent.press(list-menu-button)`
### 期待結果
`onMenu` が 1 回呼ばれる。

## UT-HDR-005 onUp 未指定では「上へ」ボタンを出さない

- **ID**: UT-HDR-005
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
ルート表示中（`onUp` を渡さない）は上のフォルダへ戻るボタンがない。
### 前提条件
なし。
### 入力
`<HeaderBar authStatus="guest" onMenu={fn} />`
### 期待結果
`list-up-button` は存在しない。メニューボタンとバッジは表示される。

## UT-HDR-006 onUp 指定時は「上へ」ボタンを出す

- **ID**: UT-HDR-006
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
フォルダ内表示中（`onUp` を渡す）はボタンが出て、アクセシビリティラベルが付く。
### 前提条件
`onUp = jest.fn()`。
### 入力
`<HeaderBar authStatus="guest" onMenu={fn} onUp={onUp} />`
### 期待結果
`list-up-button` が存在し、アクセシビリティラベルが `上のフォルダへ`。タイトルとメニューボタンも同時に表示される。

## UT-HDR-007 「上へ」ボタンの押下

- **ID**: UT-HDR-007
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
`onUp` のみが呼ばれ、メニューは開かない。
### 前提条件
`onUp`、`onMenu` を `jest.fn()`。
### 入力
`fireEvent.press(list-up-button)`
### 期待結果
`onUp` が 1 回呼ばれる。`onMenu` は呼ばれない。

## UT-LSV-001 読み込み中の表示

- **ID**: UT-LSV-001
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`kind='loading'` はインジケーターのみ。
### 前提条件
なし。
### 入力
`<ListStateView kind="loading" />`
### 期待結果
`ActivityIndicator`（`progressbar` ロール）が存在する。`list-state-message`、`list-state-retry`、`list-state-settings` は存在しない。

## UT-LSV-002 0 件の表示

- **ID**: UT-LSV-002
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
MSG-I03 のみ。ボタンは出さない（コールバックを渡しても出さない）。
### 前提条件
なし。
### 入力
`<ListStateView kind="empty" onRetry={fn} onOpenSettings={fn} />`
### 期待結果
`list-state-message` の文言が `ファイルがありません`。再試行・バケット設定ボタンは存在しない。

## UT-LSV-003 NETWORK エラー（再試行のみ）

- **ID**: UT-LSV-003
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
MSG-E01 と再試行ボタン。設定への導線は出さない。
### 前提条件
なし。
### 入力
`kind="error" error={AppError('NETWORK')} onRetry onOpenSettings`
### 期待結果
`list-state-message` が `ネットワークに接続できません`。`list-state-retry`（文言 `再試行`）が存在。`list-state-settings` は存在しない。

## UT-LSV-004 ACCESS_DENIED / BUCKET_NOT_FOUND（再試行と設定への導線）

- **ID**: UT-LSV-004
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
2 種のエラーで、再試行と「バケット設定へ」の両方が出る。
### 前提条件
なし。
### 入力
`error` が `ACCESS_DENIED`、`BUCKET_NOT_FOUND`（each）、`onRetry` と `onOpenSettings` を渡す
### 期待結果
メッセージがそれぞれ MSG-E03、MSG-E04 の文言。`list-state-retry` と `list-state-settings`（文言 `バケット設定へ`）が両方存在。

## UT-LSV-005 BUCKET_NOT_SET（設定への導線のみ）

- **ID**: UT-LSV-005
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
バケット未設定では再試行を出さない。
### 前提条件
なし。
### 入力
`error={AppError('BUCKET_NOT_SET')}`、`onRetry`、`onOpenSettings`
### 期待結果
メッセージが `バケット名を設定してください`。`list-state-settings` が存在し、`list-state-retry` は存在しない。

## UT-LSV-006 UNKNOWN エラー（コード付き）と AUTH_EXPIRED

- **ID**: UT-LSV-006
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
UNKNOWN は MSG-E99 に code が入り、再試行のみ。AUTH_EXPIRED は MSG-W02 と再試行。
### 前提条件
なし。
### 入力
`AppError('UNKNOWN', 'InternalError')`、`AppError('AUTH_EXPIRED')`（each）
### 期待結果
前者: `エラーが発生しました（InternalError）`、再試行あり・設定導線なし。後者: `ログインの有効期限が切れました。ゲストとして表示します`、再試行あり・設定導線なし。

## UT-LSV-007 error が null / 未指定

- **ID**: UT-LSV-007
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
エラー情報が無くても UNKNOWN 相当で表示する。
### 前提条件
なし。
### 入力
`<ListStateView kind="error" error={null} onRetry={fn} />`、`error` 省略（each）
### 期待結果
`エラーが発生しました（UNKNOWN）`。再試行ボタンあり。

## UT-LSV-008 ボタン押下でコールバックが呼ばれる

- **ID**: UT-LSV-008
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
再試行とバケット設定へのコールバック。
### 前提条件
`error=ACCESS_DENIED`、`onRetry`・`onOpenSettings` を `jest.fn`。
### 入力
`fireEvent.press(list-state-retry)`、`fireEvent.press(list-state-settings)`
### 期待結果
それぞれのコールバックが 1 回ずつ呼ばれる。

## UT-LSV-009 コールバック未指定ならボタンを出さない

- **ID**: UT-LSV-009
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`onRetry` / `onOpenSettings` の有無で表示が決まる。
### 前提条件
なし。
### 入力
`error=ACCESS_DENIED` で、コールバックを渡さない
### 期待結果
`list-state-retry`、`list-state-settings` ともに存在しない。メッセージは表示される。

## UT-LSV-010 元の例外メッセージを画面に出さない

- **ID**: UT-LSV-010
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
画面には種別に対応する文言だけを出す（設計 3-3）。
### 前提条件
なし。
### 入力
`AppError('UNKNOWN', 'Foo', new Error('secret-detail-xyz'))`
### 期待結果
画面のどのテキストにも `secret-detail-xyz` が含まれない。

## UT-MENU-001 表示時の項目

- **ID**: UT-MENU-001
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`visible=true` でバケット設定とバージョン表示が出る。ログイン・ログアウト関連の項目は今回出さない。
### 前提条件
`nativeApplicationVersion='1.2.3'`、`nativeBuildVersion='45'`。
### 入力
`<MenuSheet visible onDismiss onOpenSettings />`
### 期待結果
`menu-settings`（文言 `バケット設定`）と `menu-version` が存在し、`menu-sign-in`、`menu-sign-out`、`menu-account` は存在しない。

## UT-MENU-002 非表示時

- **ID**: UT-MENU-002
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`visible=false` では項目が描画されない。
### 前提条件
なし。
### 入力
`<MenuSheet visible={false} ... />`
### 期待結果
`menu-settings`、`menu-version` が存在しない。

## UT-MENU-003 バージョン表示

- **ID**: UT-MENU-003
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
MSG-L05 の形式でバージョンとビルド番号を表示する。
### 前提条件
`expo-application` が `nativeApplicationVersion='1.2.3'`、`nativeBuildVersion='45'`。
### 入力
`<MenuSheet visible ... />`
### 期待結果
`menu-version` に `バージョン 1.2.3 (45)`。

## UT-MENU-004 バージョン情報が取得できない場合

- **ID**: UT-MENU-004
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
null のとき `-` で補う。
### 前提条件
`nativeApplicationVersion=null`、`nativeBuildVersion=null`。
### 入力
`<MenuSheet visible ... />`
### 期待結果
`menu-version` に `バージョン - (-)`。

## UT-MENU-005 バケット設定の選択

- **ID**: UT-MENU-005
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
メニューを閉じてから設定画面へ遷移する要求を出す。
### 前提条件
`onDismiss`、`onOpenSettings` を同じ呼び出し順記録用の `jest.fn`（`mock.invocationCallOrder` で比較）にする。
### 入力
`fireEvent.press(menu-settings)`
### 期待結果
`onDismiss` と `onOpenSettings` がそれぞれ 1 回呼ばれ、`onDismiss` が先。

## UT-MENU-006 バージョン項目は押下できない

- **ID**: UT-MENU-006
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
情報表示のみの項目。
### 前提条件
なし。
### 入力
`fireEvent.press(menu-version)`
### 期待結果
`onDismiss`、`onOpenSettings` は呼ばれない。`menu-version` が disabled。

## UT-SNB-001 通知がないときは表示しない

- **ID**: UT-SNB-001
- **観点**: 条件分岐
- **実行手段**: jest
- **理由**: -

### 概要
`current === null` で非表示。
### 前提条件
`useSnackbarStore.setState({ current: null, queue: [] })`。
### 入力
`<AppSnackbar />`
### 期待結果
`snackbar` が画面に存在しない（`queryByTestId` が null）。

## UT-SNB-002 通知の表示

- **ID**: UT-SNB-002
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
`current.text` が表示される。
### 前提条件
`current = { text: '保存しました' }`。
### 入力
`<AppSnackbar />`
### 期待結果
`snackbar` が存在し、`保存しました` が表示される。

## UT-SNB-003 ストアの更新に追従する

- **ID**: UT-SNB-003
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
描画後に `show` された通知が表示される。
### 前提条件
`current = null` で描画済み。
### 入力
`act(() => useSnackbarStore.getState().show({ text: 'msg1' }))`
### 期待結果
`msg1` が表示される。

## UT-SNB-004 表示時間経過後に dismiss され、次の通知が表示される

- **ID**: UT-SNB-004
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
`duration=4000` の経過で `dismiss` が呼ばれ、キューの次が表示される。
### 前提条件
`jest.useFakeTimers()`。`current = msg1`、`queue = [msg2]`。
### 入力
`act(() => jest.advanceTimersByTime(4000))`（時間待機ではなくフェイクタイマーで進める）
### 期待結果
ストアの `current` が `msg2`、`queue` が空。画面に `msg2` が表示される。

## UT-SNB-005 長い文言・特殊文字の通知

- **ID**: UT-SNB-005
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
HTML タグや絵文字を含む文言が、解釈されずそのまま文字列として表示される。
### 前提条件
`current = { text: '<b>保存</b>😀' }`。
### 入力
`<AppSnackbar />`
### 期待結果
画面のテキストが `<b>保存</b>😀` と完全一致。
