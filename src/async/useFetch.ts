import { untrack } from '@fictjs/runtime';
import { createSignal } from '@fictjs/runtime/advanced';
import { tryOnDestroy } from '../internal/lifecycle';
import { toValue, type MaybeAccessor } from '../internal/value';

export interface UseFetchOptions<T> {
  immediate?: boolean;
  initialData?: T | null;
  fetch?: typeof fetch;
  parse?: (response: Response) => Promise<T>;
  onError?: (error: unknown) => void;
  init?: RequestInit;
}

export interface UseFetchReturn<T> {
  data: () => T | null;
  error: () => unknown;
  isLoading: () => boolean;
  status: () => number | null;
  aborted: () => boolean;
  execute: (init?: RequestInit) => Promise<T | null>;
  abort: () => void;
}

async function defaultParse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }
  return (await response.text()) as T;
}

interface MergedAbortSignal {
  signal: AbortSignal | undefined;
  cleanup: () => void;
}

const FETCH_ABORTED = Symbol('FETCH_ABORTED');

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

function mergeAbortSignals(...signals: Array<AbortSignal | null | undefined>): MergedAbortSignal {
  const activeSignals = signals.filter((signal): signal is AbortSignal => signal != null);
  const empty = {
    signal: undefined,
    cleanup() {}
  };

  if (activeSignals.length === 0) {
    return empty;
  }
  if (activeSignals.length === 1) {
    return {
      signal: activeSignals[0],
      cleanup() {}
    };
  }

  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
    return {
      signal: AbortSignal.any(activeSignals),
      cleanup() {}
    };
  }
  if (typeof AbortController === 'undefined') {
    return {
      signal: activeSignals[0],
      cleanup() {}
    };
  }

  const controller = new AbortController();
  let cleanup = () => {};
  const abort = () => {
    cleanup();
    const abortedSignal = activeSignals.find((signal) => signal.aborted);
    controller.abort(abortedSignal?.reason);
  };

  cleanup = () => {
    for (const signal of activeSignals) {
      signal.removeEventListener('abort', abort);
    }
    cleanup = () => {};
  };

  for (const signal of activeSignals) {
    if (signal.aborted) {
      abort();
      return {
        signal: controller.signal,
        cleanup
      };
    }
    signal.addEventListener('abort', abort, { once: true });
  }

  return {
    signal: controller.signal,
    cleanup
  };
}

/**
 * Fetch helper with loading/error/abort state.
 *
 * @fictReturn { data: 'signal', error: 'signal', isLoading: 'signal', status: 'signal', aborted: 'signal' }
 */
export function useFetch<T = unknown>(
  input: RequestInfo | URL | MaybeAccessor<RequestInfo | URL>,
  options: UseFetchOptions<T> = {}
): UseFetchReturn<T> {
  const data = createSignal<T | null>(options.initialData ?? null);
  const error = createSignal<unknown>(null);
  const isLoading = createSignal(false);
  const status = createSignal<number | null>(null);
  const aborted = createSignal(false);

  const fetcher = options.fetch ?? fetch;
  const parse = options.parse ?? defaultParse<T>;

  let cancelActiveRequest: (() => void) | undefined;
  let disposed = false;

  const abort = () => {
    const cancel = cancelActiveRequest;
    if (!cancel) {
      return;
    }
    cancelActiveRequest = undefined;
    aborted(true);
    isLoading(false);
    cancel();
  };

  const execute = async (init?: RequestInit): Promise<T | null> => {
    if (disposed) {
      return untrack(data);
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    let settleAbort!: () => void;
    const canceled = new Promise<typeof FETCH_ABORTED>((resolve) => {
      settleAbort = () => resolve(FETCH_ABORTED);
    });
    const cancel = () => {
      settleAbort();
      controller?.abort();
    };
    const isCurrent = () => cancelActiveRequest === cancel;

    // An abort listener can synchronously call execute() or dispose the root.
    // Claim the request first so the listener's newer operation always wins.
    const previous = cancelActiveRequest;
    cancelActiveRequest = cancel;
    previous?.();
    if (!isCurrent()) {
      return untrack(data);
    }

    error(null);
    isLoading(true);
    aborted(false);

    let cleanupSignal = () => {};
    let requestSignal: AbortSignal | undefined;
    const handleAbort = () => {
      if (isCurrent()) {
        aborted(true);
        isLoading(false);
      }
      settleAbort();
    };

    try {
      const defaults = options.init;
      const baseSignal = defaults?.signal;
      const callSignal = init?.signal;
      if (!isCurrent()) {
        return untrack(data);
      }
      if (baseSignal?.aborted || callSignal?.aborted) {
        handleAbort();
        return untrack(data);
      }

      const resolvedInput = toValue(input as MaybeAccessor<RequestInfo | URL>);
      if (!isCurrent()) {
        return untrack(data);
      }
      // Passing an init signal to fetch overrides the signal carried by a Request.
      const inputSignal =
        typeof resolvedInput === 'object' && 'signal' in resolvedInput
          ? resolvedInput.signal
          : undefined;
      const merged = mergeAbortSignals(inputSignal, baseSignal, callSignal, controller?.signal);
      cleanupSignal = merged.cleanup;
      requestSignal = merged.signal;
      if (requestSignal?.aborted) {
        handleAbort();
        return untrack(data);
      }
      requestSignal?.addEventListener('abort', handleAbort, { once: true });
      const requestInit = { ...defaults, ...init, signal: requestSignal };
      if (!isCurrent() || requestSignal?.aborted) {
        return untrack(data);
      }

      const response = await Promise.race([fetcher(resolvedInput, requestInit), canceled]);
      if (response === FETCH_ABORTED || !isCurrent() || requestSignal?.aborted) {
        return data();
      }
      status(response.status);
      if (!response.ok) {
        throw new Error(`Fetch failed with status ${response.status}`);
      }

      const parsed = await Promise.race([parse(response), canceled]);
      if (parsed === FETCH_ABORTED || !isCurrent() || requestSignal?.aborted) {
        return data();
      }
      data(parsed);
      return parsed;
    } catch (err) {
      if (!isCurrent()) {
        return untrack(data);
      }

      if (requestSignal?.aborted || isAbortError(err)) {
        aborted(true);
        return untrack(data);
      }

      error(err);
      options.onError?.(err);
      return untrack(data);
    } finally {
      requestSignal?.removeEventListener('abort', handleAbort);
      cleanupSignal();
      if (isCurrent()) {
        cancelActiveRequest = undefined;
        isLoading(false);
      }
    }
  };

  tryOnDestroy(() => {
    disposed = true;
    abort();
  });

  if (options.immediate ?? true) {
    void execute().catch(() => {
      // Immediate execution has no caller to receive lifecycle callback failures.
    });
  }

  return {
    data,
    error,
    isLoading,
    status,
    aborted,
    execute,
    abort
  };
}
