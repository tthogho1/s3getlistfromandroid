import * as settingsRepository from '@/services/settingsRepository';
import { useSettingsStore } from './settingsStore';

jest.mock('@/services/settingsRepository', () => ({ load: jest.fn(), save: jest.fn() }));

const repoLoad = settingsRepository.load as jest.Mock;
const repoSave = settingsRepository.save as jest.Mock;
const st = () => useSettingsStore.getState();

beforeEach(() => {
  useSettingsStore.setState({ guestBucket: '', userBucket: '', loaded: false });
});
afterEach(() => jest.clearAllMocks());

describe('useSettingsStore', () => {
  it('UT-SSTORE-001 初期状態', () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fresh = require('./settingsStore') as typeof import('./settingsStore');
      const state = fresh.useSettingsStore.getState();
      expect(state.guestBucket).toBe('');
      expect(state.userBucket).toBe('');
      expect(state.loaded).toBe(false);
    });
  });

  it('UT-SSTORE-002 load で保存済みの設定が反映される', async () => {
    repoLoad.mockResolvedValue({ guestBucket: 'guest-bucket', userBucket: 'user-bucket' });
    await st().load();
    expect(st().guestBucket).toBe('guest-bucket');
    expect(st().userBucket).toBe('user-bucket');
    expect(st().loaded).toBe(true);
    expect(repoLoad).toHaveBeenCalledTimes(1);
  });

  it('UT-SSTORE-003 load で未保存（空の設定）でも loaded は true', async () => {
    repoLoad.mockResolvedValue({ guestBucket: '', userBucket: '' });
    await st().load();
    expect(st().guestBucket).toBe('');
    expect(st().userBucket).toBe('');
    expect(st().loaded).toBe(true);
  });

  it('UT-SSTORE-004 load 失敗時は状態を変えない', async () => {
    const err = new Error('x');
    repoLoad.mockRejectedValue(err);
    await expect(st().load()).rejects.toBe(err);
    expect(st().loaded).toBe(false);
    expect(st().guestBucket).toBe('');
    expect(st().userBucket).toBe('');
  });

  it('UT-SSTORE-005 save 成功で永続化し、状態を更新する', async () => {
    repoSave.mockResolvedValue(undefined);
    const input = { guestBucket: 'g-new', userBucket: 'u-new' };
    await st().save(input);
    expect(repoSave).toHaveBeenCalledTimes(1);
    expect(repoSave).toHaveBeenCalledWith(input);
    expect(st().guestBucket).toBe('g-new');
    expect(st().userBucket).toBe('u-new');
  });

  it('UT-SSTORE-006 save 失敗時は状態を変えず再スロー', async () => {
    useSettingsStore.setState({ guestBucket: 'old-g', userBucket: 'old-u' });
    repoSave.mockRejectedValue(new Error('disk'));
    await expect(st().save({ guestBucket: 'new-g', userBucket: 'new-u' })).rejects.toThrow('disk');
    expect(st().guestBucket).toBe('old-g');
    expect(st().userBucket).toBe('old-u');
  });

  it('UT-SSTORE-007 save は loaded を変更しない', async () => {
    repoSave.mockResolvedValue(undefined);
    await st().save({ guestBucket: 'a-bucket', userBucket: '' });
    expect(st().loaded).toBe(false);
    expect(st().guestBucket).toBe('a-bucket');
  });

  it('UT-SSTORE-008 空文字での save（設定の解除）', async () => {
    useSettingsStore.setState({ guestBucket: 'g-bucket' });
    repoSave.mockResolvedValue(undefined);
    await st().save({ guestBucket: '', userBucket: '' });
    expect(st().guestBucket).toBe('');
    expect(st().userBucket).toBe('');
    expect(repoSave).toHaveBeenCalledWith({ guestBucket: '', userBucket: '' });
  });
});
