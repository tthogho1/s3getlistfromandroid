// 画面に表示する文言（詳細設計 5-3）。画面とストアは ID で参照する。

export const MESSAGES = {
  'MSG-I01': 'ダウンロードに保存しました: {fileName}',
  'MSG-I02': '保存しました',
  'MSG-I03': 'ファイルがありません',
  'MSG-I04': 'ログインしました',
  'MSG-I05': 'ログアウトしました',
  'MSG-W01': 'ログインをキャンセルしました',
  'MSG-W02': 'ログインの有効期限が切れました。ゲストとして表示します',
  'MSG-E01': 'ネットワークに接続できません',
  'MSG-E02': 'バケット名を設定してください',
  'MSG-E03': 'この操作は許可されていません。バケット名が正しいか確認してください',
  'MSG-E04': 'バケットが見つかりません',
  'MSG-E05': 'ファイルが見つかりません',
  'MSG-E06': '端末の空き容量が不足しています',
  'MSG-E07': 'ストレージへの書き込みが許可されていません',
  'MSG-E08': 'ログインに失敗しました',
  'MSG-E09': '設定を保存できませんでした',
  'MSG-E10': 'この端末ではダウンロードに対応していません',
  'MSG-E99': 'エラーが発生しました（{code}）',
  'MSG-V01': 'バケット名を入力してください',
  'MSG-V02': '3〜63 文字で入力してください',
  'MSG-V03': '英小文字・数字・「.」「-」のみ使用できます',
  'MSG-V04': '先頭と末尾は英小文字か数字にし、「..」は使用できません',
  'MSG-V05': 'IP アドレス形式は使用できません',
  'MSG-L01': 'バケット設定へ',
  'MSG-L02': '再試行',
  'MSG-L03': 'アップロード（完了 {done} / 全 {total} 件）',
  'MSG-L04': 'AWS 側で用意されたバケット名を入力してください。リージョン: {region}',
  'MSG-L05': 'バージョン {version} ({build})',
  'MSG-L06': '設定が不足しています（{name}）',
} as const;

export type MessageId = keyof typeof MESSAGES;

/** メッセージ ID の文言に、{name} 形式のプレースホルダーを埋め込む */
export function msg(id: MessageId, params: Record<string, string | number> = {}): string {
  return MESSAGES[id].replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in params ? String(params[key]) : whole,
  );
}

// 画面上の固定ラベル（メッセージ一覧の対象外の UI ラベル）
export const LABELS = {
  appTitle: 's3access',
  badgeGuest: 'ゲスト',
  badgeSignedIn: 'ログイン中',
  menu: 'メニュー',
  up: '上のフォルダへ',
  menuSettings: 'バケット設定',
  settingsTitle: 'バケット設定',
  guestBucket: 'ゲスト用バケット名',
  userBucket: 'ログインユーザー用バケット名',
  save: '保存',
  fatalTitle: 'エラーが発生しました',
  reload: '再読み込み',
} as const;
