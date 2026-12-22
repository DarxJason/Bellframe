import type { WidgetId } from '@bellframe/core';
import {
  ArrowLeftRight,
  Calculator,
  FileChartColumn,
  House,
  Timer,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export type WidgetDefinition = {
  id: WidgetId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
};

export const WIDGETS: readonly WidgetDefinition[] = [
  { id: 'lightning-alert', label: 'Lightning Alert', shortLabel: 'Lightning', icon: Zap },
  { id: 'calculator', label: 'Calculator', shortLabel: 'Calculator', icon: Calculator },
  {
    id: 'grade-calculator',
    label: 'Grade Calculator',
    shortLabel: 'Grades',
    icon: FileChartColumn,
  },
  { id: 'focus-timer', label: 'Focus Timer', shortLabel: 'Focus', icon: Timer },
  {
    id: 'unit-converter',
    label: 'Unit Converter',
    shortLabel: 'Convert',
    icon: ArrowLeftRight,
  },
  { id: 'house-points', label: 'House Points', shortLabel: 'House', icon: House },
];

export function getWidgetDefinition(id: WidgetId): WidgetDefinition {
  const widget = WIDGETS.find((candidate) => candidate.id === id);
  if (!widget) throw new Error(`Unknown widget: ${id}`);
  return widget;
}
