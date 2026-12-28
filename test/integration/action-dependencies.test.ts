import { createEffect, createRoot } from '@fictjs/runtime';
import { createSignal } from '@fictjs/runtime/advanced';
import { describe, expect, it, vi } from 'vitest';
import { useCounter, useRequest, useStorage, useToggle } from '../../src';

describe('imperative hook actions inside effects', () => {
  it.each(['inc', 'dec'] as const)(
    'tracks the delta, not the counter read by %s',
    async (action) => {
      const delta = createSignal(1);
      const root = createRoot(() => {
        const counter = useCounter();
        const run = vi.fn(() => {
          const step = delta();
          // Bound a feedback loop even if the action accidentally subscribes to count.
          if (run.mock.calls.length <= 2) counter[action](step);
        });
        createEffect(run);
        return { counter, run };
      });
      try {
        const { counter, run } = root.value;
        await Promise.resolve();
        expect(run).toHaveBeenCalledTimes(1);
        counter.set(10);
        await Promise.resolve();
        expect(run).toHaveBeenCalledTimes(1);
        delta(2);
        await Promise.resolve();
        expect(run).toHaveBeenCalledTimes(2);
        expect(counter.count()).toBe(action === 'inc' ? 12 : 8);
      } finally {
        root.dispose();
      }
    }
  );

  it('does not subscribe toggle callers to the flag they flip', async () => {
    const run = vi.fn();
    const root = createRoot(() => {
      const flag = useToggle();
      createEffect(() => {
        run();
        if (run.mock.calls.length === 1) flag.toggle();
      });
      return flag;
    });
    try {
      await Promise.resolve();
      expect(root.value.value()).toBe(true);
      root.value.setFalse();
      await Promise.resolve();
      expect(run).toHaveBeenCalledTimes(1);
    } finally {
      root.dispose();
    }
  });

  it('tracks explicit updater reads but not previous storage or request values', async () => {
    const delta = createSignal(1);
    const root = createRoot(() => {
      const storage = useStorage('effect', 0, { window: null });
      const request = useRequest(async () => 0, { manual: true });
      const update = vi.fn((previous = 0) => previous + delta());
      createEffect(() => {
        if (update.mock.calls.length < 4) {
          storage.set(update);
          request.mutate(update);
        }
      });
      return { storage, request, update };
    });
    try {
      const { storage, request, update } = root.value;
      await Promise.resolve();
      expect(update).toHaveBeenCalledTimes(2);
      storage.value(4);
      request.mutate(8);
      await Promise.resolve();
      expect(update).toHaveBeenCalledTimes(2);
      delta(2);
      await Promise.resolve();
      expect(storage.value()).toBe(6);
      expect(request.data()).toBe(10);
    } finally {
      root.dispose();
    }
  });

  it('does not subscribe an empty refresh to later data changes', async () => {
    const run = vi.fn();
    const root = createRoot(() => {
      const request = useRequest(async () => 0, { manual: true });
      createEffect(() => {
        run();
        void request.refresh();
      });
      return request;
    });
    try {
      root.value.mutate(1);
      await Promise.resolve();
      expect(run).toHaveBeenCalledTimes(1);
    } finally {
      root.dispose();
    }
  });

  it('takes a snapshot of request parameters when refreshing', async () => {
    const service = vi.fn(async (n: number) => n);
    const run = vi.fn();
    const root = createRoot(() => {
      const request = useRequest(service, { manual: true, defaultParams: [2] });
      createEffect(() => {
        run();
        if (run.mock.calls.length === 1) void request.refresh();
      });
      return request;
    });
    try {
      await root.value.runAsync(3);
      expect(service.mock.calls).toEqual([[2], [3]]);
      expect(run).toHaveBeenCalledTimes(1);
    } finally {
      root.dispose();
    }
  });
});
