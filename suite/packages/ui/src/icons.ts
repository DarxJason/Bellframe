import {
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDot,
  Clock3,
  CloudDownload,
  LayoutGrid,
  MapPin,
  Palette,
  RefreshCw,
  Settings,
  TriangleAlert,
  WifiOff,
} from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';

export type BellframeIcon = ComponentType<SVGProps<SVGSVGElement>>;

// Lucide releases can be installed alongside a newer React 19 type patch in
// workspace consumers. This structural boundary prevents duplicate @types/react
// copies from leaking into the public component types.
const asBellframeIcon = (icon: unknown): BellframeIcon => icon as BellframeIcon;

export const CalendarCheckIcon = asBellframeIcon(CalendarCheck);
export const CalendarDaysIcon = asBellframeIcon(CalendarDays);
export const CheckIcon = asBellframeIcon(Check);
export const ChevronLeftIcon = asBellframeIcon(ChevronLeft);
export const ChevronRightIcon = asBellframeIcon(ChevronRight);
export const CircleCheckIcon = asBellframeIcon(CircleCheck);
export const CircleDotIcon = asBellframeIcon(CircleDot);
export const Clock3Icon = asBellframeIcon(Clock3);
export const CloudDownloadIcon = asBellframeIcon(CloudDownload);
export const LayoutGridIcon = asBellframeIcon(LayoutGrid);
export const MapPinIcon = asBellframeIcon(MapPin);
export const PaletteIcon = asBellframeIcon(Palette);
export const RefreshCwIcon = asBellframeIcon(RefreshCw);
export const SettingsIcon = asBellframeIcon(Settings);
export const TriangleAlertIcon = asBellframeIcon(TriangleAlert);
export const WifiOffIcon = asBellframeIcon(WifiOff);
