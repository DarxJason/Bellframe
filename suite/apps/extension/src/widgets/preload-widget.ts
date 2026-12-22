import type { WidgetId } from '@bellframe/core';

export function preloadWidget(id: WidgetId): Promise<unknown> {
  if (id === 'calculator') return import('../tools/Calculator');
  if (id === 'grade-calculator') return import('../tools/GradeCalculator');
  if (id === 'focus-timer') return import('../tools/FocusTimer');
  if (id === 'unit-converter') return import('../tools/UnitConverter');
  if (id === 'house-points') return import('../tools/HousePoints');
  return Promise.resolve();
}
