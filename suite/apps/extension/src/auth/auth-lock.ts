import type { ExtensionSession } from './types';

const AUTH_SESSION_LOCK = 'bellframe.auth-session-mutation.v1';

type LockManagerLike = {
  request<T>(name: string, callback: () => T | PromiseLike<T>): Promise<T>;
};

let fallbackTail: Promise<void> = Promise.resolve();

/** Serializes auth mutations across the popup and service worker when Web Locks are available. */
export function withAuthSessionLock<T>(action: () => Promise<T>): Promise<T> {
  const lockManager = (
    globalThis as unknown as { navigator?: { locks?: unknown } }
  ).navigator?.locks as LockManagerLike | undefined;
  if (lockManager) return lockManager.request(AUTH_SESSION_LOCK, action);

  const run = fallbackTail.then(action, action);
  fallbackTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function isSameAuthSession(
  left: ExtensionSession | null,
  right: ExtensionSession | null,
): boolean {
  if (!left || !right) return left === right;
  return (
    left.accessToken === right.accessToken &&
    left.refreshToken === right.refreshToken &&
    left.user.email.trim().toLowerCase() === right.user.email.trim().toLowerCase() &&
    left.isMock === right.isMock
  );
}
