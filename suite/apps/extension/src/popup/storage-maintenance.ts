import { removeStoredValue } from '../storage/chrome-storage';
import { STORAGE_KEYS } from '../storage/keys';
import { readScheduleCache } from '../storage/schedule-cache';
import { readLocalSettings } from '../storage/settings';
import type { LocalPopupBootstrap } from './bootstrap';

export async function runPopupStorageMaintenance(
  maintenance: NonNullable<LocalPopupBootstrap['maintenance']>,
  publicAccountEmail: string,
): Promise<void> {
  await Promise.all([
    maintenance.settings ? readLocalSettings() : Promise.resolve(),
    maintenance.schedule
      ? readScheduleCache({ accountEmail: publicAccountEmail, public: true })
      : Promise.resolve(),
    maintenance.startup
      ? removeStoredValue('local', STORAGE_KEYS.popupStartup)
      : Promise.resolve(),
  ]);
}
