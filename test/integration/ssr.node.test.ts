// @vitest-environment node

import { renderToString } from '@fictjs/ssr';
import { jsx } from 'fict/jsx-runtime';
import { describe, expect, it, vi } from 'vitest';
import { useMount, useSize, useStorage, useTitle, useUnmount } from '../../src';

describe('Fict server rendering', () => {
  it('uses the first title read without evaluating an SSR getter twice', () => {
    let reads = 0;
    const html = renderToString(() => {
      const page = useTitle(() => 'Page ' + ++reads);
      return jsx('h1', { children: page.title() });
    });
    expect(html).toBe('<h1>Page 1</h1>');
    expect(reads).toBe(1);
  });

  it('uses per-render fallback state and disposes the mounted root before returning', () => {
    const cleanup = vi.fn();
    const mount = vi.fn(() => cleanup);
    const unmount = vi.fn();

    const renderPage = (title: string) =>
      renderToString(() => {
        useMount(mount);
        useUnmount(unmount);
        const page = useTitle(title);
        const size = useSize(null, { initialWidth: 320 });
        const stored = useStorage('page', title);
        return jsx('p', { children: [page.title(), '/', size.width(), '/', stored.value()] });
      });

    expect(renderPage('first')).toBe('<p>first/320/first</p>');
    expect(mount).toHaveBeenCalledTimes(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(unmount).toHaveBeenCalledTimes(1);

    expect(renderPage('second')).toBe('<p>second/320/second</p>');
    expect(mount).toHaveBeenCalledTimes(2);
    expect(cleanup).toHaveBeenCalledTimes(2);
    expect(unmount).toHaveBeenCalledTimes(2);
  });
});
