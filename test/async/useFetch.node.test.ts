// @vitest-environment node

import { createRoot } from '@fictjs/runtime';
import { describe, expect, it, vi } from 'vitest';
import { useFetch } from '../../src/async/useFetch';

describe('Request inputs', () => {
  it('respects a pre-aborted Request with the native fetch implementation', async () => {
    const request = new Request('data:text/plain,stale', { signal: AbortSignal.abort() });
    const root = createRoot(() => useFetch<string>(request, { immediate: false }));
    try {
      await expect(root.value.execute()).resolves.toBeNull();
      expect(root.value.aborted()).toBe(true);
      expect(root.value.status()).toBeNull();
      expect(root.value.error()).toBeNull();
    } finally {
      root.dispose();
    }
  });

  it('combines the current Request signal with the hook and execute signals', async () => {
    const owner = new AbortController();
    const hook = new AbortController();
    const execution = new AbortController();
    let request = new Request('https://example.com', { signal: owner.signal });
    const fetcher = vi.fn<typeof fetch>(async () => new Response('current'));
    const root = createRoot(() =>
      useFetch<string>(() => request, {
        immediate: false,
        init: { signal: hook.signal },
        fetch: fetcher
      })
    );
    try {
      const first = root.value.execute({ signal: execution.signal });
      owner.abort('replaced');
      expect(fetcher.mock.calls[0]![1]!.signal!.aborted).toBe(true);
      expect(hook.signal.aborted).toBe(false);
      expect(execution.signal.aborted).toBe(false);
      await expect(first).resolves.toBeNull();
      expect(root.value.aborted()).toBe(true);
      request = new Request('https://example.com/next');
      await expect(root.value.execute()).resolves.toBe('current');
      expect(root.value.aborted()).toBe(false);
    } finally {
      root.dispose();
    }
  });
});
