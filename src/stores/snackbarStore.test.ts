import { useSnackbarStore } from './snackbarStore';

const s = () => useSnackbarStore.getState();

beforeEach(() => {
  useSnackbarStore.setState({ current: null, queue: [] });
});

describe('useSnackbarStore', () => {
  it('UT-SNK-001 初期状態', () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fresh = require('./snackbarStore') as typeof import('./snackbarStore');
      expect(fresh.useSnackbarStore.getState().current).toBeNull();
      expect(fresh.useSnackbarStore.getState().queue).toEqual([]);
    });
  });

  it('UT-SNK-002 表示中でなければ show は current に設定', () => {
    s().show({ text: 'msg1' });
    expect(s().current).toEqual({ text: 'msg1' });
    expect(s().queue).toEqual([]);
  });

  it('UT-SNK-003 表示中の show は queue に積む', () => {
    s().show({ text: 'msg1' });
    s().show({ text: 'msg2' });
    expect(s().current).toEqual({ text: 'msg1' });
    expect(s().queue).toEqual([{ text: 'msg2' }]);
  });

  it('UT-SNK-004 複数の通知は FIFO で表示される', () => {
    s().show({ text: 'msg1' });
    s().show({ text: 'msg2' });
    s().show({ text: 'msg3' });
    s().dismiss();
    expect(s().current).toEqual({ text: 'msg2' });
    expect(s().queue).toEqual([{ text: 'msg3' }]);
    s().dismiss();
    expect(s().current).toEqual({ text: 'msg3' });
    expect(s().queue).toEqual([]);
    s().dismiss();
    expect(s().current).toBeNull();
    expect(s().queue).toEqual([]);
  });

  it('UT-SNK-005 キューが空のときの dismiss', () => {
    useSnackbarStore.setState({ current: { text: 'msg1' }, queue: [] });
    s().dismiss();
    expect(s().current).toBeNull();
    expect(s().queue).toEqual([]);

    useSnackbarStore.setState({ current: null, queue: [] });
    expect(() => s().dismiss()).not.toThrow();
    expect(s().current).toBeNull();
    expect(s().queue).toEqual([]);
  });

  it('UT-SNK-006 同じ内容の通知も別々に積む', () => {
    s().show({ text: 'same' });
    s().show({ text: 'same' });
    expect(s().current?.text).toBe('same');
    expect(s().queue).toHaveLength(1);
    s().dismiss();
    expect(s().current?.text).toBe('same');
  });

  it('UT-SNK-007 dismiss 後に show すると即座に current になる', () => {
    s().show({ text: 'msg1' });
    s().dismiss();
    expect(s().current).toBeNull();
    s().show({ text: 'msg2' });
    expect(s().current).toEqual({ text: 'msg2' });
    expect(s().queue).toEqual([]);
  });
});
