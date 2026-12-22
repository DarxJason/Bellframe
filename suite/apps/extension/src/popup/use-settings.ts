import {
  DEFAULT_USER_SETTINGS,
  migrateUserSettings,
  type PersonalPeriodNames,
  type UserSettings,
} from '@bellframe/core';
import { useCallback, useEffect, useRef, useState } from 'react';

import { clearLocalPersonalPeriodNames, readLocalSettings } from '../storage/settings';
import {
  persistLocalPersonalPeriodNames,
  persistLocalSettings,
  persistSettingsReset,
} from '../storage/settings-persistence';

export type SettingsPersistenceStatus = 'idle' | 'saving' | 'saved' | 'error';

export function useSettings(bootstrapSettings: UserSettings | null = null) {
  const [settings, setSettings] = useState<UserSettings>(
    bootstrapSettings ?? DEFAULT_USER_SETTINGS,
  );
  const [ready, setReady] = useState(bootstrapSettings !== null);
  const [persistenceStatus, setPersistenceStatus] = useState<SettingsPersistenceStatus>('idle');
  const persistenceRequest = useRef(0);

  useEffect(() => {
    if (bootstrapSettings) return undefined;

    let active = true;
    void readLocalSettings().then((loaded) => {
      if (!active) return;
      setSettings(loaded);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [bootstrapSettings]);

  const persistLatest = useCallback(
    async <T>(operation: () => Promise<T>, onLatestSuccess?: (value: T) => void) => {
      const request = ++persistenceRequest.current;
      setPersistenceStatus('saving');
      try {
        const value = await operation();
        if (request === persistenceRequest.current) {
          onLatestSuccess?.(value);
          setPersistenceStatus('saved');
        }
        return value;
      } catch (error) {
        if (request === persistenceRequest.current) setPersistenceStatus('error');
        throw error;
      }
    },
    [],
  );

  const update = useCallback(
    (next: UserSettings) => {
      const normalized = migrateUserSettings(next);
      setSettings(normalized);
      void persistLatest(() => persistLocalSettings(normalized)).catch(() => undefined);
    },
    [persistLatest],
  );

  const reset = useCallback(async () => {
    await persistLatest(
      () => persistSettingsReset(),
      (defaults) => {
        setSettings(defaults);
        setReady(true);
      },
    );
  }, [persistLatest]);

  const savePersonalNames = useCallback(
    async (names: PersonalPeriodNames) => {
      const next = migrateUserSettings({ ...settings, personalPeriodNames: names });
      setSettings(next);
      await persistLatest(() => persistLocalPersonalPeriodNames(next, names));
    },
    [persistLatest, settings],
  );

  const clearAccountNames = useCallback(async () => {
    await persistLatest(
      () => clearLocalPersonalPeriodNames(),
      (cleared) => {
        setSettings(cleared);
        setReady(true);
      },
    );
  }, [persistLatest]);

  return {
    settings: ready ? settings : DEFAULT_USER_SETTINGS,
    ready,
    update,
    reset,
    savePersonalNames,
    clearAccountNames,
    persistenceStatus,
  };
}
