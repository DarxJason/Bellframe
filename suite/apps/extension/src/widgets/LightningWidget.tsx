import { ExternalLink, RefreshCw, TriangleAlert, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

const widgetId =
  import.meta.env.MODE === 'test'
    ? 'test'
    : String(import.meta.env.VITE_LIGHTNING_WIDGET_ID ?? '').trim();
export const LIGHTNING_WIDGET_URL = `https://oas.earthnetworks.com/widget/ResOASWidget.html?widgetId=${encodeURIComponent(widgetId)}`;
export const LIGHTNING_DATA_URL = `https://cdn-oas.api.earthnetworks.com/OASWidget.ashx?widgetId=${encodeURIComponent(widgetId)}&firstCall=1`;

const POLL_MS = 30_000;
const FETCH_TIMEOUT_MS = 10_000;

type Flash = {
  latitude: number;
  longitude: number;
  timeStampUtc: string;
  timeZone: string | null;
  countdownhours: number;
  countdownmins: number;
  countdownsecs: number;
};
type Feed = {
  Name?: string;
  manualAllClearMessage?: string;
  widgetData: {
    hasConnection?: string;
    closestFlash: Flash | null;
    ruleInfo: { latitude: number; longitude: number } | null;
    lxAlert: Flash & {
      hasAlerts: boolean;
      underManualAlert: boolean;
      underManualTestAlert: boolean;
      utilizeCountdownClock: boolean;
      statusText: string | null;
    };
  };
};
type Lightning = {
  site: string;
  connection: string;
  hasAlert: boolean;
  isTest: boolean;
  statusText: string | null;
  manualClear: string;
  /** Epoch ms when the all-clear countdown ends, or null when there is no countdown. */
  clearAt: number | null;
  lastStrike: string | null;
  miles: number | null;
};

async function openLightningExternally(): Promise<void> {
  if (globalThis.chrome?.tabs?.create) {
    await globalThis.chrome.tabs.create({ url: LIGHTNING_WIDGET_URL });
    return;
  }
  globalThis.open(LIGHTNING_WIDGET_URL, '_blank', 'noopener,noreferrer');
}

// The API answers with a JSONP-style `('[{...}]')` wrapper even without a callback.
function parseLightning(text: string): Lightning {
  const [root] = JSON.parse(text.replace(/^\s*\(\s*'?/, '').replace(/'?\s*\)\s*;?\s*$/, '')) as [
    Feed,
  ];
  const data = root.widgetData;
  const alert = data.lxAlert;
  const flash = data.closestFlash;
  const rule = data.ruleInfo;
  const src: Flash | null = flash ?? (alert.hasAlerts && !alert.underManualAlert ? alert : null);
  const clock =
    flash ?? (alert.underManualTestAlert && !alert.utilizeCountdownClock ? null : alert);
  const secs = clock
    ? clock.countdownhours * 3600 + clock.countdownmins * 60 + clock.countdownsecs
    : 0;
  let miles: number | null = null;
  if (alert.hasAlerts && src && rule) {
    // Equirectangular approximation: plenty accurate within a few miles.
    const rad = Math.PI / 180;
    const x =
      (src.longitude - rule.longitude) * rad * Math.cos(((src.latitude + rule.latitude) / 2) * rad);
    miles = Math.hypot(x, (src.latitude - rule.latitude) * rad) * 3958.8;
  }
  return {
    site: root.Name ?? 'Example Academy',
    connection: data.hasConnection ?? 'Not Set',
    hasAlert: Boolean(alert.hasAlerts),
    isTest: Boolean(alert.underManualTestAlert),
    statusText: alert.statusText ?? null,
    manualClear: root.manualAllClearMessage ?? '',
    clearAt: alert.hasAlerts && secs > 0 ? Date.now() + secs * 1000 : null,
    lastStrike:
      alert.hasAlerts && src
        ? `${src.timeStampUtc.replace('T', ' ')} ${src.timeZone ?? ''}`.trim()
        : null,
    miles,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

function Countdown({ clearAt }: { clearAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((clearAt - now) / 1000));
  return (
    <div className="lightning-widget__clock" role="timer" aria-label="Estimated time to all clear">
      {[
        ['Hours', Math.floor(left / 3600)],
        ['Minutes', Math.floor(left / 60) % 60],
        ['Seconds', left % 60],
      ].map(([label, value]) => (
        <div key={label}>
          <strong>{pad(Number(value))}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

function LightningWidgetFrame({
  onRetry,
  onBusyChange,
}: {
  onRetry: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [info, setInfo] = useState<Lightning | null>(null);
  const [failed, setFailed] = useState(false);
  const onBusyChangeRef = useRef(onBusyChange);

  useEffect(() => {
    onBusyChangeRef.current = onBusyChange;
  }, [onBusyChange]);

  const load = useCallback(async (signal: AbortSignal) => {
    try {
      const response = await fetch(LIGHTNING_DATA_URL, { cache: 'no-store', signal });
      if (!response.ok) throw new Error(String(response.status));
      setInfo(parseLightning(await response.text()));
      setFailed(false);
    } catch {
      if (!signal.aborted) setFailed(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const run = () => {
      const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
      void load(AbortSignal.any([controller.signal, timeout]));
    };
    run();
    const id = window.setInterval(run, POLL_MS);
    return () => {
      controller.abort();
      window.clearInterval(id);
    };
  }, [load]);

  const busy = !info && !failed;
  useEffect(() => {
    onBusyChangeRef.current?.(busy);
  }, [busy]);
  useEffect(() => () => onBusyChangeRef.current?.(false), []);

  if (!info) {
    return (
      <div className="lightning-widget">
        {failed ? (
          <div className="lightning-widget__state lightning-widget__state--error" role="alert">
            <TriangleAlert aria-hidden="true" />
            <strong>Lightning Alert is taking too long to load</strong>
            <span>Check your connection, then try again.</span>
            <div>
              <button type="button" onClick={onRetry}>
                <RefreshCw aria-hidden="true" /> Retry
              </button>
              <button type="button" onClick={() => void openLightningExternally()}>
                <ExternalLink aria-hidden="true" /> Open
              </button>
            </div>
          </div>
        ) : (
          <div className="lightning-widget__state" role="status">
            <RefreshCw className="is-spinning" aria-hidden="true" />
            <span>Loading Lightning Alert…</span>
          </div>
        )}
      </div>
    );
  }

  const tone = info.isTest ? 'test' : info.hasAlert ? 'alert' : 'clear';
  const label = info.isTest
    ? (info.statusText ?? 'Test alert')
    : info.hasAlert
      ? 'Active alert'
      : 'No alert';
  return (
    <div className="lightning-widget lightning-widget--live" aria-label="Lightning Alert">
      <div className={`lightning-widget__status lightning-widget__status--${tone}`} role="status">
        <Zap aria-hidden="true" />
        <div>
          <strong>{label}</strong>
          <span>{info.site}</span>
        </div>
        <em className={info.connection === 'Up' ? 'is-up' : 'is-down'}>
          {info.connection === 'Up' ? 'Sensor online' : `Sensor ${info.connection.toLowerCase()}`}
        </em>
      </div>
      {info.hasAlert ? (
        <>
          <h4>Estimated time to all clear</h4>
          {info.clearAt ? (
            <Countdown clearAt={info.clearAt} />
          ) : (
            <p>{info.manualClear || 'Waiting for all clear'}</p>
          )}
          <dl>
            <div>
              <dt>Last strike</dt>
              <dd>{info.lastStrike ?? '--'}</dd>
            </div>
            <div>
              <dt>Distance</dt>
              <dd>{info.miles === null ? '--' : `${info.miles.toFixed(1)} mi`}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p>No lightning detected near campus.</p>
      )}
      {failed ? (
        <p className="lightning-widget__stale">Showing last update — reconnecting…</p>
      ) : null}
      <button
        type="button"
        className="lightning-widget__source"
        onClick={() => void openLightningExternally()}
      >
        <ExternalLink aria-hidden="true" /> Source
      </button>
    </div>
  );
}

export function LightningWidget({
  refreshToken = 0,
  onBusyChange,
}: {
  refreshToken?: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [localRefresh, setLocalRefresh] = useState(0);
  if (!widgetId) {
    return <p>Lightning monitoring is not configured.</p>;
  }
  return (
    <LightningWidgetFrame
      key={`${refreshToken}-${localRefresh}`}
      onRetry={() => setLocalRefresh((value) => value + 1)}
      {...(onBusyChange ? { onBusyChange } : {})}
    />
  );
}
