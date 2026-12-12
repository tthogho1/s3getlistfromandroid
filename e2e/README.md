# e2e（Maestro）

結合・総合テストのうち、実行手段が `maestro` のケースを実装している。1 ケース 1 ファイル。

| 区分 | 仕様書 | フロー |
| --- | --- | --- |
| 結合（13 件） | `docs/tests/integration/foundation-and-file-list.md` | `flows/**/IT-*.yaml`（IT-LIST、IT-SET など） |
| 総合（33 件） | `docs/tests/system/guest-file-list-flow.md` | `flows/**/ST-GLIST-*.yaml` |
| 結合・フォルダ閲覧（IT-AWS 7 件） | `docs/tests/integration/folder-browsing.md` | `flows/folder/IT-AWS-*.yaml`（006 は manual） |
| 総合・フォルダ閲覧（ST-FOLDER 14 件） | `docs/tests/system/folder-browsing-flow.md` | `flows/folder/ST-FOLDER-*.yaml`（003, 012, 013, 014, 018 は manual） |

`manual` と `jest` のケースはフロー化しない。

## 構成

- `flows/<機能>/<ケースID>_<内容>.yaml`: boot / list / settings / menu / error / folder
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
| `BUCKET_F` | 総合テスト（フォルダ閲覧）用のバケットF | 総合 folder-browsing 4-1、4-2 |
| `BUCKET_NONEXISTENT` | 実在しない名前 | 共通 |
| `USER_BUCKET` | ログインユーザー用欄に入れる任意の有効名 | 共通 |

## S3 テストデータの配置（フォルダ閲覧）

データはすべて**バケット直下**に置く（`files/` 配下ではない）。ゲスト用ロールには prefix 条件なしの `s3:ListBucket` / `s3:GetObject` を付ける（基本設計 付録 A-2）。

| バケット | 配置 |
| --- | --- |
| `BUCKET_GUEST_A`（結合） | ルート: `old.txt`（2020-01-01 作成）、`mid.pdf`、`new.png`（最新）、`日本語 ファイル.txt`（0 B / 1,023 B / 1,024 B / 1.5 MB 相当を含める）。`docs/guide.txt`、`docs/sub/deep.txt`、`empty/`（0 バイトのキー） |
| `BUCKET_GUEST_B`（結合） | ルートに `bucket-b-only.txt` のみ |
| `BUCKET_BIG`（結合） | ルートに `item-0001.txt`〜`item-1001.txt`（更新日時が昇順。フォルダなし） |
| `BUCKET_F`（総合・フォルダ） | ルート: `small-1k.bin`（1,024 B）、`medium-6m.bin`（6,291,456 B）、`報告書_2026年12月.pdf` をこの順に 1 秒以上あけて登録。`docs/`（0 B のキー）、`docs/guide.txt`（2,048 B）、`docs/sub/`（0 B のキー）、`docs/sub/deep.txt`（1,023 B）、`empty/`（0 B のキーのみ） |
| `BUCKET_A`（総合・一覧） | ルート: `報告書_2026年12月.pdf`（1.5 MB、最新）、`photo.jpg`、`note.txt`、`edge-1k.bin`、`edge-1m.bin`、`readme-root.txt`（最古）ほか（総合 guest-file-list 4-2）。`docs/`（印）＋`docs/memo.txt`、`archive/old.txt`（印なし） |

セットアップ例（**実行は実施者が検証用 AWS 環境で行う。本番では使わない**。`--profile` と `--region` は必ず明示する）:

```bash
P="--profile s3access-test --region ap-northeast-1"
B=<BUCKET_F の実バケット名>
head -c 1024 /dev/zero > small-1k.bin; head -c 6291456 /dev/zero > medium-6m.bin; echo report > 報告書_2026年12月.pdf
aws s3 cp small-1k.bin  s3://$B/small-1k.bin  $P; sleep 2
aws s3 cp medium-6m.bin s3://$B/medium-6m.bin $P; sleep 2
aws s3 cp 報告書_2026年12月.pdf s3://$B/報告書_2026年12月.pdf $P
head -c 2048 /dev/zero > guide.txt; head -c 1023 /dev/zero > deep.txt
aws s3api put-object --bucket $B --key docs/ $P
aws s3api put-object --bucket $B --key docs/sub/ $P
aws s3api put-object --bucket $B --key empty/ $P
aws s3 cp guide.txt s3://$B/docs/guide.txt $P
aws s3 cp deep.txt  s3://$B/docs/sub/deep.txt $P
```

フォルダ閲覧フローの前提:

- 更新日時の降順を検証するため、ファイルは仕様書の登録順どおりに間隔をあけて登録する（コピーし直すと順序が変わる）。
- IT-AWS-005 / ST-FOLDER-008 / 009 は `back`（Android の戻るボタン）を使う。ST-FOLDER-009 はルートで `back` するとアプリが閉じる（一覧が見えなくなる）ことで判定する。仕様書 7 章のとおり、環境によって不安定なら manual へ変更する。
- Development Build でルートの `back` を行うと開発ランチャーに戻る場合があるが、一覧が見えなくなる点は同じ。

実バケット名・秘密は `e2e/.env`（Git 管理外）にだけ書く。

## 実行

```bash
cp e2e/.env.example e2e/.env   # 値を設定
bash e2e/run.sh                # 全件
bash e2e/run.sh "e2e/flows/list/IT-LIST-010_ゲストで実バケットの一覧を取得する.yaml"   # 1 件
```

機内モード（IT-ERR-009）は Maestro の `setAirplaneMode` で操作する。フロー終了時（失敗時を含む）に `onFlowComplete` で必ず OFF に戻す。
