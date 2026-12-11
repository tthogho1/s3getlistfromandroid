import { fetchAuthSession } from 'aws-amplify/auth';

import { logger } from '@/utils/logger';
import { getAuthState } from './authService';

jest.mock('aws-amplify/auth', () => ({ fetchAuthSession: jest.fn() }));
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

const sessionMock = fetchAuthSession as jest.Mock;

describe('getAuthState', () => {
  afterEach(() => jest.clearAllMocks());

  it('UT-ASVC-001 ID トークンあり（email あり）→ signedIn', async () => {
    sessionMock.mockResolvedValue({
      tokens: { idToken: { payload: { email: 'user@example.com' } } },
    });
    await expect(getAuthState()).resolves.toEqual({
      status: 'signedIn',
      email: 'user@example.com',
    });
  });

  it('UT-ASVC-002 ID トークンあり（email クレームなし）→ signedIn・email は null', async () => {
    sessionMock.mockResolvedValue({ tokens: { idToken: { payload: {} } } });
    await expect(getAuthState()).resolves.toEqual({ status: 'signedIn', email: null });
  });

  it.each([123, true, ['a@example.com']])(
    'UT-ASVC-003 email クレームが文字列でない → email は null (%j)',
    async (email) => {
      sessionMock.mockResolvedValue({ tokens: { idToken: { payload: { email } } } });
      await expect(getAuthState()).resolves.toEqual({ status: 'signedIn', email: null });
    },
  );

  it.each([
    ['(a) {}', {}],
    ['(b) tokens: {}', { tokens: {} }],
    ['(c) tokens: undefined', { tokens: undefined, identityId: 'x' }],
  ])('UT-ASVC-004 トークンなし（ゲスト）→ guest %s', async (_label, session) => {
    sessionMock.mockResolvedValue(session);
    await expect(getAuthState()).resolves.toEqual({ status: 'guest', email: null });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('UT-ASVC-005 fetchAuthSession が例外 → guest（WARN ログ）', async () => {
    const err = new Error('net');
    err.name = 'NetworkError';
    sessionMock.mockRejectedValue(err);
    await expect(getAuthState()).resolves.toEqual({ status: 'guest', email: null });
    expect(logger.warn).toHaveBeenCalledTimes(1);
    const [, ctx] = (logger.warn as jest.Mock).mock.calls[0] as [string, Record<string, unknown>];
    expect(ctx).toMatchObject({ event: 'auth.restoreFailed', errorCode: 'NetworkError' });
    expect(JSON.stringify(ctx)).not.toMatch(/email|token/i);
  });

  it('UT-ASVC-006 例外が Error でない値', async () => {
    sessionMock.mockRejectedValue('boom');
    await expect(getAuthState()).resolves.toEqual({ status: 'guest', email: null });
    expect(logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ errorCode: 'Unknown' }),
    );
  });
});
