# 単体テスト仕様書: snackbarStore（src/stores/snackbarStore.ts）

## テスト方針

- 対象: `useSnackbarStore` の `show` / `dismiss` と状態 `current` / `queue`（詳細設計 2-2 snackbarStore）。「1 件ずつ表示し、表示中に `show` されたものは `queue` に積み、`dismiss` で次を `current` にする」。
- ストアは外部依存なし。各テストの前に `useSnackbarStore.setState({ current: null, queue: [] })` で初期化する（順序依存の排除）。
- 実行手段は `jest`。

## テストデータ方針

- メッセージは `{ text: 'msg1' }` のようなダミー文字列。

## テストケース一覧

## UT-SNK-001 初期状態

- **ID**: UT-SNK-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
作成直後の状態。
### 前提条件
ストアを初期化せずに読む（モジュール読み込み直後。`jest.isolateModules` で取得）。
### 入力
`useSnackbarStore.getState()`
### 期待結果
`current === null`、`queue` が空配列。

## UT-SNK-002 表示中でなければ show は current に設定

- **ID**: UT-SNK-002
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
最初の通知は即座に表示対象になる。
### 前提条件
`current: null`。
### 入力
`show({ text: 'msg1' })`
### 期待結果
`current` が `{ text: 'msg1' }`、`queue` が空。

## UT-SNK-003 表示中の show は queue に積む

- **ID**: UT-SNK-003
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
表示中の通知を置き換えない。
### 前提条件
`show({ text: 'msg1' })` 済み。
### 入力
`show({ text: 'msg2' })`
### 期待結果
`current` は `msg1` のまま、`queue` が `[msg2]`。

## UT-SNK-004 複数の通知は FIFO で表示される

- **ID**: UT-SNK-004
- **観点**: 繰り返し処理
- **実行手段**: jest
- **理由**: -

### 概要
3 件を積み、順に dismiss する。
### 前提条件
`show` を msg1、msg2、msg3 の順に実行済み。
### 入力
`dismiss()` を 3 回
### 期待結果
1 回目後: `current=msg2`、`queue=[msg3]`。2 回目後: `current=msg3`、`queue=[]`。3 回目後: `current=null`、`queue=[]`。

## UT-SNK-005 キューが空のときの dismiss

- **ID**: UT-SNK-005
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
キューが空で `current` だけある場合と、何も表示していない場合。
### 前提条件
(a) `current=msg1`、`queue=[]`、(b) `current=null`、`queue=[]`
### 入力
`dismiss()`
### 期待結果
(a)(b) とも `current === null`、`queue` が空（例外なし）。

## UT-SNK-006 同じ内容の通知も別々に積む

- **ID**: UT-SNK-006
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
重複排除はしない。
### 前提条件
`current=null`。
### 入力
`show({ text: 'same' })` を 2 回
### 期待結果
`current.text === 'same'`、`queue` に 1 件。`dismiss()` 後に `current.text === 'same'`。

## UT-SNK-007 dismiss 後に show すると即座に current になる

- **ID**: UT-SNK-007
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
キューを使い切った後の再利用。
### 前提条件
`show(msg1)`、`dismiss()` 済み（`current=null`）。
### 入力
`show({ text: 'msg2' })`
### 期待結果
`current` が `msg2`、`queue` が空。
