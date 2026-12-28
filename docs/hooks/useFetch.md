# useFetch

## Purpose

Lightweight fetch hook with loading/error/data state and abort control.

## API

```ts
function useFetch<T = unknown>(
  input: RequestInfo | URL | (() => RequestInfo | URL),
  options?: {
    immediate?: boolean;
    initialData?: T | null;
    fetch?: typeof fetch;
    parse?: (response: Response) => Promise<T>;
    onError?: (error: unknown) => void;
    init?: RequestInit;
  }
): {
  data: () => T | null;
  error: () => unknown;
  isLoading: () => boolean;
  status: () => number | null;
  aborted: () => boolean;
  execute: (init?: RequestInit) => Promise<T | null>;
  abort: () => void;
};
```

## Notes

- The hook combines an input `Request.signal`, `options.init.signal` and the signal passed
  to `execute(init)`. Aborting any of them or calling `abort()` cancels the active request.
- A new `execute()` cancels the previous request. If an abort listener starts a newer
  request, only that latest call proceeds. Disposing the root cancels any pending fetch
  or parse and prevents further requests.
