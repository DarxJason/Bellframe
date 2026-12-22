import type { SchoolQuickLink, WidgetId } from '@bellframe/core';
import { RefreshCw } from 'lucide-react';
import { lazy, Suspense } from 'react';

import { LightningWidget } from './LightningWidget';

const Calculator = lazy(() =>
  import('../tools/Calculator').then((module) => ({ default: module.Calculator })),
);
const FocusTimer = lazy(() =>
  import('../tools/FocusTimer').then((module) => ({ default: module.FocusTimer })),
);
const GradeCalculator = lazy(() =>
  import('../tools/GradeCalculator').then((module) => ({ default: module.GradeCalculator })),
);
const HousePoints = lazy(() =>
  import('../tools/HousePoints').then((module) => ({ default: module.HousePoints })),
);
const UnitConverter = lazy(() =>
  import('../tools/UnitConverter').then((module) => ({ default: module.UnitConverter })),
);

export function WidgetContent({
  id,
  quickLinks,
  refreshToken = 0,
  onBusyChange,
}: {
  id: WidgetId;
  quickLinks: readonly SchoolQuickLink[];
  refreshToken?: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  return (
    <Suspense
      fallback={
        <div className="widget-content-loading" role="status" aria-busy="true">
          <RefreshCw className="is-spinning" aria-hidden="true" />
          <span>Loading widget…</span>
        </div>
      }
    >
      {id === 'lightning-alert' ? (
        <LightningWidget refreshToken={refreshToken} {...(onBusyChange ? { onBusyChange } : {})} />
      ) : null}
      {id === 'calculator' ? <Calculator /> : null}
      {id === 'grade-calculator' ? <GradeCalculator /> : null}
      {id === 'focus-timer' ? <FocusTimer /> : null}
      {id === 'unit-converter' ? <UnitConverter /> : null}
      {id === 'house-points' ? <HousePoints links={quickLinks} /> : null}
    </Suspense>
  );
}
