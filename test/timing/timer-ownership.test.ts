import { createRoot } from '@fictjs/runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useIntervalFn, useTimeoutFn } from '../../src';

describe.each([
  ['setTimeout', useTimeoutFn],
  ['setInterval', useIntervalFn]
] as const)('%s ownership', (schedule, useTimer) => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each(['run', 'cancel'] as const)('honors a nested %s while reading the delay', (action) => {
    vi.useFakeTimers();
    const delay = vi.fn(() => 100);
    const callback = vi.fn();
    const root = createRoot(() => useTimer(callback, delay));
    try {
      delay.mockImplementationOnce(() => {
        root.value[action]();
        return 10;
      });
      root.value.run();
      expect(root.value.pending()).toBe(action === 'run');
      expect(vi.getTimerCount()).toBe(action === 'run' ? 1 : 0);
      vi.advanceTimersByTime(99);
      expect(callback).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(callback).toHaveBeenCalledTimes(action === 'run' ? 1 : 0);
    } finally {
      root.dispose();
    }
    expect(vi.getTimerCount()).toBe(0);
  });

  it('releases a timer returned after cancellation during scheduling', () => {
    vi.useFakeTimers();
    const root = createRoot(() => useTimer(() => {}, 100));
    const original = globalThis[schedule];
    vi.spyOn(globalThis, schedule).mockImplementationOnce(() => {
      const handle = original(() => {}, 100);
      root.value.cancel();
      return handle;
    });
    root.value.run();
    root.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});
