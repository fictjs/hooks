# usePrevious

## Purpose

Expose the previous value of a reactive source.

## API

```ts
function usePrevious<T>(value: T | (() => T)): () => T | undefined;
```

## Notes

- First read is `undefined`.
- A plain input supplies one value. To observe changes from another hook in compiled code,
  pass a getter such as `usePrevious(() => counter.count())`. Passing `counter.count`
  directly can capture the value at setup.
