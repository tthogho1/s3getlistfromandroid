import { formatDateTime, formatSize } from './format';

describe('formatDateTime', () => {
  it('UT-FMT-001 日時のゼロ埋め（月・日・時・分が 1 桁）', () => {
    expect(formatDateTime(new Date(2026, 0, 2, 3, 4))).toBe('2026/01/02 03:04');
  });

  it('UT-FMT-002 日時の 2 桁値', () => {
    expect(formatDateTime(new Date(2026, 11, 31, 23, 59))).toBe('2026/12/31 23:59');
  });

  it('UT-FMT-003 日時の 0 時 0 分', () => {
    expect(formatDateTime(new Date(2026, 5, 15, 0, 0))).toBe('2026/06/15 00:00');
  });

  it('UT-FMT-004 日時のうるう日', () => {
    expect(formatDateTime(new Date(2028, 1, 29, 12, 30))).toBe('2028/02/29 12:30');
  });

  it('UT-FMT-005 日時の年またぎ', () => {
    const d = new Date(new Date(2026, 11, 31, 23, 59, 59, 999).getTime() + 1);
    expect(formatDateTime(d)).toBe('2027/01/01 00:00');
  });
});

describe('formatSize', () => {
  it('UT-FMT-006 サイズ 0 バイト', () => {
    expect(formatSize(0)).toBe('0 B');
  });

  it('UT-FMT-007 サイズ 1 バイト', () => {
    expect(formatSize(1)).toBe('1 B');
  });

  it('UT-FMT-008 サイズ 1023 バイト（KB 未満の上限）', () => {
    expect(formatSize(1023)).toBe('1023 B');
  });

  it('UT-FMT-009 サイズ 1024 バイト（KB の下限）', () => {
    expect(formatSize(1024)).toBe('1.0 KB');
  });

  it('UT-FMT-010 サイズの小数 1 桁表示', () => {
    expect(formatSize(1536)).toBe('1.5 KB');
  });

  it('UT-FMT-011 サイズの四捨五入', () => {
    expect(formatSize(1126)).toBe('1.1 KB');
    expect(formatSize(1075)).toBe('1.0 KB');
  });

  it('UT-FMT-012 サイズ 1 MB 未満の最大値での繰り上がり', () => {
    expect(formatSize(1048575)).toBe('1.0 MB');
  });

  it('UT-FMT-013 サイズ 1 MB ちょうど', () => {
    expect(formatSize(1048576)).toBe('1.0 MB');
  });

  it('UT-FMT-014 サイズ 6 MB（E2E 用の中サイズ相当）', () => {
    expect(formatSize(6 * 1024 * 1024)).toBe('6.0 MB');
  });

  it('UT-FMT-015 サイズ 1 GB への繰り上がり', () => {
    expect(formatSize(1073741823)).toBe('1.0 GB');
    expect(formatSize(1073741824)).toBe('1.0 GB');
  });

  it('UT-FMT-016 サイズ 1024 GB 以上も GB で表す', () => {
    expect(formatSize(1024 * 1024 * 1024 * 1024)).toBe('1024.0 GB');
    expect(formatSize(5 * 1024 * 1024 * 1024 * 1024)).toBe('5120.0 GB');
  });
});
