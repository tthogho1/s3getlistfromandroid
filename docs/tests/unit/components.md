# 単体テスト仕様書: components（FileRow / ListStateView / HeaderBar / MenuSheet / AppSnackbar）

## テスト方針

- 対象: `src/components/` の FileRow、ListStateView、HeaderBar、MenuSheet、AppSnackbar の主要な表示分岐とコールバック（詳細設計 2-2 モジュール一覧、5-2 ListStatus、5-3 メッセージ、5-4 testID）。UploadPanel、ConfirmDialog は今回未実装のため対象外。
- テストツールは `@testing-library/react-native`（v14）。`render` は `react-native-paper` の `PaperProvider` で包むヘルパー（`src/test/` のラッパー）を使う。要素の特定は設計 5-4 の testID（`TEST_IDS`）または表示文言で行う。
- 外部依存のモック
  - `expo-application`: `nativeApplicationVersion` / `nativeBuildVersion`（MenuSheet）。
  - AppSnackbar は `useSnackbarStore` の実物を使い、`setState` で状態を設定する。
  - FileRow の表示は `format` の実物を使う（整形結果そのものを確認する）。メモ化の検証のみ `formatDateTime` をスパイする。
- 画面の文言を直書きせず、メッセージ ID の文言（`msg('MSG-xxx')`）との一致で確認してよい。ただし MSG の内容自体は errors / messages の仕様で確認済みのため、ここでは「どの MSG が表示されるか」を確認する。
- 非機能（レイアウト・色・アニメーションの見た目）は単体テストの対象外とし、総合テスト（Maestro）で確認する。
- 実行手段は `jest`。

## テストデータ方針

- FileItem は `{ key: 'files/a.txt', name: 'a.txt', size: 2048, lastModified: new Date(2026, 11, 1, 9, 5) }`（ローカル時刻で生成）等のダミー。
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
