import { untrack } from '@fictjs/runtime';
import { createSignal } from '@fictjs/runtime/advanced';
import { tryOnDestroy } from '../internal/lifecycle';
import { toValue, type MaybeAccessor } from '../internal/value';

export interface UseIntervalFnControls {
  run: () => void;
  cancel: () => void;
  flush: () => void;
  pending: () => boolean;
}

/**
 * Create a managed interval with pause and resume controls.
 *
 * @fictReturn { pending: 'signal' }
 */
export function useIntervalFn(
  callback: () => void,
  interval: number | MaybeAccessor<number>
): UseIntervalFnControls {
  const pending = createSignal(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let generation = 0;
  let disposed = false;

  const cancelTimer = () => {
    const id = ++generation;
    const currentTimer = timer;
    timer = undefined;
    pending(false);
    if (currentTimer !== undefined) {
      clearInterval(currentTimer);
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
    const wait = Math.max(0, toValue(interval as MaybeAccessor<number>));
    if (currentGeneration !== generation) {
      return;
    }
    pending(true);
    if (currentGeneration !== generation) {
      return;
    }
    let nextTimer: ReturnType<typeof setInterval>;
    try {
      nextTimer = setInterval(() => {
        if (!disposed && currentGeneration === generation) {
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
        clearInterval(nextTimer);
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
