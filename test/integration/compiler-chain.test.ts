import { resolvePackageModuleMetadata } from '@fictjs/compiler/graph-host';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const consumerSource = `
  import { render } from 'fict';
  import { useCounter, usePrevious, useStorage, useTitle, useVirtualList, useMount, useUnmount } from '@fictjs/hooks';

  function App() {
    const { count: n, inc } = useCounter(1);
    const previous = usePrevious(() => n());
    const storage = useStorage('compiler-chain', 10, { window: null });
    const rows = useVirtualList([0, 1, 2, 3], { itemHeight: 10, containerHeight: 20, overscan: 0 });
    const page = useTitle(() => 'item ' + n(), { restoreOnUnmount: true });
    useMount(() => { document.body.dataset.mounted = document.querySelector('button')?.textContent; });
    useUnmount(() => { delete document.body.dataset.mounted; });

    return (
      <section>
        <button onClick={() => { inc(); storage.set(20); rows.scrollTo(2); }}>{n}</button>
        <span>{previous ?? '-'}</span>
        <i>{storage.value}</i>
        <b>{rows.scrollTop}:{rows.list[0].data}:{rows.totalHeight}</b>
        <em>{page.title}</em>
      </section>
    );
  }

  export function mount(element: HTMLElement) {
    return render(() => <App />, element);
  }
`;

const tempRoots: string[] = [];
function createConsumer(source = consumerSource) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'fict-hooks-consumer-')));
  tempRoots.push(root);
  const modules = path.join(root, 'node_modules');
  const pkg = path.join(modules, '@fictjs/hooks');
  mkdirSync(pkg, { recursive: true });
  copyFileSync('package.json', path.join(pkg, 'package.json'));
  cpSync('dist', path.join(pkg, 'dist'), { recursive: true });
  for (const name of ['fict', '@fictjs/runtime']) {
    symlinkSync(
      realpathSync(path.join('node_modules', name)),
      path.join(modules, name),
      'junction'
    );
  }
  const entry = path.join(root, 'App.tsx');
  writeFileSync(entry, source);
  return { root, entry };
}

function compileConsumer(root: string, entry: string) {
  execFileSync(process.execPath, ['test/fixtures/build-consumer.mjs', entry]);
  const { mount }: { mount: (host: HTMLElement) => () => void } = createRequire(import.meta.url)(
    path.join(root, 'dist/app.mjs')
  );
  return mount;
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('compiler chain integration', () => {
  it('selects the audited schema 3 mapping at a package boundary', () => {
    const { entry } = createConsumer();
    const metadata = resolvePackageModuleMetadata('@fictjs/hooks', entry);
    expect(metadata?.version).toBe(3);
    expect(metadata?.hooks?.useCounter?.objectProps?.count).toBe('signal');
    expect(metadata?.hooks?.usePermission?.objectProps?.query).toBe('reader');
    expect(metadata?.hooks?.useWebSocket?.objectProps?.open).toBe('reader');

    rmSync(
      path.join(path.dirname(entry), 'node_modules/@fictjs/hooks/dist/index.fict.meta.v3.json')
    );
    expect(resolvePackageModuleMetadata('@fictjs/hooks', entry)).toBeUndefined();
  });

  it('keeps text bindings live through a hook re-export and a separate component', async () => {
    const { root, entry } = createConsumer(`
      import { render } from 'fict';
      import { Counter } from './Counter';
      export function mount(element: HTMLElement) {
        return render(() => <Counter />, element);
      }
    `);
    writeFileSync(
      path.join(root, 'hooks.ts'),
      "export { useCounter as useScore, usePrevious } from '@fictjs/hooks';"
    );
    writeFileSync(
      path.join(root, 'Counter.tsx'),
      `
        import { untrack } from 'fict';
        import { useScore, usePrevious } from './hooks';
        export function Counter() {
          const { count: score, inc } = useScore(0);
          const start = untrack(() => score());
          const previous = usePrevious(() => score());
          return <button onClick={() => inc()}
            textContent={start + ':' + score() + ':' + (previous() ?? '-')} />;
        }
      `
    );
    const mount = compileConsumer(root, entry);
    const el = document.createElement('div');
    document.body.append(el);
    const dispose = mount(el);
    try {
      const button = el.querySelector('button')!;
      expect(button.textContent).toBe('0:0:-');
      button.click();
      await Promise.resolve();
      expect(button.textContent).toBe('0:1:0');
      button.click();
      await Promise.resolve();
      expect(button.textContent).toBe('0:2:1');
    } finally {
      dispose();
      el.remove();
    }
    expect(el.childNodes).toHaveLength(0);
  });

  it('updates the compiled DOM across the built package boundary and releases its owner', async () => {
    const { root, entry } = createConsumer();
    const mount = compileConsumer(root, entry);
    const el = document.createElement('div');
    document.body.append(el);
    document.title = 'before';
    const dispose = mount(el);
    try {
      const read = () =>
        Array.from(el.querySelectorAll('button,span,i,b,em'), (e) => e.textContent);
      expect(read()).toEqual(['1', '-', '10', '0:0:40', 'item 1']);
      expect(document.body.dataset.mounted).toBe('1');
      el.querySelector('button')!.click();
      await Promise.resolve();
      expect(read()).toEqual(['2', '1', '20', '20:2:40', 'item 2']);
      expect(document.title).toBe('item 2');
      el.querySelector('button')!.click();
      await Promise.resolve();
      expect(read()).toEqual(['3', '2', '20', '20:2:40', 'item 3']);
    } finally {
      dispose();
      el.remove();
    }
    expect(document.body.dataset.mounted).toBeUndefined();
    expect(document.title).toBe('before');
  });
});
