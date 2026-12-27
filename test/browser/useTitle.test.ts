import { createRoot } from '@fictjs/runtime';
import { createSignal } from '@fictjs/runtime/advanced';
import { describe, expect, it, vi } from 'vitest';
import { useTitle } from '../../src/browser/useTitle';

describe('useTitle', () => {
  it('sets document title from string input', () => {
    document.title = 'before';

    const { value: state } = createRoot(() => useTitle('Fict Hooks'));

    expect(document.title).toBe('Fict Hooks');
    expect(state.title()).toBe('Fict Hooks');
  });

  it('reacts to accessor updates', async () => {
    document.title = 'before';
    const source = createSignal('initial');

    const { value: state } = createRoot(() => useTitle(() => source()));

    expect(document.title).toBe('initial');
    source('next');
    await Promise.resolve();

    expect(document.title).toBe('next');
    expect(state.title()).toBe('next');
  });

  it('updates document title when returned signal is written', () => {
    document.title = 'before';

    const { value: state } = createRoot(() => useTitle('initial'));

    (state.title as (next: string) => void)('manual');

    expect(document.title).toBe('manual');
    expect(state.title()).toBe('manual');
  });

  it('restores previous title on dispose when enabled', () => {
    document.title = 'original';

    const { dispose } = createRoot(() =>
      useTitle('temp', {
        restoreOnUnmount: true
      })
    );

    expect(document.title).toBe('temp');
    dispose();
    expect(document.title).toBe('original');
  });

  it('captures the injected title once and restores it after reactive changes', async () => {
    let current = 'original';
    const read = vi.fn(() => current);
    const injected = {
      get title() {
        return read();
      },
      set title(value: string) {
        current = value;
      }
    } as Document;
    const source = createSignal('first');
    const root = createRoot(() => useTitle(source, { document: injected, restoreOnUnmount: true }));
    source('second');
    await Promise.resolve();
    expect(current).toBe('second');
    root.dispose();
    source('late');
    await Promise.resolve();
    expect(current).toBe('original');
    expect(read).toHaveBeenCalledOnce();
  });

  it('works without document reference', () => {
    const { value: state } = createRoot(() =>
      useTitle('server-side', {
        document: null
      })
    );

    expect(state.title()).toBe('server-side');
  });
});
