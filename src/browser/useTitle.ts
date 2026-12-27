import { createEffect, onCleanup } from '@fictjs/runtime';
import { createSignal } from '@fictjs/runtime/advanced';
import { defaultDocument } from '../internal/env';
import { toValue, type MaybeAccessor } from '../internal/value';

export interface UseTitleOptions {
  document?: Document | null;
  restoreOnUnmount?: boolean;
}

export interface UseTitleReturn {
  title: () => string;
}

/**
 * Reactive document title helper.
 *
 * @fictReturn { title: 'signal' }
 */
export function useTitle(
  value: string | MaybeAccessor<string>,
  options: UseTitleOptions = {}
): UseTitleReturn {
  const documentRef = options.document === undefined ? defaultDocument : options.document;
  const initialTitle = documentRef?.title ?? '';
  const titleSignal = createSignal(documentRef ? initialTitle : toValue(value));

  const setTitle = (nextTitle: string) => {
    titleSignal(nextTitle);
    if (documentRef) {
      documentRef.title = nextTitle;
    }
  };

  const title = function title(nextTitle?: string) {
    if (arguments.length === 0) {
      return titleSignal();
    }
    setTitle(nextTitle ?? '');
  } as typeof titleSignal;

  createEffect(() => {
    const nextTitle = toValue(value as MaybeAccessor<string>);
    setTitle(nextTitle);
  });

  if (options.restoreOnUnmount) {
    onCleanup(() => {
      if (documentRef) {
        documentRef.title = initialTitle;
      }
    });
  }

  return { title };
}
