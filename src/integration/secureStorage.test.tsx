// 結合テスト: トークン保存（TOKEN）。docs/tests/integration/foundation-and-file-list.md
import { SETTINGS_STORAGE_KEY } from '@/config/constants';
import {
  asyncStore,
  fillSettings,
  launchApp,
  loadCore,
  mocks,
  press,
  pressSave,
  secureStore,
} from '@/test/integration';

interface KeyValueStorage {
  setItem(key: string, value: string): Promise<void>;
  getItem(key: string): Promise<string | null>;
  removeItem(key: string): Promise<void>;
  clear(): Promise<void>;
}

const TOKEN_KEY = 'CognitoIdentityServiceProvider.clientId123.user@example.com.idToken';
const ENCODED_KEY = 'amp.CognitoIdentityServiceProvider.clientId123.user_x40_example.com.idToken';
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const jwtLike = (n: number) => Array.from({ length: n }, (_, i) => CHARS.charAt(i % 64)).join('');

/** amplifyConfig を実際に呼び、Amplify に渡されたトークン保存先を取り出す */
function bootStorage(): KeyValueStorage {
  const core = loadCore();
  core.configureAmplify();
  const calls = mocks.setKeyValueStorage.mock.calls;
  return calls[calls.length - 1]?.[0] as KeyValueStorage;
}

const chunkKeys = () => [...secureStore.keys()].filter((k) => /\.__\d+$/.test(k));

describe('TOKEN Amplify 保存先 ↔ SecureStore / AsyncStorage', () => {
  it('IT-TOKEN-001 長い値・特殊文字キーでも、分割して保存し再起動後に復元できる', async () => {
    const value = jwtLike(5000);
    const storage = bootStorage();

    await storage.setItem(TOKEN_KEY, value);

    // SecureStore に実際に書かれたキーは、許可文字だけで amp. 始まり。@ は _xHH_ 形式
    const keys = [...secureStore.keys()];
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) {
      expect(k.startsWith('amp.')).toBe(true);
      expect(k).toMatch(/^[A-Za-z0-9._-]+$/);
    }
    expect(keys).toContain(ENCODED_KEY);

    // 1,800 文字以下に分割され、複数件で保存されている
    const chunks = chunkKeys();
    expect(chunks.length).toBe(Math.ceil(5000 / 1800));
    for (const k of chunks) {
      expect((secureStore.get(k) ?? '').length).toBeLessThanOrEqual(1800);
    }

    // アプリ再起動を模擬（モジュールを作り直し、保存内容は SecureStore に残る）
    const restarted = bootStorage();
    expect(restarted).not.toBe(storage);
    expect(await restarted.getItem(TOKEN_KEY)).toBe(value);

    // 短い値で上書きすると、古い分割片が残らない
    await restarted.setItem(TOKEN_KEY, 'short-value');
    expect(chunkKeys()).toEqual([]);
    expect(await restarted.getItem(TOKEN_KEY)).toBe('short-value');
  });

  it('IT-TOKEN-002 トークンは SecureStore にだけ、バケット設定は AsyncStorage にだけ書かれる', async () => {
    const secret = jwtLike(3000);
    const app = await launchApp();
    const storage = mocks.setKeyValueStorage.mock.calls[0]?.[0] as KeyValueStorage;

    // 1. トークン用キーを保存する
    await storage.setItem(TOKEN_KEY, secret);

    // 2. 設定画面でバケット設定を保存する
    await press(app, 'list-state-settings');
    await app.screen.findByTestId('settings-save');
    await fillSettings(app, { guest: 'bucket-a-test', user: 'bucket-u-test' });
    await pressSave(app);
    await app.screen.findByText('保存しました');

    // 3. トークンは SecureStore だけ。AsyncStorage にはバケット設定のキーしか書かれない
    const asyncWrites = mocks.asyncSetItem.mock.calls as [string, string][];
    expect(asyncWrites.length).toBeGreaterThan(0);
    for (const [k, v] of asyncWrites) {
      expect(k).toBe(SETTINGS_STORAGE_KEY);
      expect(v).not.toContain(secret.slice(0, 50));
    }
    expect([...asyncStore.values()].some((v) => v.includes(secret.slice(0, 50)))).toBe(false);
    expect([...secureStore.values()].some((v) => v.includes(secret.slice(0, 50)))).toBe(true);

    // バケット設定は AsyncStorage だけ
    expect(asyncStore.get(SETTINGS_STORAGE_KEY)).toBe(
      '{"guestBucket":"bucket-a-test","userBucket":"bucket-u-test"}',
    );
    const secureWrites = mocks.secureSet.mock.calls as [string, string][];
    for (const [k, v] of secureWrites) {
      expect(k).not.toBe(SETTINGS_STORAGE_KEY);
      expect(v).not.toContain('bucket-a-test');
    }
    expect([...secureStore.keys()].some((k) => k.includes('s3access'))).toBe(false);
  });

  it('IT-TOKEN-003 removeItem / clear で、本体・分割片・index が SecureStore から消える', async () => {
    const storage = bootStorage();
    const otherKey = 'CognitoIdentityServiceProvider.clientId123.LastAuthUser';
    await storage.setItem(TOKEN_KEY, jwtLike(5000)); // 3 分割
    await storage.setItem(otherKey, 'last-auth-user');
    expect(chunkKeys().length).toBe(3);

    // removeItem: 該当キーの本体・分割片が残らず、index からも外れる
    await storage.removeItem(TOKEN_KEY);
    expect([...secureStore.keys()].filter((k) => k.startsWith(ENCODED_KEY))).toEqual([]);
    expect(secureStore.get('amp.__index') ?? '').not.toContain(ENCODED_KEY);
    expect(await storage.getItem(TOKEN_KEY)).toBeNull();
    // 別のキーは影響を受けない
    expect(await storage.getItem(otherKey)).toBe('last-auth-user');

    // clear: 残りと index も含めてすべて消える
    await storage.setItem(TOKEN_KEY, jwtLike(5000));
    await storage.clear();
    expect([...secureStore.keys()]).toEqual([]);
    expect(await storage.getItem(TOKEN_KEY)).toBeNull();
    expect(await storage.getItem(otherKey)).toBeNull();
  });
});
