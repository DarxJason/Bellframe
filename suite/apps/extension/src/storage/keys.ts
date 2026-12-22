export const STORAGE_KEYS = {
  authSession: 'bellframe.auth-session.v1',
  authRefreshToken: 'bellframe.auth-refresh-token.v2',
  scheduleCache: 'bellframe.schedule-cache.v1',
  scheduleCacheOwner: 'bellframe.schedule-cache-owner.v1',
  popupStartup: 'bellframe.popup-startup.v1',
  popupBackgroundImage: 'bellframe.popup-background-image.v1',
  launchSurface: 'bellframe.launch-surface.v1',
  settings: 'bellframe.settings.v1',
  personalPeriodNames: 'bellframe.personal-period-names.v1',
  personalPeriodNamesOwner: 'bellframe.personal-period-names-owner.v1',
  focusTimer: 'bellframe.focus-timer.v1',
  onboarding: 'bellframe.onboarding.v1',
  profile: 'bellframe.profile.v1',
  versionSplash: 'bellframe.version-splash.v1',
} as const;

export const ALARM_NAMES = {
  scheduleSync: 'bellframe.schedule-sync',
  focusPhase: 'bellframe.focus-phase',
} as const;
