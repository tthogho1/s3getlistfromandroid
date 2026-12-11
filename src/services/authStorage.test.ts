/* eslint-disable @typescript-eslint/no-require-imports -- モジュールを毎回読み直すため require を使う */
import type * as AuthStorageModule from './authStorage';

// expo-secure-store のフェイク（メモリ上の Map）。実装は beforeEach で差し込む。
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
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

const OPTS = { keychainAccessible: 'AFTER_FIRST_UNLOCK' };
const INDEX = 'amp.__index';

interface Hooks {
  onGet?: (key: string) => Error | undefined;
  onSet?: (key: string) => Error | undefined;
  onDelete?: (key: string) => Error | undefined;
}

const store = new Map<string, string>();
let hooks: Hooks = {};
let authStorage: typeof AuthStorageModule.authStorage;
let encodeKey: typeof AuthStorageModule.encodeKey;
let secure: { getItemAsync: jest.Mock; setItemAsync: jest.Mock; deleteItemAsync: jest.Mock };
let logger: { warn: jest.Mock; error: jest.Mock };

const tick = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

beforeEach(() => {
  jest.resetModules();
  store.clear();
  hooks = {};
  secure = require('expo-secure-store');
  logger = require('@/utils/logger').logger;
  ({ authStorage, encodeKey } = require('./authStorage') as typeof AuthStorageModule);

  secure.getItemAsync.mockImplementation(async (k: string) => {
    await tick();
    const err = hooks.onGet?.(k);
    if (err) throw err;
    return store.get(k) ?? null;
  });
  secure.setItemAsync.mockImplementation(async (k: string, v: string) => {
    await tick();
    const err = hooks.onSet?.(k);
    if (err) throw err;
    store.set(k, v);
  });
  secure.deleteItemAsync.mockImplementation(async (k: string) => {
    await tick();
    const err = hooks.onDelete?.(k);
    if (err) throw err;
    store.delete(k);
  });
});

afterEach(() => jest.clearAllMocks());

const indexOf = (): string[] => JSON.parse(store.get(INDEX) ?? '[]') as string[];
const keysOf = () => [...store.keys()].sort();

describe('encodeKey', () => {
  it('UT-ASTG-001 キー変換（許可文字はそのまま）', () => {
    expect(encodeKey('Abc.xyz-09_k')).toBe('amp.Abc.xyz-09_k');
  });

  it('UT-ASTG-002 キー変換（許可されない文字を _xHH_ にする）', () => {
    expect(encodeKey('a:b')).toBe('amp.a_x3a_b');
    expect(encodeKey('a@b')).toBe('amp.a_x40_b');
    expect(encodeKey('a b')).toBe('amp.a_x20_b');
    expect(encodeKey('a/b')).toBe('amp.a_x2f_b');
  });

  it('UT-ASTG-003 キー変換（マルチバイト文字）', () => {
    expect(encodeKey('あ')).toBe('amp._x3042_');
    expect(encodeKey('')).toBe('amp.');
  });
});

describe('authStorage.setItem / getItem', () => {
  it('UT-ASTG-004 短い値はそのまま保存', async () => {
    await authStorage.setItem('k', 'value1');
    expect(store.get('amp.k')).toBe('value1');
    expect(keysOf()).toEqual([INDEX, 'amp.k']);
    expect(indexOf()).toEqual(['amp.k']);
    await expect(authStorage.getItem('k')).resolves.toBe('value1');
    expect(secure.setItemAsync).toHaveBeenCalledWith('amp.k', 'value1', OPTS);
  });

  it('UT-ASTG-005 1,800 文字ちょうどは分割しない', async () => {
    const v = 'a'.repeat(1800);
    await authStorage.setItem('k', v);
    expect(store.get('amp.k')).toBe(v);
    expect(store.has('amp.k.__0')).toBe(false);
    await expect(authStorage.getItem('k')).resolves.toBe(v);
  });

  it('UT-ASTG-006 1,801 文字は 2 断片に分割', async () => {
    const v = 'a'.repeat(1800) + 'b';
    await authStorage.setItem('k', v);
    expect(store.get('amp.k')).toBe('__chunks:2');
    expect(store.get('amp.k.__0')).toHaveLength(1800);
    expect(store.get('amp.k.__1')).toBe('b');
    await expect(authStorage.getItem('k')).resolves.toBe(v);
  });

  it('UT-ASTG-007 断片数の境界（3,600 / 3,601 文字）', async () => {
    const v1 = 'a'.repeat(3600);
    const v2 = 'a'.repeat(3601);
    await authStorage.setItem('k1', v1);
    await authStorage.setItem('k2', v2);
    expect(store.get('amp.k1')).toBe('__chunks:2');
    expect(store.has('amp.k1.__2')).toBe(false);
    expect(store.get('amp.k2')).toBe('__chunks:3');
    expect(store.get('amp.k2.__2')).toHaveLength(1);
    await expect(authStorage.getItem('k1')).resolves.toBe(v1);
    await expect(authStorage.getItem('k2')).resolves.toBe(v2);
  });

  it('UT-ASTG-008 断片の連結順序と内容の保全', async () => {
    const v = Array.from(
      { length: 1000 },
      (_, i) => `${String(i).padStart(4, '0')}${i % 2 ? 'あ' : '😀'}`,
    ).join('');
    expect(v.length).toBeGreaterThanOrEqual(5000);
    await authStorage.setItem('k', v);
    await expect(authStorage.getItem('k')).resolves.toBe(v);
  });

  it('UT-ASTG-009 空文字の保存と取得', async () => {
    await authStorage.setItem('k', '');
    await expect(authStorage.getItem('k')).resolves.toBe('');
  });

  it('UT-ASTG-010 存在しないキーの取得', async () => {
    await expect(authStorage.getItem('none')).resolves.toBeNull();
  });

  it('UT-ASTG-011 断片が欠けている場合は null と WARN', async () => {
    store.set('amp.k', '__chunks:3');
    store.set('amp.k.__0', 'a');
    store.set('amp.k.__2', 'c');
    await expect(authStorage.getItem('k')).resolves.toBeNull();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'secureStorage.chunkMissing' }),
    );
  });

  it.each(['__chunks:abc', '__chunks:0', '__chunks:-1', '__chunks:1.5'])(
    'UT-ASTG-012 不正な断片数ヘッダは通常値として扱う (%s)',
    async (head) => {
      store.set('amp.k', head);
      await expect(authStorage.getItem('k')).resolves.toBe(head);
    },
  );

  it('UT-ASTG-013 上書き（長い値 → 短い値）で古い断片が残らない', async () => {
    await authStorage.setItem('k', 'a'.repeat(5000));
    await authStorage.setItem('k', 'short');
    expect(store.get('amp.k')).toBe('short');
    expect(keysOf().filter((k) => k.startsWith('amp.k.__'))).toEqual([]);
    await expect(authStorage.getItem('k')).resolves.toBe('short');
  });

  it('UT-ASTG-014 上書き（短い値 → 長い値）', async () => {
    await authStorage.setItem('k', 'short');
    await authStorage.setItem('k', 'b'.repeat(2000));
    expect(store.get('amp.k')).toBe('__chunks:2');
    await expect(authStorage.getItem('k')).resolves.toBe('b'.repeat(2000));
    expect(indexOf().filter((k) => k === 'amp.k')).toHaveLength(1);
  });

  it('UT-ASTG-015 同じキーの再保存でインデックスが重複しない', async () => {
    await authStorage.setItem('k', 'v');
    await authStorage.setItem('k', 'v');
    await authStorage.setItem('k', 'v');
    expect(indexOf()).toEqual(['amp.k']);
    await expect(authStorage.getItem('k')).resolves.toBe('v');
  });

  it('UT-ASTG-016 並行して複数キーを保存してもインデックスの項目を失わない', async () => {
    await Promise.all([
      authStorage.setItem('a', '1'),
      authStorage.setItem('b', '2'),
      authStorage.setItem('c', '3'),
    ]);
    expect(indexOf().sort()).toEqual(['amp.a', 'amp.b', 'amp.c']);
    await expect(authStorage.getItem('a')).resolves.toBe('1');
    await expect(authStorage.getItem('b')).resolves.toBe('2');
    await expect(authStorage.getItem('c')).resolves.toBe('3');
  });

  it('UT-ASTG-017 保存の順序（インデックス登録が本体書き込みより先）', async () => {
    await authStorage.setItem('k', 'a'.repeat(1801));
    expect(secure.setItemAsync.mock.calls.map((c) => c[0])).toEqual([
      INDEX,
      'amp.k.__0',
      'amp.k.__1',
      'amp.k',
    ]);
  });

  it('UT-ASTG-018 断片の書き込みに失敗したら書きかけを削除して再スロー', async () => {
    const value = 'S3CRET'.repeat(667);
    hooks.onSet = (k) => (k === 'amp.k.__1' ? new Error('disk') : undefined);
    await expect(authStorage.setItem('k', value)).rejects.toThrow('disk');
    expect(store.has('amp.k')).toBe(false);
    expect(store.has('amp.k.__0')).toBe(false);
    expect(store.has('amp.k.__1')).toBe(false);
    expect(indexOf()).toContain('amp.k');
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'secureStorage.setFailed', errorCode: 'Error' }),
    );
    expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain('S3CRET');
  });

  it('UT-ASTG-019 掃除の失敗は元の例外を優先する', async () => {
    let writeFailed = false;
    hooks.onSet = (k) => {
      if (k === 'amp.k.__1') {
        writeFailed = true;
        return new Error('write');
      }
      return undefined;
    };
    hooks.onDelete = () => (writeFailed ? new Error('cleanup') : undefined);
    await expect(authStorage.setItem('k', 'a'.repeat(4000))).rejects.toThrow('write');
  });

  it('UT-ASTG-020 インデックス更新失敗時は本体を書かない', async () => {
    hooks.onSet = (k) => (k === INDEX ? new Error('index') : undefined);
    await expect(authStorage.setItem('k', 'v')).rejects.toThrow('index');
    expect(store.has('amp.k')).toBe(false);
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'secureStorage.setFailed' }),
    );
    hooks.onSet = undefined;
    await expect(authStorage.setItem('k2', 'v2')).resolves.toBeUndefined();
    await expect(authStorage.getItem('k2')).resolves.toBe('v2');
  });

  it('UT-ASTG-021 getItem の読み出し失敗はログして再スロー', async () => {
    hooks.onGet = () => new Error('read');
    await expect(authStorage.getItem('k')).rejects.toThrow('read');
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'secureStorage.getFailed' }),
    );
  });
});

describe('authStorage.removeItem', () => {
  it('UT-ASTG-022 removeItem（単一値）', async () => {
    await authStorage.setItem('a', '1');
    await authStorage.setItem('b', '2');
    await authStorage.removeItem('a');
    await expect(authStorage.getItem('a')).resolves.toBeNull();
    await expect(authStorage.getItem('b')).resolves.toBe('2');
    expect(indexOf()).toEqual(['amp.b']);
  });

  it('UT-ASTG-023 removeItem（分割値）はすべての断片を削除', async () => {
    await authStorage.setItem('k', 'a'.repeat(5000));
    await authStorage.removeItem('k');
    expect(keysOf().filter((k) => k.startsWith('amp.k'))).toEqual([]);
  });

  it('UT-ASTG-024 removeItem は本体が無く断片だけ残った場合も消す', async () => {
    store.set('amp.k.__0', 'a');
    store.set('amp.k.__1', 'b');
    store.set(INDEX, JSON.stringify(['amp.k']));
    await authStorage.removeItem('k');
    expect(store.has('amp.k.__0')).toBe(false);
    expect(store.has('amp.k.__1')).toBe(false);
  });

  it('UT-ASTG-025 存在しないキーの removeItem', async () => {
    await authStorage.setItem('a', '1');
    const writes = () => secure.setItemAsync.mock.calls.filter((c) => c[0] === INDEX).length;
    const before = writes();
    await expect(authStorage.removeItem('none')).resolves.toBeUndefined();
    await expect(authStorage.removeItem('none')).resolves.toBeUndefined();
    expect(indexOf()).toEqual(['amp.a']);
    expect(writes()).toBe(before);
  });

  it('UT-ASTG-026 removeItem の失敗はログして再スロー', async () => {
    store.set('amp.k', 'v');
    hooks.onDelete = () => new Error('del');
    await expect(authStorage.removeItem('k')).rejects.toThrow('del');
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'secureStorage.removeFailed' }),
    );
  });
});

describe('authStorage.clear', () => {
  it('UT-ASTG-027 clear はインデックス上のすべてのキーと断片を削除', async () => {
    await authStorage.setItem('a', '1');
    await authStorage.setItem('b', 'x'.repeat(4000));
    await authStorage.clear();
    expect(keysOf()).toEqual([]);
    await expect(authStorage.getItem('a')).resolves.toBeNull();
    await expect(authStorage.getItem('b')).resolves.toBeNull();
  });

  it('UT-ASTG-028 中断で残った断片も clear で回収できる', async () => {
    store.set(INDEX, JSON.stringify(['amp.k']));
    store.set('amp.k.__0', 'a');
    await authStorage.clear();
    expect(keysOf()).toEqual([]);
  });

  it.each([
    ['(a) インデックスなし', undefined],
    ['(b) JSON でない', 'not json'],
    ['(c) 配列でない', '{"a":1}'],
    ['(d) 文字列以外の要素を含む', '["amp.k", 5, null]'],
  ])('UT-ASTG-029 インデックスが無い・壊れている場合の clear %s', async (_l, raw) => {
    if (raw !== undefined) store.set(INDEX, raw);
    store.set('amp.k', 'v');
    await expect(authStorage.clear()).resolves.toBeUndefined();
    expect(store.has(INDEX)).toBe(false);
    if (raw === '["amp.k", 5, null]') expect(store.has('amp.k')).toBe(false);
  });

  it('UT-ASTG-030 clear の失敗はログして再スロー', async () => {
    hooks.onGet = () => new Error('idx');
    await expect(authStorage.clear()).rejects.toThrow('idx');
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ event: 'secureStorage.clearFailed' }),
    );
  });
});
