import { createEffect, createRoot } from '@fictjs/runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDebounceFn, useIntervalFn, useRafFn, useTimeoutFn } from '../../src';

describe('timer controls inside effects', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(Object.entries({ useIntervalFn, useTimeoutFn }))(
    '%s stays canceled after an effect starts it',
    async (_name, useTimer) => {
      vi.useFakeTimers();
      const root = createRoot(() => {
        const timer = useTimer(() => {}, 100);
        createEffect(() => timer.run());
        return timer;
      });
      try {
        root.value.cancel();
        await Promise.resolve();
        expect(root.value.pending()).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        root.dispose();
      }
    }
  );

  it.each(Object.entries({ useTimeoutFn, useDebounceFn }))(
    '%s.flush does not subscribe the effect to future work',
    async (_name, useTimer) => {
      vi.useFakeTimers();
      const callback = vi.fn<() => void>();
      const root = createRoot(() => {
        const timer = useTimer(callback, 100);
        timer.cancel();
        createEffect(() => timer.flush());
        return timer;
      });
      try {
        root.value.run();
        await Promise.resolve();
        expect(callback).not.toHaveBeenCalled();
        vi.advanceTimersByTime(100);
        expect(callback).toHaveBeenCalledTimes(1);
      } finally {
        root.dispose();
      }
    }
  );

  it('a stopped frame loop stays stopped after an effect starts it', async () => {
    const requestAnimationFrame = vi.fn(() => 1);
    const window = { requestAnimationFrame, cancelAnimationFrame: vi.fn() } as unknown as Window;
    const root = createRoot(() => {
      const loop = useRafFn(() => {}, { window, immediate: false });
      createEffect(() => loop.start());
      return loop;
    });
    try {
      root.value.stop();
      await Promise.resolve();
      expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
      expect(root.value.active()).toBe(false);
    } finally {
      root.dispose();
    }
  });
});
