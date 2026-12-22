import type { AdminData, ScheduleBlock } from '../domain/model';
import { IsoDateSchema } from '@bellframe/core';

export type EditorState = {
  calendar?: { view: 'month' | 'week' | 'day'; anchor: string; selectedDate: string } | undefined;
  override?: { date: string; blocks: ScheduleBlock[]; changed: boolean } | undefined;
  publishSummary?: string | undefined;
};
export type DraftRecovery = {
  version: 1;
  writerId?: string;
  baselineSavedAt: string | null;
  draft: AdminData;
  dirty: boolean;
  editor: EditorState;
};

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: Record<string, unknown>, keys: string[]) =>
  keys.every((key) => typeof value[key] === 'string');
const optionalStrings = (value: Record<string, unknown>, keys: string[]) =>
  keys.every((key) => value[key] === undefined || typeof value[key] === 'string');
const block = (value: unknown): value is ScheduleBlock =>
  record(value) &&
  strings(value, ['id', 'name', 'type', 'startTime', 'endTime']) &&
  typeof value.sortOrder === 'number' &&
  optionalStrings(value, ['period', 'courseLabel', 'room']);

// Accept unfinished names/times, but reject structures that would crash editors.
export function isDraftData(value: unknown): value is AdminData {
  if (
    !record(value) ||
    !record(value.settings) ||
    !strings(value.settings, [
      'schoolId',
      'schoolName',
      'emailDomain',
      'timezone',
      'schoolDayStart',
      'schoolDayEnd',
    ])
  )
    return false;
  return (
    Array.isArray(value.markers) &&
    value.markers.every(
      (item: unknown) =>
        record(item) &&
        strings(item, ['id', 'code', 'name', 'color']) &&
        typeof item.isSchoolDay === 'boolean' &&
        typeof item.isActive === 'boolean' &&
        optionalStrings(item, ['description']),
    ) &&
    Array.isArray(value.templates) &&
    value.templates.every(
      (item: unknown) =>
        record(item) &&
        strings(item, ['id', 'name']) &&
        typeof item.isActive === 'boolean' &&
        optionalStrings(item, ['description']) &&
        Array.isArray(item.blocks) &&
        item.blocks.every(block) &&
        (item.msBlocks === undefined ||
          (Array.isArray(item.msBlocks) && item.msBlocks.every(block))),
    ) &&
    Array.isArray(value.calendar) &&
    value.calendar.every(
      (item: unknown) =>
        record(item) &&
        strings(item, ['date', 'markerId']) &&
        IsoDateSchema.safeParse(item.date).success &&
        (item.draftState === 'draft' ||
          item.draftState === 'published' ||
          item.draftState === 'clean') &&
        optionalStrings(item, ['templateId', 'note', 'noSchoolReason']) &&
        (item.overrideBlocks === undefined ||
          (Array.isArray(item.overrideBlocks) && item.overrideBlocks.every(block))),
    ) &&
    Array.isArray(value.quickLinks) &&
    value.quickLinks.every(
      (item: unknown) =>
        record(item) &&
        strings(item, ['id', 'label', 'url']) &&
        optionalStrings(item, ['icon']) &&
        typeof item.sortOrder === 'number' &&
        typeof item.isEnabled === 'boolean',
    ) &&
    Array.isArray(value.themes) &&
    value.themes.every(
      (item: unknown) =>
        record(item) &&
        strings(item, ['id', 'name']) &&
        typeof item.isEnabled === 'boolean' &&
        typeof item.sortOrder === 'number' &&
        record(item.tokens) &&
        strings(item.tokens, [
          'accent',
          'background',
          'surface',
          'primaryText',
          'secondaryText',
          'border',
          'success',
          'warning',
          'error',
        ]),
    )
  );
}
export function recoveryKey(mode: string, userId: string, schoolId: string): string {
  return `bellframe.admin.recovery.v1.${encodeURIComponent(mode)}.${encodeURIComponent(userId)}.${encodeURIComponent(schoolId)}`;
}
export function parseRecovery(raw: string | null, schoolId: string): DraftRecovery | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !record(value) ||
      value.version !== 1 ||
      typeof value.dirty !== 'boolean' ||
      !(value.baselineSavedAt === null || typeof value.baselineSavedAt === 'string') ||
      !isDraftData(value.draft) ||
      value.draft.settings.schoolId !== schoolId ||
      !record(value.editor)
    )
      return null;
    const editor: EditorState = {};
    if (
      record(value.editor.calendar) &&
      ['month', 'week', 'day'].includes(String(value.editor.calendar.view)) &&
      strings(value.editor.calendar, ['anchor', 'selectedDate']) &&
      IsoDateSchema.safeParse(value.editor.calendar.anchor).success &&
      IsoDateSchema.safeParse(value.editor.calendar.selectedDate).success
    )
      editor.calendar = value.editor.calendar as EditorState['calendar'];
    if (
      record(value.editor.override) &&
      strings(value.editor.override, ['date']) &&
      IsoDateSchema.safeParse(value.editor.override.date).success &&
      typeof value.editor.override.changed === 'boolean' &&
      Array.isArray(value.editor.override.blocks) &&
      value.editor.override.blocks.every(block)
    )
      editor.override = value.editor.override as EditorState['override'];
    if (typeof value.editor.publishSummary === 'string')
      editor.publishSummary = value.editor.publishSummary.slice(0, 500);
    return {
      version: 1,
      ...(typeof value.writerId === 'string' ? { writerId: value.writerId } : {}),
      baselineSavedAt: value.baselineSavedAt,
      draft: value.draft,
      dirty: value.dirty,
      editor,
    };
  } catch {
    return null;
  }
}
export const hasPendingEditorChanges = (editor: EditorState): boolean =>
  Boolean(editor.override?.changed || editor.publishSummary?.trim());
