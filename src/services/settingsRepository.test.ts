import AsyncStorage from '@react-native-async-storage/async-storage';

import { logger } from '@/utils/logger';
import { load, save } from './settingsRepository';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));
jest.mock('@/utils/logger', () => ({
  ...jest.requireActual('@/utils/logger'),
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    critical: jest.fn(),
  },
}));

const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;
const KEY = 's3access.settings.v1';
const EMPTY = { guestBucket: '', userBucket: '' };

afterEach(() => jest.clearAllMocks());

describe('load', () => {
  it('UT-SREPO-001 未保存の場合は空の設定', async () => {
    getItem.mockResolvedValue(null);
    await expect(load()).resolves.toEqual(EMPTY);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('UT-SREPO-002 保存済みの正しい設定を読み込む', async () => {
    getItem.mockResolvedValue('{"guestBucket":"guest-bucket","userBucket":"user-bucket"}');
    await expect(load()).resolves.toEqual({
      guestBucket: 'guest-bucket',
      userBucket: 'user-bucket',
    });
    expect(getItem).toHaveBeenCalledTimes(1);
    expect(getItem).toHaveBeenCalledWith(KEY);
  });

  it.each([
    ['(a) guestBucket のみ空', '{"guestBucket":"","userBucket":"user-bucket"}'],
    ['(b) userBucket のみ空', '{"guestBucket":"guest-bucket","userBucket":""}'],
    ['(c) 両方空', '{"guestBucket":"","userBucket":""}'],
  ])('UT-SREPO-003 片方が空の設定は許可 %s', async (_l, json) => {
    getItem.mockResolvedValue(json);
    await expect(load()).resolves.toEqual(JSON.parse(json));
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('UT-SREPO-004 JSON として読めない → 空の設定と WARN', async () => {
    getItem.mockResolvedValue('{not json');
    await expect(load()).resolves.toEqual(EMPTY);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'settings.invalid' }),
    );
  });

  it.each(['null', '123', '"text"', 'true'])(
    'UT-SREPO-005 JSON だがオブジェクトでない → 空の設定と WARN (%s)',
    async (raw) => {
      getItem.mockResolvedValue(raw);
      await expect(load()).resolves.toEqual(EMPTY);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ event: 'settings.invalid' }),
      );
    },
  );

  it.each([
    '{"guestBucket":1,"userBucket":"abc"}',
    '{"guestBucket":"abc"}',
    '{"guestBucket":null,"userBucket":"abc"}',
    '["abc","def"]',
    '{}',
  ])('UT-SREPO-006 型が違う / キーが欠けている → 空の設定と WARN (%s)', async (raw) => {
    getItem.mockResolvedValue(raw);
    await expect(load()).resolves.toEqual(EMPTY);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'settings.invalid' }),
    );
  });

  it.each([
    '{"guestBucket":"Bad_Name","userBucket":"user-bucket"}',
    '{"guestBucket":"guest-bucket","userBucket":"ab"}',
    '{"guestBucket":"192.168.0.1","userBucket":"user-bucket"}',
  ])('UT-SREPO-007 命名規則に違反する値（改ざん）→ 空の設定と WARN (%s)', async (raw) => {
    getItem.mockResolvedValue(raw);
    await expect(load()).resolves.toEqual(EMPTY);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'settings.invalid' }),
    );
  });

  it('UT-SREPO-008 前後に空白を含む値は不正', async () => {
    getItem.mockResolvedValue('{"guestBucket":" guest-bucket","userBucket":""}');
    await expect(load()).resolves.toEqual(EMPTY);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'settings.invalid' }),
    );
  });

  it('UT-SREPO-009 余分なキーは無視する', async () => {
    getItem.mockResolvedValue('{"guestBucket":"abc","userBucket":"def","extra":1}');
    const r = await load();
    expect(r).toEqual({ guestBucket: 'abc', userBucket: 'def' });
    expect(r).not.toHaveProperty('extra');
  });

  it('UT-SREPO-010 読み込み失敗 → 空の設定と ERROR（例外は投げない）', async () => {
    const err = new Error('x');
    err.name = 'StorageError';
    getItem.mockRejectedValue(err);
    await expect(load()).resolves.toEqual(EMPTY);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'settings.loadFailed', errorCode: 'StorageError' }),
    );
  });

  it('UT-SREPO-011 load の戻り値を変更しても次回に影響しない', async () => {
    getItem.mockResolvedValue(null);
    const a = await load();
    a.guestBucket = 'x';
    const b = await load();
    expect(b).toEqual(EMPTY);
    expect(a).not.toBe(b);
  });
});

describe('save', () => {
  it('UT-SREPO-012 save が正しいキーと JSON で書き込む', async () => {
    setItem.mockResolvedValue(undefined);
    await expect(
      save({ guestBucket: 'guest-bucket', userBucket: 'user-bucket' }),
    ).resolves.toBeUndefined();
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith(
      KEY,
      '{"guestBucket":"guest-bucket","userBucket":"user-bucket"}',
    );
  });

  it('UT-SREPO-013 save は余分なプロパティを書き込まない', async () => {
    setItem.mockResolvedValue(undefined);
    await save({ guestBucket: 'a', userBucket: 'b', loaded: true } as never);
    const json = setItem.mock.calls[0][1] as string;
    expect(json).not.toContain('loaded');
  });

  it('UT-SREPO-014 save の失敗は ERROR ログを出して再スロー', async () => {
    const err = new Error('quota');
    err.name = 'QuotaError';
    setItem.mockRejectedValue(err);
    await expect(save({ guestBucket: 'a', userBucket: 'b' })).rejects.toBe(err);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'settings.saveFailed', errorCode: 'QuotaError' }),
    );
  });

  it('UT-SREPO-015 save → load の往復', async () => {
    const map = new Map<string, string>();
    setItem.mockImplementation(async (k: string, v: string) => {
      map.set(k, v);
    });
    getItem.mockImplementation(async (k: string) => map.get(k) ?? null);
    await save({ guestBucket: 'guest-bucket', userBucket: '' });
    await expect(load()).resolves.toEqual({ guestBucket: 'guest-bucket', userBucket: '' });
  });
});
