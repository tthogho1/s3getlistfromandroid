# e2e（Maestro）

結合・総合テストのうち、実行手段が `maestro` のケースを実装している。1 ケース 1 ファイル。

| 区分 | 仕様書 | フロー |
| --- | --- | --- |
| 結合（13 件） | `docs/tests/integration/foundation-and-file-list.md` | `flows/**/IT-*.yaml` |
| 総合（33 件） | `docs/tests/system/guest-file-list-flow.md` | `flows/**/ST-GLIST-*.yaml` |

`manual` と `jest` のケースはフロー化しない。

## 構成

- `flows/<機能>/<ケースID>_<内容>.yaml`: boot / list / settings / menu / error
- `subflows/*.yaml`: 共通手順（初期化起動、設定入力、メニュー操作、再起動 など）
- `.env.example`: 必要な環境変数のキー名（値は書かない）
- `run.sh`: `e2e/.env` を `-e` に展開して `maestro test` を実行する
- 証跡: `tests/evidence/<ケースID>*.png`、レポート: `tests/reports/junit.xml`（どちらも Git 管理外）

## 前提

- **検証用 AWS 環境だけを使う。本番バケットには絶対に実行しない。**
- AWS 側（Cognito 未認証 ID、IAM、S3 バケットとテストデータ）の準備手順は別途追記する。
  AWS CLI を使う手順では、既定のプロファイルに頼らず、必ず `--profile`（例: `s3access-test`）と `--region` を明示する。
- Maestro CLI 導入済み。Android エミュレータ（API 34 想定）または実機が起動し、アプリがインストール済み。
- Development Build は起動時に開発ランチャーが出る場合がある。自動実行では preview ビルド（`APP_ID=com.example.s3access`）を推奨する。
  Development Build を使う場合は、各フロー実行前にランチャーから接続済みの状態にしておく。

## テストバケット（環境変数）

キー名は `.env.example` を参照。結合テストと総合テストでデータ内容が異なるため、キーを分けている。

| キー | 内容 | 仕様 |
| --- | --- | --- |
| `BUCKET_GUEST_A` / `_B` / `_EMPTY` / `_BIG` / `_DENIED` | 結合テスト用 | 結合 4 章 |
| `BUCKET_A` / `B` / `C` / `D` | 総合テスト用（A 正常、B 空、C 120 件、D 権限なし） | 総合 4-1、4-2 |
| `BUCKET_NONEXISTENT` | 実在しない名前 | 共通 |
| `USER_BUCKET` | ログインユーザー用欄に入れる任意の有効名 | 共通 |

実バケット名・秘密は `e2e/.env`（Git 管理外）にだけ書く。

## 実行

```bash
cp e2e/.env.example e2e/.env   # 値を設定
bash e2e/run.sh                # 全件
bash e2e/run.sh "e2e/flows/list/IT-LIST-010_ゲストで実バケットの一覧を取得する.yaml"   # 1 件
```

機内モード（IT-ERR-009）は Maestro の `setAirplaneMode` で操作する。フロー終了時（失敗時を含む）に `onFlowComplete` で必ず OFF に戻す。
