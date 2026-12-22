import type { ScheduleCacheState } from './types';
import { memo } from 'react';
import {
  CircleCheckIcon,
  CloudDownloadIcon,
  RefreshCwIcon,
  TriangleAlertIcon,
  WifiOffIcon,
  type BellframeIcon,
} from './icons';

export interface ScheduleStatusBannerProps {
  state: ScheduleCacheState;
  message?: string | undefined;
  lastSyncedLabel?: string | undefined;
  hideWhenLive?: boolean | undefined;
  className?: string | undefined;
}

const STATUS_META: Record<
  ScheduleCacheState,
  { label: string; icon: BellframeIcon; tone: 'neutral' | 'success' | 'warning' | 'danger' }
> = {
  live: { label: 'Schedule is up to date', icon: CircleCheckIcon, tone: 'success' },
  cached: { label: 'Showing saved schedule', icon: CloudDownloadIcon, tone: 'neutral' },
  offline: { label: 'Offline — showing saved schedule', icon: WifiOffIcon, tone: 'warning' },
  stale: { label: 'Saved schedule may be out of date', icon: TriangleAlertIcon, tone: 'warning' },
  syncing: { label: 'Refreshing schedule', icon: RefreshCwIcon, tone: 'neutral' },
  error: { label: 'Could not refresh schedule', icon: TriangleAlertIcon, tone: 'danger' },
};

export const ScheduleStatusBanner = memo(function ScheduleStatusBanner({
  state,
  message,
  lastSyncedLabel,
  hideWhenLive = true,
  className = '',
}: ScheduleStatusBannerProps) {
  if (state === 'live' && hideWhenLive && !message) return null;

  const meta = STATUS_META[state];
  const Icon = meta.icon;
  const visibleMessage = message ?? meta.label;

  return (
    <div
      className={`bellframe-status-banner bellframe-status-banner--${meta.tone} ${state === 'syncing' ? 'is-syncing' : ''} ${className}`.trim()}
      role={state === 'error' ? 'alert' : 'status'}
    >
      <Icon aria-hidden="true" strokeWidth={2.25} />
      <span>
        <strong>{visibleMessage}</strong>
        {lastSyncedLabel ? <small>Last synced {lastSyncedLabel}</small> : null}
      </span>
    </div>
  );
});
