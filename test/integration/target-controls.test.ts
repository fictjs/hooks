import { createEffect, createRoot } from '@fictjs/runtime';
import { createSignal } from '@fictjs/runtime/advanced';
import { describe, expect, it, vi } from 'vitest';
import {
  useFocusWithin,
  useHover,
  useIntersectionObserver,
  useMutationObserver,
  useResizeObserver,
  useScroll,
  useSize
} from '../../src';

describe('imperative DOM controls', () => {
  it.each(
    Object.entries({ useSize, useIntersectionObserver, useResizeObserver, useMutationObserver })
  )('a later stop survives a call to %s.start inside an effect', async (_name, useObserver) => {
    const root = createRoot(() => {
      const observer = useObserver(document.createElement('div'));
      createEffect(() => observer.start());
      return observer;
    });
    try {
      expect(root.value.active()).toBe(true);
      root.value.stop();
      await Promise.resolve();
      expect(root.value.active()).toBe(false);
    } finally {
      root.dispose();
    }
  });

  it.each([
    ['useSize.refresh', (target: () => Element) => useSize(target).refresh],
    ['useSize.update', (target: () => Element) => useSize(target).update],
    ['useScroll.refresh', (target: () => Element) => useScroll({ target }).refresh],
    ['useHover.refresh', (target: () => Element) => useHover(target).refresh],
    ['useFocusWithin.refresh', (target: () => Element) => useFocusWithin(target).refresh],
    ['useMutationObserver.refresh', (target: () => Element) => useMutationObserver(target).refresh]
  ] as const)('%s leaves target tracking to the hook', async (_name, getControl) => {
    const target = createSignal<Element>(document.createElement('div'));
    const read = vi.fn(() => target());
    const run = vi.fn();
    const root = createRoot(() => {
      const control = getControl(read);
      createEffect(() => {
        run();
        control();
      });
    });
    try {
      await Promise.resolve();
      read.mockClear();
      target(document.createElement('div'));
      await Promise.resolve();
      expect(read).toHaveBeenCalled();
      expect(run).toHaveBeenCalledTimes(1);
    } finally {
      root.dispose();
    }
  });
});
