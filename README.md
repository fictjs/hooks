# @fictjs/hooks

[![Node CI](https://github.com/fictjs/hooks/actions/workflows/nodejs.yml/badge.svg)](https://github.com/fictjs/hooks/actions/workflows/nodejs.yml)
[![npm](https://img.shields.io/npm/v/@fictjs/hooks.svg)](https://www.npmjs.com/package/@fictjs/hooks)
![license](https://img.shields.io/npm/l/@fictjs/hooks)

Official hooks package for Fict.

`@fictjs/hooks` provides official, production-ready hooks built for Fict signal/lifecycle semantics.

## Highlights

- 39 official hooks across lifecycle, event, timing, state, browser, storage, observer, async and clipboard
- SSR-safe browser hooks with injectable globals (`window`, `document`, `navigator`) for non-browser/test environments
- Root-only public entry (`@fictjs/hooks`) with ESM tree shaking support
- Published Fict metadata for reactive hook results across package boundaries
- Strong type and coverage gates (`lint`, `typecheck`, `test:types`, `test:coverage`, `build`, `verify:metadata`, `test:attw`)

## Install

Install the hooks and their runtime peer in your Fict application.

```bash
npm add @fictjs/hooks @fictjs/runtime
# or
yarn add @fictjs/hooks @fictjs/runtime
# or
pnpm add @fictjs/hooks @fictjs/runtime
```

## Requirements

- Runtime consumers: Node.js >= 18
- Repository development/build/test: Node.js `^22.18.0 || >=24.11.0` (the supported range of the build toolchain)
- Release publishing: Node.js 24.11 or newer
- Peer dependency: `@fictjs/runtime@^0.40.0`

## Quick Start

In a Fict 0.40 application, keep `fict`, the build plugin and the runtime on the same 0.40 release line. With the Fict Vite or Webpack plugin enabled, mount this component into an element with `id="app"`.

```tsx
import { render } from 'fict';
import { useCounter, usePrevious } from '@fictjs/hooks';

function CounterExample() {
  const { count, inc } = useCounter(0);
  const previous = usePrevious(() => count());

  return (
    <button
      onClick={() => inc()}
      textContent={`Count ${count()} | Previous ${previous() ?? 'none'}`}
    />
  );
}

render(() => <CounterExample />, document.getElementById('app')!);
```

The first click displays `Count 1 | Previous 0`. When a hook needs a live input, pass a getter
such as `() => count()`. Passing `counter.count` directly can give the receiving hook only
the value read during setup.

This button contains only text. Binding `textContent` lets Fict update one DOM property
and can keep the general child renderer out of a small client bundle. Use JSX children
when the button also contains elements such as icons.

## Import Policy

- Only import from `@fictjs/hooks`; deep imports are unsupported
- Tree shaking is supported through ESM exports and `"sideEffects": false`

## Fict Metadata

Fict 0.40 recognizes reactive properties on hook results, including destructured aliases.
In JavaScript JSX the plugin can unwrap `counter.count` automatically. In TSX, call accessors
explicitly so TypeScript sees a renderable value. Both forms below track the same signal.

```tsx
import type { FictNode } from 'fict';

export function Readouts(): FictNode {
  const counter = useCounter();
  const { count: current } = counter;
  return (
    <span>
      {counter.count()} / {current()}
    </span>
  );
}
```

Outside compiled components, use the explicit calls above as well. Pass individual members
to other components. Forwarding a whole object that contains accessors can trigger `FICT-H002` in strict builds.

When strict compilation reports `FICT-R006` for an indirect read through a helper or
a re-export, move the read into JSX or a `$memo` computation to keep it live. For a
one-time snapshot, use `untrack(() => counter.count())` from `fict`.

Both ESM and CommonJS builds expose the same hook metadata. The package maps its root entry
to `dist/index.fict.meta.v3.json` via `fict.exportsV3`. The schema distinguishes signals and
memos from methods such as `usePermission().query` that callers must invoke explicitly.
The build also publishes schema 2 (`fict.exportsV2`) and schema 1 (`fict.metadata`).
Run `pnpm verify:metadata` after `pnpm build` to check the mappings and packed files.

## Runtime Semantics

- Hooks follow Fict top-level hook rules (`useX` in component/hook top-level scope)
- Actions such as `inc()`, `toggle()` and `refresh()` take their internal state as a snapshot.
  Read the signal explicitly in your effect to subscribe to it.
- Effects/listeners/timers are auto-cleaned on root dispose
- Browser hooks are SSR-safe and provide unsupported fallbacks
- Browser globals can be injected with options like `window`, `document`, or `navigator` when needed

## Hook Docs

All hook docs are versioned with each release under [`docs/hooks`](https://github.com/fictjs/hooks/tree/v0.31.0/docs/hooks).

- Lifecycle: [`useMount`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useMount.md), [`useUnmount`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useUnmount.md)
- Event: [`useEventListener`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useEventListener.md), [`useClickOutside`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useClickOutside.md), [`useHover`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useHover.md), [`useFocusWithin`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useFocusWithin.md), [`useKeyPress`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useKeyPress.md)
- Timing: [`useDebounceFn`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useDebounceFn.md), [`useThrottleFn`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useThrottleFn.md), [`useTimeoutFn`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useTimeoutFn.md), [`useIntervalFn`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useIntervalFn.md), [`useRafFn`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useRafFn.md)
- State: [`useToggle`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useToggle.md), [`useCounter`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useCounter.md), [`usePrevious`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/usePrevious.md), [`useVirtualList`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useVirtualList.md)
- Browser: [`useScroll`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useScroll.md), [`useWindowScroll`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useWindowScroll.md), [`useWindowSize`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useWindowSize.md), [`useTitle`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useTitle.md), [`useFullscreen`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useFullscreen.md), [`usePermission`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/usePermission.md), [`useGeolocation`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useGeolocation.md), [`useIdle`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useIdle.md), [`useSize`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useSize.md), [`useWebSocket`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useWebSocket.md), [`useMediaQuery`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useMediaQuery.md), [`useDocumentVisibility`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useDocumentVisibility.md), [`useNetwork`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useNetwork.md)
- Storage: [`useStorage`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useStorage.md), [`useLocalStorage`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useLocalStorage.md), [`useSessionStorage`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useSessionStorage.md)
- Observer: [`useIntersectionObserver`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useIntersectionObserver.md), [`useResizeObserver`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useResizeObserver.md), [`useMutationObserver`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useMutationObserver.md)
- Async: [`useAsyncState`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useAsyncState.md), [`useFetch`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useFetch.md), [`useRequest`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useRequest.md)
- Clipboard: [`useClipboard`](https://github.com/fictjs/hooks/blob/v0.31.0/docs/hooks/useClipboard.md)

## Demo Website

Run interactive hook demos:

```bash
pnpm demo:dev
```

Build static demo site:

```bash
pnpm demo:build
```

## Release Process

Prepare the package version and all versioned documentation links before creating a tag.

```bash
pnpm release:prepare 0.31.0
```

Review the resulting `package.json` and `README.md`, then run `pnpm prepublishOnly`. Commit and
push the release candidate, and wait for Node CI to pass on that exact commit before creating and
pushing its matching `v<version>` tag. Rerunning a workflow for an older tag does not include newer
fix commits.

## Quality Gates

Before publish, these checks must pass:

1. `pnpm audit:dev`
2. `pnpm lint`
3. `pnpm format:check`
4. `pnpm typecheck`
5. `pnpm test:types`
6. `pnpm test:types:ts53`
7. `pnpm test:coverage`
8. `pnpm build`
9. `pnpm verify:size`
10. `pnpm lint:dist`
11. `pnpm verify:metadata`
12. `pnpm test:attw`

`prepublishOnly` already enforces this pipeline.

## License

[MIT](./LICENSE)
