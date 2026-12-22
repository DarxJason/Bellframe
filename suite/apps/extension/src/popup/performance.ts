export type PopupPerformanceMark =
  | 'bellframe:script-start'
  | 'bellframe:react-mounted'
  | 'bellframe:shell-visible'
  | 'bellframe:local-session-ready'
  | 'bellframe:settings-ready'
  | 'bellframe:schedule-cache-ready'
  | 'bellframe:timer-visible'
  | 'bellframe:interactive'
  | 'bellframe:revalidation-started'
  | 'bellframe:revalidation-skipped'
  | 'bellframe:revalidation-complete';

const recordedMarks = new Set<PopupPerformanceMark>();

export function markPopupPerformance(name: PopupPerformanceMark): void {
  if (recordedMarks.has(name) || typeof globalThis.performance?.mark !== 'function') return;
  recordedMarks.add(name);
  globalThis.performance.mark(name);
}

export function markPopupPerformanceAfterPaint(name: PopupPerformanceMark): () => void {
  if (typeof requestAnimationFrame !== 'function') {
    markPopupPerformance(name);
    return () => undefined;
  }

  const frame = requestAnimationFrame(() => markPopupPerformance(name));
  return () => cancelAnimationFrame(frame);
}
