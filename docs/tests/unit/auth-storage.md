# 単体テスト仕様書: authStorage（src/services/authStorage.ts）

## テスト方針

- 対象: `encodeKey`、`authStorage.setItem / getItem / removeItem / clear`（詳細設計 4-2 セキュアストレージ、0 章 #2）。
- 外部依存 `expo-secure-store` は、メモリ上の `Map` で動作するフェイク（`getItemAsync` / `setItemAsync` / `deleteItemAsync`）に置き換える。フェイクには「N 回目の `setItemAsync` で失敗させる」「特定の呼び出しで失敗させる」機能を持たせる。
- `@/utils/logger` は `jest.mock` し、`warn` / `error` の呼び出し（event、errorCode）を検証する。
- 分割の境界（1,800 / 1,801 文字）、並行書き込み時のインデックスの保全、失敗時の掃除を重点確認する（詳細設計 7 章）。
- インデックスの直列化用ロックはモジュール内の状態なので、各テストで `jest.isolateModules` または `jest.resetModules` により再読み込みする（順序依存の排除）。
- 実機での復元確認（0 章 #2 の「実機でログインと再起動」）は結合テスト以降に委ねる。
- 実行手段は `jest`。

## テストデータ方針

- キーはダミー（`CognitoIdentityServiceProvider.abc.idToken` 等）、値は `'x'.repeat(n)` や連番文字列から生成する。実トークンは使わない。
- 各テストの前にフェイクのストアを空にする。

## テストケース一覧

## UT-ASTG-001 キー変換（許可文字はそのまま）

- **ID**: UT-ASTG-001
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
英数字と `.` `-` `_` は変換されず、接頭辞 `amp.` が付く。
### 前提条件
なし。
### 入力
`encodeKey('Abc.xyz-09_k')`
### 期待結果
`'amp.Abc.xyz-09_k'`。

## UT-ASTG-002 キー変換（許可されない文字を `_xHH_` にする）

- **ID**: UT-ASTG-002
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
`:`、`@`、スペース、`/` が 16 進にエンコードされる。
### 前提条件
なし。
### 入力
`encodeKey('a:b')`、`encodeKey('a@b')`、`encodeKey('a b')`、`encodeKey('a/b')`
### 期待結果
`'amp.a_x3a_b'`、`'amp.a_x40_b'`、`'amp.a_x20_b'`、`'amp.a_x2f_b'`。

## UT-ASTG-003 キー変換（マルチバイト文字）

- **ID**: UT-ASTG-003
- **観点**: 文字コード・特殊文字
- **実行手段**: jest
- **理由**: -

### 概要
コードユニットの 16 進（小文字）で変換される。
### 前提条件
なし。
### 入力
`encodeKey('あ')`、`encodeKey('')`
### 期待結果
`'amp._x3042_'`、`'amp.'`。

## UT-ASTG-004 短い値はそのまま保存

- **ID**: UT-ASTG-004
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
分割せず、変換後キーに値をそのまま保存し、`getItem` で同じ値が返る。キーはインデックスに登録される。
### 前提条件
フェイクのストアが空。
### 入力
`setItem('k', 'value1')` → `getItem('k')`
### 期待結果
ストアに `amp.k = 'value1'` のみ（断片キーなし）、`amp.__index` が `["amp.k"]`、`getItem` の戻り値が `'value1'`。`setItemAsync` の第 3 引数に `keychainAccessible: AFTER_FIRST_UNLOCK` が渡される。

## UT-ASTG-005 1,800 文字ちょうどは分割しない

- **ID**: UT-ASTG-005
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
分割の境界の下側。
### 前提条件
フェイクのストアが空。
### 入力
`setItem('k', 'a'.repeat(1800))` → `getItem('k')`
### 期待結果
ストアに `amp.k` のみが 1,800 文字で存在し、`amp.k.__0` は存在しない。`getItem` が元の値を返す。

## UT-ASTG-006 1,801 文字は 2 断片に分割

- **ID**: UT-ASTG-006
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
分割の境界の上側。本体には `__chunks:2`、断片に 1,800 文字と 1 文字が入る。
### 前提条件
フェイクのストアが空。
### 入力
`setItem('k', 'a'.repeat(1800) + 'b')` → `getItem('k')`
### 期待結果
`amp.k === '__chunks:2'`、`amp.k.__0` が 1,800 文字、`amp.k.__1 === 'b'`。`getItem` が元の 1,801 文字と一致。

## UT-ASTG-007 断片数の境界（3,600 / 3,601 文字）

- **ID**: UT-ASTG-007
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
2 断片の上限と 3 断片の下限。
### 前提条件
フェイクのストアが空。
### 入力
`setItem('k1', 'a'.repeat(3600))`、`setItem('k2', 'a'.repeat(3601))`
### 期待結果
`amp.k1 === '__chunks:2'`、`amp.k1.__2` なし。`amp.k2 === '__chunks:3'`、`amp.k2.__2` が 1 文字。それぞれ `getItem` で元の値に復元できる。

## UT-ASTG-008 断片の連結順序と内容の保全

- **ID**: UT-ASTG-008
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
各位置が一意に判別できる長い値（連番を並べた 5,000 文字、日本語・絵文字を含む）が、順序どおり復元される。
### 前提条件
フェイクのストアが空。
### 入力
`setItem('k', <5,000 文字>)` → `getItem('k')`
### 期待結果
戻り値が入力と完全に一致。

## UT-ASTG-009 空文字の保存と取得

- **ID**: UT-ASTG-009
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
空文字の値は null とは区別して返る。
### 前提条件
フェイクのストアが空。
### 入力
`setItem('k', '')` → `getItem('k')`
### 期待結果
`getItem` の戻り値が `''`（`null` ではない）。

## UT-ASTG-010 存在しないキーの取得

- **ID**: UT-ASTG-010
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
未保存のキーは null。
### 前提条件
フェイクのストアが空。
### 入力
`getItem('none')`
### 期待結果
`null`。

## UT-ASTG-011 断片が欠けている場合は null と WARN

- **ID**: UT-ASTG-011
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
本体が `__chunks:3` だが 2 番目の断片が無い。
### 前提条件
ストアに `amp.k='__chunks:3'`、`amp.k.__0`、`amp.k.__2` のみを直接用意。
### 入力
`getItem('k')`
### 期待結果
戻り値 `null`。`logger.warn` が `event: 'secureStorage.chunkMissing'` で 1 回呼ばれる。例外は投げない。

## UT-ASTG-012 不正な断片数ヘッダは通常値として扱う

- **ID**: UT-ASTG-012
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
`__chunks:` に続く値が正の整数でない場合（`abc`、`0`、`-1`、`1.5`）は分割値と解釈しない。
### 前提条件
ストアに `amp.k` へ各ヘッダ文字列を直接用意。
### 入力
`getItem('k')`（4 パターン）
### 期待結果
いずれも入っていたヘッダ文字列そのものが返る（連結や null にならない）。

## UT-ASTG-013 上書き（長い値 → 短い値）で古い断片が残らない

- **ID**: UT-ASTG-013
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
既存の断片を先に削除してから書く。
### 前提条件
`setItem('k', 'a'.repeat(5000))` 済み（3 断片）。
### 入力
`setItem('k', 'short')`
### 期待結果
ストアに `amp.k === 'short'` のみ。`amp.k.__0`〜`__2` が存在しない。`getItem('k') === 'short'`。

## UT-ASTG-014 上書き（短い値 → 長い値）

- **ID**: UT-ASTG-014
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
単一値から分割値へ置き換わる。
### 前提条件
`setItem('k', 'short')` 済み。
### 入力
`setItem('k', 'b'.repeat(2000))`
### 期待結果
`amp.k === '__chunks:2'` で、`getItem('k')` が 2,000 文字を返す。インデックスに `amp.k` が重複して入らない（1 件）。

## UT-ASTG-015 同じキーの再保存でインデックスが重複しない

- **ID**: UT-ASTG-015
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
同じ操作を繰り返しても結果が変わらない。
### 前提条件
フェイクのストアが空。
### 入力
`setItem('k', 'v')` を 3 回
### 期待結果
`amp.__index` が `["amp.k"]`。`getItem('k') === 'v'`。

## UT-ASTG-016 並行して複数キーを保存してもインデックスの項目を失わない

- **ID**: UT-ASTG-016
- **観点**: 非同期処理
- **実行手段**: jest
- **理由**: -

### 概要
Amplify が複数トークンを並行保存する状況（インデックスの直列化）。フェイクの非同期呼び出しを 1 tick ずつ遅延させて競合を起こしやすくする。
### 前提条件
フェイクのストアが空。遅延付きフェイクを使用。
### 入力
`await Promise.all([setItem('a','1'), setItem('b','2'), setItem('c','3')])`
### 期待結果
`amp.__index` を JSON 解析した配列が `amp.a`、`amp.b`、`amp.c` をすべて含む（3 件）。各キーを `getItem` で取得でき、値が一致。

## UT-ASTG-017 保存の順序（インデックス登録が本体書き込みより先）

- **ID**: UT-ASTG-017
- **観点**: 状態遷移
- **実行手段**: jest
- **理由**: -

### 概要
途中で中断しても `clear()` で回収できるよう、先にインデックスへ登録する（設計 4-2 書き込み ①②③）。
### 前提条件
フェイクの `setItemAsync` 呼び出し順を記録。
### 入力
`setItem('k', 'a'.repeat(1801))`
### 期待結果
`setItemAsync` の呼び出し順が「`amp.__index` → `amp.k.__0` → `amp.k.__1` → `amp.k`（本体は最後）」。

## UT-ASTG-018 断片の書き込みに失敗したら書きかけを削除して再スロー

- **ID**: UT-ASTG-018
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
2 つ目の断片で失敗させる。
### 前提条件
フェイクの `setItemAsync` を、`amp.k.__1` への書き込みで `new Error('disk')` を投げるように設定。
### 入力
`setItem('k', 'a'.repeat(4000))`
### 期待結果
`setItem` が `'disk'` の例外で reject。ストアに `amp.k`、`amp.k.__0`、`amp.k.__1` が存在しない。`amp.__index` には `amp.k` が残る。`logger.error` が `event: 'secureStorage.setFailed'`、`errorCode: 'Error'` で 1 回呼ばれ、ログに値の内容を含まない。

## UT-ASTG-019 掃除の失敗は元の例外を優先する

- **ID**: UT-ASTG-019
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
掃除（`deleteItemAsync`）も失敗する場合、元の書き込み例外が伝わる。
### 前提条件
`amp.k.__1` の書き込みで `Error('write')`、失敗後の `deleteItemAsync` は `Error('cleanup')` を投げる設定。
### 入力
`setItem('k', 'a'.repeat(4000))`
### 期待結果
reject される例外のメッセージが `'write'`（`'cleanup'` ではない）。

## UT-ASTG-020 インデックス更新失敗時は本体を書かない

- **ID**: UT-ASTG-020
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
インデックスの書き込みが失敗したら保存を中止し、再スローする。
### 前提条件
`amp.__index` への `setItemAsync` が失敗するフェイク。
### 入力
`setItem('k', 'v')`
### 期待結果
reject。ストアに `amp.k` が存在しない。`logger.error` が `secureStorage.setFailed` で呼ばれる。
また、直後の別キーの `setItem`（フェイクを正常に戻した後）は成功する（失敗がロックを詰まらせない）。

## UT-ASTG-021 getItem の読み出し失敗はログして再スロー

- **ID**: UT-ASTG-021
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
`getItemAsync` が例外を投げる場合。
### 前提条件
`getItemAsync` が `Error('read')` を投げるフェイク。
### 入力
`getItem('k')`
### 期待結果
`'read'` で reject。`logger.error` が `event: 'secureStorage.getFailed'` で呼ばれる。

## UT-ASTG-022 removeItem（単一値）

- **ID**: UT-ASTG-022
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
本体が消え、インデックスからも外れる。他のキーは影響を受けない。
### 前提条件
`setItem('a','1')`、`setItem('b','2')` 済み。
### 入力
`removeItem('a')`
### 期待結果
`getItem('a') === null`、`getItem('b') === '2'`、`amp.__index` が `["amp.b"]`。

## UT-ASTG-023 removeItem（分割値）はすべての断片を削除

- **ID**: UT-ASTG-023
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
断片も含めて消える。
### 前提条件
`setItem('k', 'a'.repeat(5000))` 済み。
### 入力
`removeItem('k')`
### 期待結果
ストアに `amp.k` および `amp.k.__*` が 1 つも存在しない。

## UT-ASTG-024 removeItem は本体が無く断片だけ残った場合も消す

- **ID**: UT-ASTG-024
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
書き込み中断で残った孤立断片（設計 4-2 削除の仕様）。
### 前提条件
ストアに `amp.k.__0`、`amp.k.__1` だけを直接用意（本体なし）。`amp.__index` に `amp.k` を登録。
### 入力
`removeItem('k')`
### 期待結果
`amp.k.__0`、`amp.k.__1` が削除される。

## UT-ASTG-025 存在しないキーの removeItem

- **ID**: UT-ASTG-025
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
未登録キーを消しても例外にならず、インデックスは変化しない。同じ削除を 2 回行っても同様。
### 前提条件
`setItem('a','1')` 済み。
### 入力
`removeItem('none')` を 2 回
### 期待結果
reject しない。`amp.__index` が `["amp.a"]` のまま。このとき `amp.__index` への `setItemAsync` が追加で呼ばれない。

## UT-ASTG-026 removeItem の失敗はログして再スロー

- **ID**: UT-ASTG-026
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
削除 API の失敗。
### 前提条件
`deleteItemAsync` が `Error('del')` を投げるフェイク。`amp.k` が存在。
### 入力
`removeItem('k')`
### 期待結果
`'del'` で reject。`logger.error` が `event: 'secureStorage.removeFailed'` で呼ばれる。

## UT-ASTG-027 clear はインデックス上のすべてのキーと断片を削除

- **ID**: UT-ASTG-027
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
単一値、分割値、およびインデックス自体が消える。
### 前提条件
`setItem('a','1')`、`setItem('b','x'.repeat(4000))` 済み。
### 入力
`clear()`
### 期待結果
ストアが空（`amp.__index` を含む）。`getItem('a')`、`getItem('b')` が `null`。

## UT-ASTG-028 中断で残った断片も clear で回収できる

- **ID**: UT-ASTG-028
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
UT-ASTG-018 のようにインデックスに載ったまま本体が無い状態から、`clear()` で全消去できる。
### 前提条件
インデックスに `amp.k` があり、ストアに `amp.k.__0` のみ存在。
### 入力
`clear()`
### 期待結果
ストアが空になる。

## UT-ASTG-029 インデックスが無い・壊れている場合の clear

- **ID**: UT-ASTG-029
- **観点**: 異常値
- **実行手段**: jest
- **理由**: -

### 概要
インデックスが未保存、JSON でない、配列でない、文字列以外の要素を含むときに例外にならない。
### 前提条件
`amp.__index` を (a) なし、(b) `'not json'`、(c) `'{"a":1}'`、(d) `'["amp.k", 5, null]'` で用意（(d) では `amp.k` も用意）。
### 入力
`clear()`
### 期待結果
いずれも reject しない。(d) では `amp.k` が削除され、数値・null は無視される。いずれも最終的に `amp.__index` が削除される。

## UT-ASTG-030 clear の失敗はログして再スロー

- **ID**: UT-ASTG-030
- **観点**: 例外ハンドリング
- **実行手段**: jest
- **理由**: -

### 概要
`getItemAsync` が失敗する場合。
### 前提条件
`getItemAsync` が `Error('idx')` を投げるフェイク。
### 入力
`clear()`
### 期待結果
`'idx'` で reject。`logger.error` が `event: 'secureStorage.clearFailed'` で呼ばれる。
