// 一覧の表示形式（要件 F-04-4）

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** 'YYYY/MM/DD HH:mm'（端末のタイムゾーン） */
export function formatDateTime(d: Date): string {
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

const UNITS = ['KB', 'MB', 'GB'] as const;

/** 1024 未満は '{n} B'。以降は 1024 で割り、小数 1 桁（四捨五入）で KB / MB / GB。GB が上限 */
export function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  let value = bytes / 1024;
  let unit = 0;
  // 四捨五入後に 1024.0 になる場合も次の単位へ繰り上げる
  while (unit < UNITS.length - 1 && Math.round(value * 10) / 10 >= 1024) {
    value /= 1024;
    unit += 1;
  }
  return `${(Math.round(value * 10) / 10).toFixed(1)} ${UNITS[unit]}`;
}
