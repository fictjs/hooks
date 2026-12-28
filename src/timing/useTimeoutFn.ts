import { untrack } from '@fictjs/runtime';
import { createSignal } from '@fictjs/runtime/advanced';
import { tryOnDestroy } from '../internal/lifecycle';
import { toValue, type MaybeAccessor } from '../internal/value';

export interface UseTimeoutFnControls {
  run: () => void;
  cancel: () => void;
  flush: () => void;
  pending: () => boolean;
}

/**
 * Schedule a callback with timeout controls.
 *
 * @fictReturn { pending: 'signal' }
 */
export function useTimeoutFn(
  callback: () => void,
  delay: number | MaybeAccessor<number>
): UseTimeoutFnControls {
  const pending = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let disposed = false;

  const cancelTimer = () => {
    const id = ++generation;
    const currentTimer = timer;
    timer = undefined;
    pending(false);
    if (currentTimer !== undefined) {
      clearTimeout(currentTimer);
    }
    return id;
  };

  const cancel = () => {
    if (!disposed) {
      cancelTimer();
    }
  };

  const run = () => {
    if (disposed) {
      return;
    }
    // Delay accessors can synchronously cancel or restart this timer.
    const currentGeneration = cancelTimer();
    if (currentGeneration !== generation) {
      return;
    }
    const wait = Math.max(0, toValue(delay as MaybeAccessor<number>));
    if (currentGeneration !== generation) {
      return;
    }

    pending(true);
    if (currentGeneration !== generation) {
      return;
    }
    let nextTimer: ReturnType<typeof setTimeout>;
    try {
      nextTimer = setTimeout(() => {
        if (disposed || currentGeneration !== generation) {
          return;
        }
        timer = undefined;
        pending(false);
        if (!disposed) {
          callback();
        }
      }, wait);
    } catch (error) {
      if (currentGeneration === generation) {
        timer = undefined;
        pending(false);
      }
      throw error;
    }
    if (currentGeneration !== generation) {
      try {
        clearTimeout(nextTimer);
      } catch {
        // A reentrant control took ownership. Release this stale handle best-effort.
      }
      return;
    }
    if (untrack(pending)) {
      timer = nextTimer;
    }
  };

  const flush = () => {
    if (disposed || !untrack(pending)) {
      return;
    }
    cancel();
    if (!disposed) {
      callback();
    }
  };

  tryOnDestroy(() => {
    disposed = true;
    cancelTimer();
  });
  run();

  return {
    run,
    cancel,
    flush,
    pending
  };
}
