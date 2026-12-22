import {
  classifyLegacyBlock,
  DEMO_MS_SCHEDULES,
  toBlocks,
  upperSchoolLabel,
  type DayMarker,
  type ScheduleBlock,
} from '@bellframe/core';
import { DEMO_ADMIN_DATA } from './demoData';
import { createId, type AdminData, type AdminScheduleTemplate } from './model';

const LEGACY_MARKER_NAMES: Readonly<Record<string, string>> = {
  A: 'Regular A Day',
  B: 'Block B Day',
  C: 'Block C Day',
  P: 'Project Expo Day',
  V: 'Short Day',
  E: 'Exam Day',
  I: 'Interim Day',
  Z: 'All-day Block',
  N: 'No School',
};

export type LegacyBellframeImportResult = {
  data: AdminData;
  addedMarkers: number;
  addedTemplates: number;
  skippedMarkers: number;
  skippedTemplates: number;
};

type IdFactory = (prefix: string) => string;

const legacyMarkers = (): DayMarker[] =>
  DEMO_ADMIN_DATA.markers.map((marker) => ({
    ...structuredClone(marker),
    name: LEGACY_MARKER_NAMES[marker.code] ?? marker.name,
  }));

const withFreshIds = (blocks: readonly ScheduleBlock[], makeId: IdFactory): ScheduleBlock[] =>
  blocks.map((block) => ({ ...structuredClone(block), id: makeId('block') }));

const cloneTemplateWithFreshIds = (
  template: AdminScheduleTemplate,
  makeId: IdFactory,
): AdminScheduleTemplate => ({
  ...structuredClone(template),
  id: makeId('template'),
  blocks: withFreshIds(template.blocks, makeId),
  ...(template.msBlocks ? { msBlocks: withFreshIds(template.msBlocks, makeId) } : {}),
});

/**
 * Adds the schedules built into the sample library without
 * replacing current markers, templates, or exact-date calendar assignments.
 */
export function importLegacyBellframeSchedules(
  current: AdminData,
  makeId: IdFactory = createId,
): LegacyBellframeImportResult {
  const markerCodes = new Set(current.markers.map((marker) => marker.code.trim().toLowerCase()));
  const templateNames = new Set(
    current.templates.map((template) => template.name.trim().toLowerCase()),
  );
  const markers = [...current.markers];
  const templates = [...current.templates];
  let addedMarkers = 0;
  let addedTemplates = 0;

  for (const marker of legacyMarkers()) {
    const key = marker.code.trim().toLowerCase();
    if (markerCodes.has(key)) continue;
    markers.push({ ...marker, id: makeId('marker') });
    markerCodes.add(key);
    addedMarkers += 1;
  }

  for (const template of DEMO_ADMIN_DATA.templates) {
    const key = template.name.trim().toLowerCase();
    if (templateNames.has(key)) continue;
    templates.push(cloneTemplateWithFreshIds(template, makeId));
    templateNames.add(key);
    addedTemplates += 1;
  }

  return {
    data: { ...current, markers, templates },
    addedMarkers,
    addedTemplates,
    skippedMarkers: DEMO_ADMIN_DATA.markers.length - addedMarkers,
    skippedTemplates: DEMO_ADMIN_DATA.templates.length - addedTemplates,
  };
}

export type MiddleSchoolSetupResult = {
  data: AdminData;
  fromWebsite: string[];
  copiedFromUpperSchool: string[];
  cleanedLabels: number;
};

const PERIOD_NAME = /^Period (\d)(P?)$/;

// Renames combined US/MS labels and numbers "Period N" classes so personal class names apply.
const cleanUpperSchoolBlock = (block: ScheduleBlock): ScheduleBlock => {
  const label = upperSchoolLabel(block.name);
  const name = label ?? block.name;
  const period = PERIOD_NAME.exec(name);
  if (!label && !(period && block.type === 'class' && !block.period)) return block;
  const cleaned: ScheduleBlock = { ...block, name };
  if (label) cleaned.type = period ? 'class' : classifyLegacyBlock(name);
  if (period) cleaned.period = `${period[1]}${period[2]}`;
  else delete cleaned.period;
  return cleaned;
};

const websiteKey = (name: string): keyof typeof DEMO_MS_SCHEDULES | undefined => {
  const trimmed = name.trim();
  if (/^project expo\b/i.test(trimmed)) return 'P';
  return trimmed.match(/^([ABCP])(?:\b|$)/i)?.[1]?.toUpperCase() as
    keyof typeof DEMO_MS_SCHEDULES | undefined;
};

// Website periods follow the template's own naming, e.g. "Period 1" rather than "Period 1P".
const websiteBlocks = (
  key: keyof typeof DEMO_MS_SCHEDULES,
  upperSchool: readonly ScheduleBlock[],
): ScheduleBlock[] => {
  const blocks = toBlocks(`${key}-ms`, DEMO_MS_SCHEDULES[key]);
  if (upperSchool.some((block) => /^Period \dP$/.test(block.name))) return blocks;
  return blocks.map((block) => {
    const period = PERIOD_NAME.exec(block.name);
    return period ? { ...block, name: `Period ${period[1]}`, period: period[1]! } : block;
  });
};

/**
 * Replaces combined "US / MS" labels with Upper School names and gives every template
 * without Middle School times its own copy: the sample MS times for A, B, C and P
 * (or "Project Expo") templates, otherwise the template's Upper School blocks. Existing MS
 * times are kept.
 */
export function addMiddleSchoolSchedules(
  current: AdminData,
  makeId: IdFactory = createId,
): MiddleSchoolSetupResult {
  const fromWebsite: string[] = [];
  const copiedFromUpperSchool: string[] = [];
  let cleanedLabels = 0;
  const templates = current.templates.map((template) => {
    const blocks = template.blocks.map((block) => {
      const cleaned = cleanUpperSchoolBlock(block);
      if (cleaned !== block) cleanedLabels += 1;
      return cleaned;
    });
    if (template.msBlocks) return { ...template, blocks };
    const key = websiteKey(template.name);
    if (key) fromWebsite.push(template.name);
    else copiedFromUpperSchool.push(template.name);
    const msBlocks = key ? websiteBlocks(key, blocks) : blocks;
    return { ...template, blocks, msBlocks: withFreshIds(msBlocks, makeId) };
  });
  return { data: { ...current, templates }, fromWebsite, copiedFromUpperSchool, cleanedLabels };
}
