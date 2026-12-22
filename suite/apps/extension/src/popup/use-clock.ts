import { useEffect, useState } from 'react';

/** Re-renders on each `resolutionMs` boundary so displayed clocks tick in step with the wall clock. */
export function useClock(active = true, resolutionMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    let timer = 0;
    const tick = () => {
      setNow(new Date());
      const delay = resolutionMs - (Date.now() % resolutionMs) + 16;
      timer = window.setTimeout(tick, delay);
    };
    const delay = resolutionMs - (Date.now() % resolutionMs) + 16;
    timer = window.setTimeout(tick, delay);
    return () => window.clearTimeout(timer);
  }, [active, resolutionMs]);
  return now;
}
