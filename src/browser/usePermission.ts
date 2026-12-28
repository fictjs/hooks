import { createEffect } from '@fictjs/runtime';
import { createSignal } from '@fictjs/runtime/advanced';
import { defaultNavigator } from '../internal/env';
import { tryOnDestroy } from '../internal/lifecycle';
import { toValue, type MaybeAccessor } from '../internal/value';

interface PermissionNavigator {
  permissions?: {
    query: (permissionDesc: PermissionDescriptor) => Promise<PermissionStatus>;
  };
}

export type PermissionInput = PermissionDescriptor | string;

export interface UsePermissionOptions {
  navigator?: PermissionNavigator | null;
  initialState?: PermissionState;
  immediate?: boolean;
}

export interface UsePermissionReturn {
  state: () => PermissionState;
  isSupported: () => boolean;
  query: () => Promise<PermissionStatus | null>;
}

const permissionDescriptorKeys = [
  'name',
  'allowWithoutGesture',
  'allowWithoutSanitization',
  'deviceId',
  'panTiltZoom',
  'requestedOrigin',
  'sysex',
  'type',
  'userVisibleOnly'
] as const;

interface PermissionSnapshot {
  descriptor: PermissionDescriptor;
  values: Map<string, unknown>;
}

function snapshotPermission(input: PermissionInput): PermissionSnapshot {
  const descriptor = typeof input === 'string' ? { name: input as PermissionName } : input;
  // Keep the original descriptor for the browser, but compare the values observed
  // at query time. Both references can otherwise expose the same updated getters.
  const keys = new Set([...permissionDescriptorKeys, ...Object.keys(descriptor)]);
  const values = new Map<string, unknown>();
  for (const key of keys) {
    values.set(key, Reflect.get(descriptor, key));
  }
  return { descriptor, values };
}

function isSamePermission(a: PermissionSnapshot, b: PermissionSnapshot): boolean {
  if (a.values.size !== b.values.size) return false;
  for (const [key, value] of a.values) {
    if (!b.values.has(key) || !Object.is(value, b.values.get(key))) return false;
  }
  return true;
}

/**
 * Reactive Permissions API helper.
 *
 * @fictReturn { state: 'signal', isSupported: 'signal' }
 */
export function usePermission(
  permission: PermissionInput | MaybeAccessor<PermissionInput>,
  options: UsePermissionOptions = {}
): UsePermissionReturn {
  const navigatorRef =
    options.navigator === undefined
      ? (defaultNavigator as PermissionNavigator | undefined)
      : options.navigator;
  const initialState = options.initialState ?? 'prompt';
  const isSupported = createSignal<boolean>(!!navigatorRef?.permissions?.query);
  const state = createSignal<PermissionState>(initialState);

  const readPermission = () =>
    snapshotPermission(toValue(permission as MaybeAccessor<PermissionInput>));
  const activePermission: { current?: PermissionSnapshot } = {};
  let cleanup = () => {};
  let queryId = 0;
  let disposed = false;

  const syncPermission = () => {
    const nextPermission = readPermission();
    const changed =
      !activePermission.current || !isSamePermission(activePermission.current, nextPermission);
    if (changed) {
      queryId += 1;
      cleanup();
      activePermission.current = nextPermission;
      state(initialState);
    }
    return { permission: nextPermission, changed };
  };

  const bindStatus = (nextStatus: PermissionStatus, statusPermission: PermissionSnapshot) => {
    cleanup();
    state(nextStatus.state);

    const onChange = () => {
      if (disposed) {
        return;
      }

      const matchesCurrentPermission = isSamePermission(statusPermission, readPermission());
      if (!disposed && matchesCurrentPermission) {
        state(nextStatus.state);
      }
    };

    nextStatus.addEventListener('change', onChange as EventListener);
    cleanup = () => {
      nextStatus.removeEventListener('change', onChange as EventListener);
      cleanup = () => {};
    };
  };

  const queryPermission = async (
    currentPermission: PermissionSnapshot
  ): Promise<PermissionStatus | null> => {
    if (disposed) {
      return null;
    }

    if (!navigatorRef?.permissions?.query) {
      isSupported(false);
      return null;
    }

    const currentQueryId = ++queryId;

    isSupported(true);

    try {
      const nextStatus = await navigatorRef.permissions.query(currentPermission.descriptor);
      if (disposed || currentQueryId !== queryId) {
        return null;
      }
      bindStatus(nextStatus, currentPermission);
      return nextStatus;
    } catch {
      if (currentQueryId === queryId) {
        state(initialState);
      }
      return null;
    }
  };

  const query = (): Promise<PermissionStatus | null> => {
    if (disposed) {
      return Promise.resolve(null);
    }
    const current = syncPermission();
    return queryPermission(current.permission);
  };

  createEffect(() => {
    const current = syncPermission();
    if (current.changed && (options.immediate ?? true)) {
      void queryPermission(current.permission);
    }
  });

  tryOnDestroy(() => {
    disposed = true;
    queryId += 1;
    cleanup();
  });

  return {
    state,
    isSupported,
    query
  };
}
