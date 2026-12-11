# 単体テスト仕様書: logger（src/utils/logger.ts）

## テスト方針

- 対象: `logger.debug/info/warn/error/critical`、`setMinLogLevel`、`mask`、`stackOf`、`errorNameOf`（詳細設計 3-2-3）。
- `console.log` / `console.warn` / `console.error` を `jest.spyOn` で差し替え、出力された 1 行 JSON を `JSON.parse` して検証する。
- 時刻は `jest.useFakeTimers().setSystemTime(...)` で固定する。
- 各テストの前に `setMinLogLevel('DEBUG')` で最小レベルを初期化し、スパイを `mockRestore` する（順序依存を排除）。
- 実行手段は `jest`。

## テストデータ方針

- トークン・URL・メールはすべてダミー（`token-abc`、`user@example.com`、`https://example.com/f?X-Amz-Signature=zzz`）。実在の値は使わない。

## テストケース一覧

## UT-LOG-001 出力形式（必須項目）

- **ID**: UT-LOG-001
- **観点**: ログの正確性
- **実行手段**: jest
- **理由**: -

### 概要
1 行の JSON に `timestamp`（ISO 8601 UTC）、`level`、`opId`、`event`、`message` が含まれる。
### 前提条件
システム時刻を `2026-12-11T09:00:00.000Z` に固定。最小レベル DEBUG。
### 入力
`logger.info('テスト', { opId: 'op-1', event: 'test.event' })`
### 期待結果
`console.log` が 1 回呼ばれ、改行を含まない文字列を JSON 解析すると `{ timestamp: '2026-12-11T09:00:00.000Z', level: 'INFO', opId: 'op-1', event: 'test.event', message: 'テスト' }`。

## UT-LOG-002 opId 省略時は null

- **ID**: UT-LOG-002
- **観点**: NULL/None処理
- **実行手段**: jest
- **理由**: -

### 概要
操作に属さないログは `opId: null`。
### 前提条件
最小レベル DEBUG。
### 入力
`logger.info('x', { event: 'e' })`
### 期待結果
出力の `opId === null`。

## UT-LOG-003 追加項目の出力

- **ID**: UT-LOG-003
- **観点**: ログの正確性
- **実行手段**: jest
- **理由**: -

### 概要
ctx の追加項目（errorType、errorCode、awsRequestId、attempt、stack など）がトップレベルに出力される。
### 前提条件
最小レベル DEBUG。
### 入力
`logger.error('x', { event: 'e', errorType: 'UNKNOWN', errorCode: 'Foo', awsRequestId: 'R1', attempt: 2, stack: 's' })`
### 期待結果
出力 JSON が各キーと値をそのまま持つ。

## UT-LOG-004 レベルと出力先の対応

- **ID**: UT-LOG-004
- **観点**: ログレベル
- **実行手段**: jest
- **理由**: -

### 概要
DEBUG / INFO → `console.log`、WARN → `console.warn`、ERROR / CRITICAL → `console.error`。
### 前提条件
最小レベル DEBUG。3 つの console をスパイ。
### 入力
5 レベルを 1 回ずつ出力
### 期待結果
`log` 2 回（level が DEBUG, INFO）、`warn` 1 回（WARN）、`error` 2 回（ERROR, CRITICAL）。`level` フィールドも各レベル名。

## UT-LOG-005 最小レベル WARN のとき DEBUG / INFO は出力しない

- **ID**: UT-LOG-005
- **観点**: ログレベル
- **実行手段**: jest
- **理由**: -

### 概要
development 以外のビルド相当。WARN 以上のみ出る。
### 前提条件
`setMinLogLevel('WARN')`。
### 入力
5 レベルを 1 回ずつ出力
### 期待結果
`console.log` は 0 回。`warn` 1 回、`error` 2 回（WARN, ERROR, CRITICAL のみ）。

## UT-LOG-006 最小レベルの境界（ちょうど同じレベルは出力）

- **ID**: UT-LOG-006
- **観点**: 境界値
- **実行手段**: jest
- **理由**: -

### 概要
`setMinLogLevel('ERROR')` のとき WARN は出ず ERROR は出る。`'CRITICAL'` のとき ERROR は出ず CRITICAL は出る。
### 前提条件
各レベルを設定して実行。
### 入力
WARN、ERROR、CRITICAL を出力
### 期待結果
ERROR 設定: error 2 回（ERROR, CRITICAL）、warn 0 回。CRITICAL 設定: error 1 回（CRITICAL）。

## UT-LOG-007 機微なキーのマスク

- **ID**: UT-LOG-007
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
`url`、`token`、`idToken`、`accessToken`、`refreshToken`、`credentials`、`email`、`Authorization` の値が `***` になる。
### 前提条件
最小レベル DEBUG。
### 入力
上記 8 キーに文字列値を持つ ctx を `logger.info` に渡す
### 期待結果
出力 JSON の 8 キーの値がすべて `'***'`。元の値が出力文字列に含まれない。

## UT-LOG-008 キー名の大文字小文字を区別しない

- **ID**: UT-LOG-008
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
`EMAIL`、`authorization`、`IdToken` 等でもマスクされる。
### 前提条件
最小レベル DEBUG。
### 入力
`{ EMAIL: 'user@example.com', authorization: 'Bearer abc', IdToken: 'abc' }`
### 期待結果
3 キーとも `'***'`。

## UT-LOG-009 入れ子オブジェクト・配列内のマスク

- **ID**: UT-LOG-009
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
深い階層・配列内の機微キーもマスクされ、非機微キーは保持される。
### 前提条件
なし。
### 入力
`mask({ a: { token: 't', ok: 1 }, list: [{ email: 'e', n: 2 }] })`
### 期待結果
`{ a: { token: '***', ok: 1 }, list: [{ email: '***', n: 2 }] }`。

## UT-LOG-010 署名付き URL 文字列の ? 以降を削除

- **ID**: UT-LOG-010
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
`X-Amz-Signature` を含む文字列値は `?` 以降が `?***` に置換される（キー名が機微でなくても）。
### 前提条件
なし。
### 入力
`mask({ detail: 'https://example.com/f.txt?X-Amz-Signature=zzz&X-Amz-Date=1' })`
### 期待結果
`{ detail: 'https://example.com/f.txt?***' }`。`zzz` を含まない。

## UT-LOG-011 署名を含まない文字列・非文字列はそのまま

- **ID**: UT-LOG-011
- **観点**: 正常値
- **実行手段**: jest
- **理由**: -

### 概要
`?` を含む通常文字列、数値、真偽値、null、undefined は変更されない。
### 前提条件
なし。
### 入力
`mask('a?b=1')`、`mask(5)`、`mask(true)`、`mask(null)`、`mask(undefined)`
### 期待結果
入力と同じ値。

## UT-LOG-012 マスクは元のオブジェクトを変更しない

- **ID**: UT-LOG-012
- **観点**: 冪等性
- **実行手段**: jest
- **理由**: -

### 概要
呼び出し元の ctx が破壊されない。
### 前提条件
なし。
### 入力
`const o = { token: 't' }; mask(o);`
### 期待結果
`o.token === 't'` のまま。

## UT-LOG-013 stackOf

- **ID**: UT-LOG-013
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
Error のスタックを返し、それ以外は undefined。
### 前提条件
なし。
### 入力
`stackOf(new Error('x'))`、`stackOf('x')`、`stackOf(null)`
### 期待結果
1 件目は文字列（`'Error: x'` を含む）、残りは `undefined`。

## UT-LOG-014 errorNameOf

- **ID**: UT-LOG-014
- **観点**: 出力の正確性
- **実行手段**: jest
- **理由**: -

### 概要
Error の name を返し、それ以外は `'Unknown'`。
### 前提条件
なし。
### 入力
`errorNameOf(new TypeError('x'))`、`errorNameOf({ name: 'Foo' })`、`errorNameOf('x')`
### 期待結果
`'TypeError'`、`'Unknown'`、`'Unknown'`。

## UT-LOG-015 stack など文字列中の「名前=値」の値をマスク

- **ID**: UT-LOG-015
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
例外の stack や文字列値に埋まった `accessKeyId=`、`secretAccessKey=`、`sessionToken=`、`idToken=`、`token=`、`password=`、`Authorization: Bearer` の値が `***` になる（名前は残る）。
### 前提条件
最小レベル DEBUG。
### 入力
`logger.error('x', { event: 'e', stack })`。stack は上記の名前=値をダミー値で複数含む文字列。
### 期待結果
出力の stack に `accessKeyId=***` などが含まれ、ダミー値（`secret-abc`、`session-abc`、`bearer-abc` など）は出力全体に含まれない。名前以外の文面（`Error: failed`）は残る。

## UT-LOG-016 AWS アクセスキー ID（AKIA / ASIA + 16 桁）をマスク

- **ID**: UT-LOG-016
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
文字列中の AKIA / ASIA で始まる 20 文字のキー ID が `***` になる。桁数が足りないものは対象外。
### 前提条件
なし。
### 入力
`mask({ a: 'key AKIAIOSFODNN7EXAMPLE end', b: 'tmp ASIAIOSFODNN7EXAMPLE end', c: 'AKIASHORT' })`
### 期待結果
`a` は `'key *** end'`、`b` は `'tmp *** end'`、`c` は `'AKIASHORT'` のまま。

## UT-LOG-017 JWT（eyJ… の 3 区切り）をマスク

- **ID**: UT-LOG-017
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
`eyJ` で始まりピリオドで 3 区切りの文字列（Cognito のトークン等）が、文中・配列内ともに `***` になる。
### 前提条件
なし。
### 入力
`mask({ detail: 'token is <JWT> here', list: ['<JWT>'] })`（`<JWT>` はダミーの 3 区切り文字列）
### 期待結果
`detail` は `'token is *** here'`、`list` は `['***']`。出力に `eyJ` を含まない。

## UT-LOG-018 message 内の秘密もマスク

- **ID**: UT-LOG-018
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
ctx だけでなく `message` 引数に含まれる秘密も伏せる。
### 前提条件
最小レベル DEBUG。
### 入力
`logger.warn('refresh failed password=pass-abc <AKIAキーID> <JWT>', { event: 'e' })`
### 期待結果
出力の `message` が `'refresh failed password=*** *** ***'`。

## UT-LOG-019 追加キー名のマスク

- **ID**: UT-LOG-019
- **観点**: センシティブデータ
- **実行手段**: jest
- **理由**: -

### 概要
`accessKeyId`、`secretAccessKey`、`sessionToken`、`password` がキー名で伏せられる（大文字小文字は区別しない）。
### 前提条件
最小レベル DEBUG。
### 入力
`{ accessKeyId: 'ak-abc', secretAccessKey: 'sk-abc', sessionToken: 'st-abc', Password: 'pw-abc' }` を ctx に渡す
### 期待結果
4 キーとも `'***'`。元の値が出力文字列に含まれない。
