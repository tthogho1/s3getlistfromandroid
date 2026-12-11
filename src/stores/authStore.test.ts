import * as authService from '@/services/authService';
import { useAuthStore } from './authStore';

jest.mock('@/services/authService', () => ({ getAuthState: jest.fn() }));

const getAuthState = authService.getAuthState as jest.Mock;
const st = () => useAuthStore.getState();

beforeEach(() => {
  useAuthStore.setState({ status: 'initializing', email: null });
});
afterEach(() => jest.clearAllMocks());

describe('useAuthStore', () => {
  it('UT-ASTORE-001 初期状態', () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fresh = require('./authStore') as typeof import('./authStore');
      expect(fresh.useAuthStore.getState().status).toBe('initializing');
      expect(fresh.useAuthStore.getState().email).toBeNull();
    });
  });

  it('UT-ASTORE-002 トークンあり → signedIn と email', async () => {
    getAuthState.mockResolvedValue({ status: 'signedIn', email: 'user@example.com' });
    await st().initialize();
    expect(st().status).toBe('signedIn');
    expect(st().email).toBe('user@example.com');
  });

  it('UT-ASTORE-003 トークンなし → guest', async () => {
    getAuthState.mockResolvedValue({ status: 'guest', email: null });
    await st().initialize();
    expect(st().status).toBe('guest');
    expect(st().email).toBeNull();
  });

  it('UT-ASTORE-004 email が null の signedIn', async () => {
    getAuthState.mockResolvedValue({ status: 'signedIn', email: null });
    await st().initialize();
    expect(st().status).toBe('signedIn');
    expect(st().email).toBeNull();
  });

  it('UT-ASTORE-005 initialize は 1 回の呼び出しで getAuthState を 1 回だけ呼ぶ', async () => {
    getAuthState.mockResolvedValue({ status: 'guest', email: null });
    await st().initialize();
    expect(getAuthState).toHaveBeenCalledTimes(1);
  });

  it('UT-ASTORE-006 initialize の完了前は initializing のまま', async () => {
    let resolve!: (v: { status: string; email: string | null }) => void;
    getAuthState.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const p = st().initialize();
    expect(st().status).toBe('initializing');
    resolve({ status: 'signedIn', email: 'user@example.com' });
    await p;
    expect(st().status).toBe('signedIn');
  });

  it('UT-ASTORE-007 再度の initialize で状態が更新される', async () => {
    getAuthState
      .mockResolvedValueOnce({ status: 'signedIn', email: 'user@example.com' })
      .mockResolvedValueOnce({ status: 'guest', email: null });
    await st().initialize();
    await st().initialize();
    expect(st().status).toBe('guest');
    expect(st().email).toBeNull();
  });

  it('UT-ASTORE-008 getAuthState が reject した場合は状態を変えない', async () => {
    const err = new Error('x');
    getAuthState.mockRejectedValue(err);
    await expect(st().initialize()).rejects.toBe(err);
    expect(st().status).toBe('initializing');
    expect(st().email).toBeNull();
  });
});
