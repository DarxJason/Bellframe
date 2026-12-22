import type {
  CalendarDay,
  DayMarker,
  ScheduleBlock,
  ScheduleTemplate,
  SchoolQuickLink,
} from './contracts';
import { ScheduleBlockSchema, ScheduleTemplateSchema, SchoolQuickLinkSchema } from './contracts';
import { timeOfDayToSeconds } from './date-time';

export type ValidationSeverity = 'error' | 'warning';

export type ScheduleValidationCode =
  | 'invalid-block'
  | 'invalid-time-range'
  | 'duplicate-id'
  | 'duplicate-block'
  | 'overlap'
  | 'unsorted'
  | 'outside-school-day'
  | 'missing-template-name'
  | 'archived-marker'
  | 'unknown-marker'
  | 'unknown-template';

export type ScheduleValidationIssue = {
  severity: ValidationSeverity;
  code: ScheduleValidationCode;
  message: string;
  blockIds: readonly string[];
};

export type ScheduleValidationOptions = {
  schoolDayStart?: string;
  schoolDayEnd?: string;
};

export type ScheduleValidationResult = {
  valid: boolean;
  issues: readonly ScheduleValidationIssue[];
  sortedBlocks: readonly ScheduleBlock[];
};

const blockSignature = (block: ScheduleBlock): string =>
  [block.name.trim().toLowerCase(), block.type, block.startTime, block.endTime].join('|');

const compareBlocks = (left: ScheduleBlock, right: ScheduleBlock): number =>
  timeOfDayToSeconds(left.startTime) - timeOfDayToSeconds(right.startTime) ||
  timeOfDayToSeconds(left.endTime) - timeOfDayToSeconds(right.endTime) ||
  left.sortOrder - right.sortOrder ||
  left.id.localeCompare(right.id);

/** Validates and creates a stable chronological, duplicate-free engine input. */
export function validateScheduleBlocks(
  input: readonly ScheduleBlock[],
  options: ScheduleValidationOptions = {},
): ScheduleValidationResult {
  const issues: ScheduleValidationIssue[] = [];
  const parsed: ScheduleBlock[] = [];

  input.forEach((candidate, index) => {
    if (
      typeof candidate?.startTime === 'string' &&
      typeof candidate.endTime === 'string' &&
      /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(candidate.startTime) &&
      /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(candidate.endTime) &&
      candidate.endTime <= candidate.startTime
    ) {
      issues.push({
        severity: 'error',
        code: 'invalid-time-range',
        message: `${candidate.name} must end after it starts.`,
        blockIds: [candidate.id],
      });
      return;
    }
    const result = ScheduleBlockSchema.safeParse(candidate);
    if (!result.success) {
      issues.push({
        severity: 'error',
        code: 'invalid-block',
        message: `Block at position ${index + 1} is invalid: ${result.error.issues[0]?.message ?? 'invalid block'}`,
        blockIds:
          typeof candidate === 'object' && candidate !== null && 'id' in candidate
            ? [String(candidate.id)]
            : [],
      });
      return;
    }
    parsed.push(result.data);
  });

  const sorted = [...parsed].sort(compareBlocks);
  if (parsed.some((block, index) => sorted[index]?.id !== block.id)) {
    issues.push({
      severity: 'warning',
      code: 'unsorted',
      message: 'Blocks were not in chronological order and were sorted safely.',
      blockIds: [],
    });
  }

  const unique: ScheduleBlock[] = [];
  const ids = new Set<string>();
  const signatures = new Set<string>();
  for (const block of sorted) {
    if (ids.has(block.id)) {
      issues.push({
        severity: 'error',
        code: 'duplicate-id',
        message: `Duplicate block id: ${block.id}.`,
        blockIds: [block.id],
      });
      continue;
    }
    ids.add(block.id);
    const signature = blockSignature(block);
    if (signatures.has(signature)) {
      issues.push({
        severity: 'error',
        code: 'duplicate-block',
        message: `Duplicate block: ${block.name} at ${block.startTime}.`,
        blockIds: [block.id],
      });
      continue;
    }
    signatures.add(signature);
    unique.push(block);
  }

  const dayStart =
    options.schoolDayStart === undefined ? null : timeOfDayToSeconds(options.schoolDayStart);
  const dayEnd =
    options.schoolDayEnd === undefined ? null : timeOfDayToSeconds(options.schoolDayEnd);

  unique.forEach((block) => {
    const start = timeOfDayToSeconds(block.startTime);
    const end = timeOfDayToSeconds(block.endTime);
    if ((dayStart !== null && start < dayStart) || (dayEnd !== null && end > dayEnd)) {
      issues.push({
        severity: 'warning',
        code: 'outside-school-day',
        message: `${block.name} falls outside the configured school day.`,
        blockIds: [block.id],
      });
    }
  });

  for (let index = 1; index < unique.length; index += 1) {
    const previous = unique[index - 1];
    const current = unique[index];
    if (!previous || !current) continue;
    const previousEnd = timeOfDayToSeconds(previous.endTime);
    const currentStart = timeOfDayToSeconds(current.startTime);
    if (currentStart < previousEnd) {
      issues.push({
        severity: 'error',
        code: 'overlap',
        message: `${previous.name} overlaps ${current.name}.`,
        blockIds: [previous.id, current.id],
      });
    }
  }

  return {
    valid: !issues.some((issue) => issue.severity === 'error'),
    issues,
    sortedBlocks: unique,
  };
}

export function validateTemplate(
  input: unknown,
  options: ScheduleValidationOptions = {},
): ScheduleValidationResult {
  const parsed = ScheduleTemplateSchema.safeParse(input);
  if (!parsed.success) {
    const isMissingName =
      typeof input === 'object' &&
      input !== null &&
      (!('name' in input) || String(input.name).trim().length === 0);
    return {
      valid: false,
      issues: [
        {
          severity: 'error',
          code: isMissingName ? 'missing-template-name' : 'invalid-block',
          message: parsed.error.issues[0]?.message ?? 'Template is invalid.',
          blockIds: [],
        },
      ],
      sortedBlocks: [],
    };
  }
  return validateScheduleBlocks(parsed.data.blocks, options);
}

export function validateCalendarAssignment(
  day: CalendarDay,
  markers: readonly DayMarker[],
  templates: readonly ScheduleTemplate[],
): readonly ScheduleValidationIssue[] {
  const issues: ScheduleValidationIssue[] = [];
  const marker = markers.find((candidate) => candidate.id === day.markerId);
  if (!marker) {
    issues.push({
      severity: 'error',
      code: 'unknown-marker',
      message: 'The assigned marker no longer exists.',
      blockIds: [],
    });
  } else if (!marker.isActive) {
    issues.push({
      severity: 'error',
      code: 'archived-marker',
      message: `${marker.name} is archived and cannot be assigned to a new date.`,
      blockIds: [],
    });
  }
  if (day.templateId && !templates.some((template) => template.id === day.templateId)) {
    issues.push({
      severity: 'error',
      code: 'unknown-template',
      message: 'The assigned schedule template no longer exists.',
      blockIds: [],
    });
  }
  return issues;
}

export type QuickLinkValidationResult =
  { valid: true; link: SchoolQuickLink; normalizedUrl: string } | { valid: false; reason: string };

export function validateQuickLink(input: unknown): QuickLinkValidationResult {
  const parsed = SchoolQuickLinkSchema.safeParse(input);
  if (!parsed.success) {
    return { valid: false, reason: parsed.error.issues[0]?.message ?? 'Invalid quick link.' };
  }
  try {
    const url = new URL(parsed.data.url);
    if (url.protocol !== 'https:') {
      return { valid: false, reason: 'Quick links must use HTTPS.' };
    }
    if (!url.hostname || url.username || url.password) {
      return { valid: false, reason: 'Quick link URL is not safe.' };
    }
    return { valid: true, link: parsed.data, normalizedUrl: url.toString() };
  } catch {
    return { valid: false, reason: 'Quick link URL is malformed.' };
  }
}
