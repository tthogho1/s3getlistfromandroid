---
name: maestro-conventions
description: 実行手段=maestro のテスト実装プロファイル（配置・命名・トレーサビリティ・要素指定の優先順位・待機方針・サブフロー・証跡/レポート・Tの症状カタログ・診断方法）。test-to-code が maestro（iOS / Android 実機・エミュレータ上でアプリを操作する E2E テスト）でフローを書くとき、test-runner が maestro で診断するときに必ず参照する。Maestro CLI + YAML フロー、Expo の Development Build / リリースビルドを前提とする。
---

# 実装プロファイル：maestro（Maestro CLI + YAML フロー）

実行手段=maestro のときの**ツール固有の作法**をまとめる。ループ・分類スキーム（T/I/E）・「assert を緩めない」「ID対応」などツール非依存の原則は [[test-loop]] / test-to-code / test-runner 側が持つ。本書はそれらを **maestro で具体化**する。

## 前提（実行環境）
- Maestro CLI が導入済み（`maestro --version`）。Windows は WSL 上での実行を推奨
- Android エミュレータ（または USB 接続の実機）／iOS シミュレータ（macOS のみ）が起動済み
- テスト対象アプリがインストール済み（`npx expo run:android` / `run:ios`、または EAS の preview ビルド）
- アプリID（`appId`）: 基本設計書の技術スタック・設定値に記載のもの（例: `jp.example.s3access`）
- AWS 側はテスト用環境（テスト用バケット・Cognito）を使う。本番バケットに対して実行しない

## ディレクトリ・配置
- フロー: `e2e/flows/<機能>/<ケースID>_<内容>.yaml`（1ケース＝1ファイル）
- サブフロー（共通手順）: `e2e/subflows/*.yaml`（例: `launch-as-guest.yaml`, `login-google.yaml`）
- テストデータ: `e2e/fixtures/`（アップロード用ファイル等。事前に端末へ `adb push` するスクリプトも置く）
- 環境変数: `e2e/.env.example`（テスト用 Google アカウント等は CI シークレットで渡す。リポジトリにコミットしない）
- 証跡の出力先: `tests/evidence/`
- レポートの出力先: `tests/reports/junit.xml`（JUnit）

## 命名・トレーサビリティ
- フローの先頭に `name` を書き、「ケースID テスト内容」にする（JUnit の testcase 名になる）
- 機能単位のタグを付ける（`tags: [list, upload]`）。`manual` 相当のものはフロー化しない
- **先頭のケースIDが仕様書との紐づけキー**。ファイル名・name・証跡名すべてで揃える

## 要素指定の優先順位（実機で確認したものを最優先・推測禁止）
1. `id:`（React Native の `testID`。jest と共用するので命名規則を合わせる: `<画面>-<要素>`、例 `list-upload-fab`）
2. `text:`（表示テキスト。日本語の文言は仕様書の画面文言と一致させる）
3. アクセシビリティラベル（`accessibilityLabel`）
4. 座標指定（`point:`）は禁止

testID が実装に無い場合は**推測で書かず**、実装側に testID 追加を依頼する（I ではなく、実装への要望として人間に上げる）。

## 待機方針
- 固定時間の待機（`waitForAnimationToEnd` の多用、`- wait` 相当）に頼らない
- 表示待ちは `extendedWaitUntil: { visible: ..., timeout: 15000 }` を使う（ネットワーク往復を含む操作の既定は 15 秒、ダウンロード・アップロードは対象ファイルサイズに応じて延長）
- `assertVisible` 自体も短時間の自動リトライを持つので、通常の画面遷移はそれで足りる

## OS 差分・外部画面
- OS 依存の手順は `runFlow: { when: { platform: Android }, file: ... }` で分岐する
- Google ログイン画面（ブラウザ）・ファイル選択画面・共有シートは OS／外部アプリの画面であり不安定。
  - ログインはサブフロー `login-google.yaml` に閉じ込め、1か所で保守する
  - ファイル選択は事前に端末へ配置した `e2e/fixtures` のファイルを選ぶ
  - OS 画面の見た目確認が主目的のケースは `manual` とし、仕様書に理由を書く

## 実行コマンド・レポート（結果の正本）
- 全件: `maestro test e2e/flows --format junit --output tests/reports/junit.xml --test-output-dir tests/evidence`
- 1ケース: `maestro test e2e/flows/list/ST-LIST-001_一覧表示.yaml`
- タグ指定: `maestro test e2e/flows --include-tags upload`
- 環境変数: `maestro test -e APP_ID=jp.example.s3access ...`
- 結果は仕様書に書き戻さず、JUnit と証跡を正本とする

## 証跡（スクリーンショット）
- 各フローの**期待結果を確認した直後**に `takeScreenshot: tests/evidence/<ケースID>` を置く
- 失敗時のスクリーンショット・ログは `--test-output-dir` に自動で残る
- 証跡取得のためにアサーションを外したり `optional: true` で握りつぶさない

## 雛形
```yaml
# e2e/flows/list/ST-LIST-001_ゲストで一覧を表示する.yaml
appId: ${APP_ID}
name: ST-LIST-001 ゲストで一覧を表示する
tags: [list]
---
- launchApp:
    clearState: true
- runFlow: ../../subflows/launch-as-guest.yaml
- extendedWaitUntil:
    visible:
      id: list-file-row-0
    timeout: 15000
- assertVisible:
    id: list-header-guest-badge
- assertNotVisible:
    id: list-upload-fab
- takeScreenshot: tests/evidence/ST-LIST-001
```

## test-runner 向け：Tの症状カタログと診断方法
失敗時、`--test-output-dir` のスクリーンショットとログを確認し、必要なら `maestro hierarchy` で**実機の画面要素（id・text）を確認してから**分類する。

| 症状 | 分類 | 例 |
|---|---|---|
| 要素指定のずれ（画面は正常なのに要素が見つからない） | **T** | `id: upload-fab` を探すが実際の testID は `list-upload-fab` |
| 待ち不足（表示前に評価して落ちる） | **T** | 一覧取得の完了前に `assertVisible` して落ちる → `extendedWaitUntil` |
| 前のケースの状態が残っている | **T** | `clearState` 漏れでログイン済みのまま始まる |
| OS 差分を考慮していない | **T** | Android の保存通知文言で iOS でも判定している → `when: platform` で分岐 |
| 仕様書の期待と実機の挙動が食い違う | **I** | 仕様はゲストでアップロードボタン非表示だが表示されている |
| testID が実装に存在しない | **I（実装への要望）** | 識別手段が無く安定して指定できない → 人間に testID 追加を依頼 |
| 端末未接続・アプリ未インストール・AWS テスト環境不通・テスト用アカウント失効 | **E** | `No devices found`、`App not installed`、Cognito エラー画面 |

T の直し方（test-to-code 向け）：
- 要素指定のずれ → `maestro hierarchy` で実際の id / text を確認し、優先順位どおりに直す
- 待ち不足 → 固定待機ではなく `extendedWaitUntil` で直す
- 期待値（assert）は変えない
