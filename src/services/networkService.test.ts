import NetInfo from '@react-native-community/netinfo';

import { isConnected } from './networkService';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { fetch: jest.fn() },
}));

const fetchMock = NetInfo.fetch as jest.Mock;

describe('isConnected', () => {
  afterEach(() => jest.clearAllMocks());

  it('UT-NET-001 接続中', async () => {
    fetchMock.mockResolvedValue({ isConnected: true });
    await expect(isConnected()).resolves.toBe(true);
  });

  it('UT-NET-002 未接続', async () => {
    fetchMock.mockResolvedValue({ isConnected: false });
    await expect(isConnected()).resolves.toBe(false);
  });

  it('UT-NET-003 判定不能（isConnected が null）', async () => {
    fetchMock.mockResolvedValue({ isConnected: null });
    await expect(isConnected()).resolves.toBeNull();
  });

  it('UT-NET-004 NetInfo が例外 → null', async () => {
    fetchMock.mockRejectedValue(new Error('fail'));
    await expect(isConnected()).resolves.toBeNull();
  });
});
