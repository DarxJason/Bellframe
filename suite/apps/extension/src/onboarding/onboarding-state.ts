import { getStoredValue, setStoredValue } from '../storage/chrome-storage';
import { STORAGE_KEYS } from '../storage/keys';

export type TourName = 'sidePanelTour' | 'widgetTour';

/**
 * Device-level tour progress; like preferences it survives sign-out and account changes.
 * `progress` holds the step a student closed the tour on so it can resume there.
 */
export type OnboardingState = Record<TourName, boolean> & {
  progress: Partial<Record<TourName, number>>;
};

type StoredOnboarding = Partial<Record<TourName, unknown>> & { progress?: unknown };

const MAX_NAME_LENGTH = 40;
export const FALLBACK_NAME = 'Student';

function readProgress(value: unknown): OnboardingState['progress'] {
  if (!value || typeof value !== 'object') return {};
  const progress: OnboardingState['progress'] = {};
  for (const tour of ['sidePanelTour', 'widgetTour'] as const) {
    const index = (value as Record<string, unknown>)[tour];
    if (Number.isInteger(index) && (index as number) >= 0) progress[tour] = index as number;
  }
  return progress;
}

export async function readOnboarding(): Promise<OnboardingState> {
  const stored = await getStoredValue<StoredOnboarding>('local', STORAGE_KEYS.onboarding);
  return {
    sidePanelTour: stored?.sidePanelTour === true,
    widgetTour: stored?.widgetTour === true,
    progress: readProgress(stored?.progress),
  };
}

const ONBOARDING_LOCK = 'bellframe-onboarding-write';
let writeChain: Promise<unknown> = Promise.resolve();

/**
 * Every onboarding write is a read-modify-write of one stored object. Running them one at a time
 * (in this page, and across the popup, side panel, and fullscreen pages through a Web Lock) keeps
 * a slow, late progress save from overwriting the completed flag that was written after it.
 */
function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = (): Promise<T> => {
    const locks = globalThis.navigator?.locks;
    // The lock typings wrap the callback result in a second promise; it resolves flat.
    return locks ? (locks.request(ONBOARDING_LOCK, task) as unknown as Promise<T>) : task();
  };
  const result = writeChain.then(run, run);
  writeChain = result.catch(() => undefined);
  return result;
}

export function saveTourProgress(tour: TourName, index: number): Promise<void> {
  return serialized(async () => {
    const current = await readOnboarding();
    // A finished tour never goes back to a saved step; a replayed refresher saves nothing.
    if (current[tour]) return;
    await setStoredValue('local', STORAGE_KEYS.onboarding, {
      ...current,
      progress: { ...current.progress, [tour]: index },
    });
  });
}

/** Marks the tour done right away; one retry covers a transient storage failure. */
export function completeOnboarding(tour: TourName): Promise<void> {
  const write = () =>
    serialized(async () => {
      const current = await readOnboarding();
      const progress = { ...current.progress };
      delete progress[tour];
      await setStoredValue('local', STORAGE_KEYS.onboarding, {
        ...current,
        [tour]: true,
        progress,
      });
    });
  return write().catch(write);
}

const SPLASH_VERSION = 6;

/** True only the first time this device reaches a signed-in Bellframe release; marks the splash seen. */
export async function claimVersionSplash(): Promise<boolean> {
  if ((await getStoredValue<unknown>('local', STORAGE_KEYS.versionSplash)) === SPLASH_VERSION) {
    return false;
  }
  await setStoredValue('local', STORAGE_KEYS.versionSplash, SPLASH_VERSION);
  return true;
}

export function cleanDisplayName(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
}

/** The name used in the greeting; `null` until the student has answered the tour's name step. */
export async function readDisplayName(): Promise<string | null> {
  const stored = await getStoredValue<{ name?: unknown }>('local', STORAGE_KEYS.profile);
  const name = typeof stored?.name === 'string' ? cleanDisplayName(stored.name) : '';
  return name || null;
}

export async function saveDisplayName(name: string): Promise<void> {
  await setStoredValue('local', STORAGE_KEYS.profile, {
    name: cleanDisplayName(name) || FALLBACK_NAME,
  });
}
