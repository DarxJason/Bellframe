import { isSafeHttpsUrl } from '@bellframe/core';
import type { AdminData, ScheduleBlock, ValidationIssue } from './model';
import { timeToMinutes } from './model';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const luminance = (hex: string): number => {
  const channels = [1, 3, 5].map(
    (offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
  );
  const corrected = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * (corrected[0] ?? 0) + 0.7152 * (corrected[1] ?? 0) + 0.0722 * (corrected[2] ?? 0);
};

export const contrastRatio = (foreground: string, background: string): number => {
  if (!HEX_COLOR.test(foreground) || !HEX_COLOR.test(background)) return 0;
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
};

export const validateHttpsUrl = (value: string): string | null => {
  if (isSafeHttpsUrl(value)) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.username || parsed.password) return 'Embedded URL credentials are not allowed.';
  } catch {
    // The shared helper below owns the full acceptance contract.
  }
  return 'Enter a valid https: URL.';
};

export const validateScheduleBlockTimes = (data: AdminData): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  const validate = (blocks: readonly ScheduleBlock[], scope: string): void => {
    [...blocks]
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .forEach((block, index) => {
        const start = timeToMinutes(block.startTime);
        const end = timeToMinutes(block.endTime);
        const label = `${scope} / ${block.name || `block ${index + 1}`}`;
        if (start === null || end === null)
          issues.push({ severity: 'error', scope: label, message: 'Use 24-hour HH:mm times.' });
        else if (end <= start)
          issues.push({
            severity: 'error',
            scope: label,
            message: 'End time must be after start time.',
          });
      });
  };

  for (const template of data.templates) {
    validate(template.blocks, template.name || 'Template');
    if (template.msBlocks)
      validate(template.msBlocks, `${template.name || 'Template'} (Middle School)`);
  }
  for (const day of data.calendar)
    if (day.overrideBlocks !== undefined) validate(day.overrideBlocks, `Override ${day.date}`);
  return issues;
};

export const validateAdminData = (data: AdminData): ValidationIssue[] => {
  const issues: ValidationIssue[] = validateScheduleBlockTimes(data);
  const markerIds = new Set(data.markers.map((marker) => marker.id));
  const templateIds = new Set(data.templates.map((template) => template.id));
  const configuredSchoolDayStart = timeToMinutes(data.settings.schoolDayStart);
  const configuredSchoolDayEnd = timeToMinutes(data.settings.schoolDayEnd);

  for (const marker of data.markers) {
    if (!marker.code.trim())
      issues.push({
        severity: 'error',
        scope: `Marker ${marker.name || marker.id}`,
        message: 'Code is required.',
      });
    if (!marker.name.trim())
      issues.push({
        severity: 'error',
        scope: `Marker ${marker.code || marker.id}`,
        message: 'Name is required.',
      });
    if (marker.code.trim().length > 24)
      issues.push({
        severity: 'error',
        scope: `Marker ${marker.code}`,
        message: 'Codes must be 24 characters or fewer.',
      });
    if (marker.name.trim().length > 120)
      issues.push({
        severity: 'error',
        scope: `Marker ${marker.code}`,
        message: 'Marker names must be 120 characters or fewer.',
      });
    if ((marker.description?.trim().length ?? 0) > 500)
      issues.push({
        severity: 'error',
        scope: `Marker ${marker.code}`,
        message: 'Marker descriptions must be 500 characters or fewer.',
      });
    if (!HEX_COLOR.test(marker.color))
      issues.push({
        severity: 'error',
        scope: `Marker ${marker.code}`,
        message: 'Color must be a six-digit hex value.',
      });
  }
  const markerCodes = new Set<string>();
  for (const marker of data.markers) {
    const key = marker.code.trim().toLowerCase();
    if (markerCodes.has(key))
      issues.push({
        severity: 'error',
        scope: `Marker ${marker.code}`,
        message: 'Marker codes must be unique.',
      });
    markerCodes.add(key);
  }

  const validateBlocks = (
    blocks: readonly ScheduleBlock[],
    scope: string,
    enforcePublishedSemantics: boolean,
  ): void => {
    const ordered = [...blocks].sort((left, right) => left.sortOrder - right.sortOrder);
    const seen = new Set<string>();
    for (let index = 0; index < ordered.length; index += 1) {
      const block = ordered[index];
      if (!block) continue;
      const start = timeToMinutes(block.startTime);
      const end = timeToMinutes(block.endTime);
      const label = `${scope} / ${block.name || `block ${index + 1}`}`;
      if (!block.name.trim())
        issues.push({ severity: 'error', scope: label, message: 'Block name is required.' });
      if (block.name.trim().length > 240)
        issues.push({
          severity: 'error',
          scope: label,
          message: 'Block names must be 240 characters or fewer.',
        });
      if ((block.period?.trim().length ?? 0) > 40)
        issues.push({
          severity: 'error',
          scope: label,
          message: 'Periods must be 40 characters or fewer.',
        });
      if ((block.courseLabel?.trim().length ?? 0) > 240)
        issues.push({
          severity: 'error',
          scope: label,
          message: 'Course labels must be 240 characters or fewer.',
        });
      if ((block.room?.trim().length ?? 0) > 80)
        issues.push({
          severity: 'error',
          scope: label,
          message: 'Rooms must be 80 characters or fewer.',
        });
      if (start !== null && end !== null && end > start && end - start > 180)
        issues.push({
          severity: 'warning',
          scope: label,
          message: `Unusually long ${end - start}-minute block; confirm this outlier is intentional.`,
        });
      const schoolDayStart = configuredSchoolDayStart ?? 0;
      const schoolDayEnd = configuredSchoolDayEnd ?? 1_440;
      if (
        enforcePublishedSemantics &&
        start !== null &&
        end !== null &&
        (start < schoolDayStart || end > schoolDayEnd)
      ) {
        issues.push({
          severity: 'warning',
          scope: label,
          message: 'Block falls outside the configured school day; confirm this is intentional.',
        });
      }
      const key = `${block.name.trim().toLowerCase()}|${block.startTime}|${block.endTime}`;
      if (enforcePublishedSemantics && seen.has(key))
        issues.push({
          severity: 'error',
          scope: label,
          message: 'Duplicate block must be resolved.',
        });
      seen.add(key);
      if (enforcePublishedSemantics && start !== null && end !== null) {
        const overlap = ordered.slice(0, index).find((candidate) => {
          const candidateStart = timeToMinutes(candidate.startTime);
          const candidateEnd = timeToMinutes(candidate.endTime);
          return (
            candidateStart !== null &&
            candidateEnd !== null &&
            start < candidateEnd &&
            candidateStart < end
          );
        });
        if (overlap)
          issues.push({ severity: 'error', scope: label, message: `Overlaps ${overlap.name}.` });
      }
    }
  };

  for (const template of data.templates) {
    if (!template.name.trim())
      issues.push({ severity: 'error', scope: 'Template', message: 'Template name is required.' });
    if (template.name.trim().length > 160)
      issues.push({
        severity: 'error',
        scope: `Template ${template.name}`,
        message: 'Template names must be 160 characters or fewer.',
      });
    if ((template.description?.trim().length ?? 0) > 1_000)
      issues.push({
        severity: 'error',
        scope: `Template ${template.name}`,
        message: 'Template descriptions must be 1,000 characters or fewer.',
      });
    if (template.isActive && template.blocks.length === 0)
      issues.push({
        severity: 'error',
        scope: `Template ${template.name}`,
        message: 'Every active template must contain at least one block.',
      });
    validateBlocks(template.blocks, template.name || 'Template', template.isActive);
    if (template.msBlocks)
      validateBlocks(
        template.msBlocks,
        `${template.name || 'Template'} (Middle School)`,
        template.isActive,
      );
  }
  const templateNames = new Set<string>();
  for (const template of data.templates) {
    const key = template.name.trim().toLowerCase();
    if (templateNames.has(key))
      issues.push({
        severity: 'error',
        scope: `Template ${template.name}`,
        message: 'Template names must be unique.',
      });
    templateNames.add(key);
  }

  for (const day of data.calendar) {
    if (!markerIds.has(day.markerId))
      issues.push({
        severity: 'error',
        scope: day.date,
        message: 'Assigned day marker no longer exists.',
      });
    const marker = data.markers.find((candidate) => candidate.id === day.markerId);
    if (marker && !marker.isActive)
      issues.push({
        severity: 'error',
        scope: day.date,
        message: `Uses archived marker ${marker.code}.`,
      });
    const template = day.templateId
      ? data.templates.find((candidate) => candidate.id === day.templateId)
      : undefined;
    if (day.templateId && !templateIds.has(day.templateId))
      issues.push({
        severity: 'error',
        scope: day.date,
        message: 'Assigned schedule template no longer exists.',
      });
    if (template && !template.isActive)
      issues.push({
        severity: 'error',
        scope: day.date,
        message: 'Published calendar days cannot use archived templates.',
      });
    if (marker?.isSchoolDay && !day.templateId && day.overrideBlocks === undefined)
      issues.push({
        severity: 'error',
        scope: day.date,
        message: 'Every school day needs a template or a one-off override.',
      });
    if (
      marker &&
      !marker.isSchoolDay &&
      (Boolean(day.templateId) || Boolean(day.overrideBlocks?.length))
    )
      issues.push({
        severity: 'error',
        scope: day.date,
        message: 'No-school days cannot publish schedule blocks.',
      });
    if ((day.note?.trim().length ?? 0) > 1_000)
      issues.push({
        severity: 'error',
        scope: day.date,
        message: 'Calendar notes must be 1,000 characters or fewer.',
      });
    if ((day.noSchoolReason?.trim().length ?? 0) > 500)
      issues.push({
        severity: 'error',
        scope: day.date,
        message: 'No-school reasons must be 500 characters or fewer.',
      });
    if (day.overrideBlocks !== undefined)
      validateBlocks(day.overrideBlocks, `Override ${day.date}`, true);
  }

  const weeks = new Map<string, Set<string>>();
  for (const day of data.calendar) {
    const value = new Date(`${day.date}T00:00:00Z`);
    if (Number.isNaN(value.getTime())) continue;
    const monday = new Date(value);
    const weekday = monday.getUTCDay();
    monday.setUTCDate(monday.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
    const weekStart = monday.toISOString().slice(0, 10);
    const dates = weeks.get(weekStart) ?? new Set<string>();
    dates.add(day.date);
    weeks.set(weekStart, dates);
  }
  if (weeks.size === 0) {
    issues.push({
      severity: 'error',
      scope: 'Calendar',
      message: 'At least one complete Monday-to-Sunday week is required.',
    });
  }
  for (const [weekStart, dates] of weeks) {
    const monday = new Date(`${weekStart}T00:00:00Z`);
    const expected = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setUTCDate(date.getUTCDate() + index);
      return date.toISOString().slice(0, 10);
    });
    if (expected.some((date) => !dates.has(date))) {
      issues.push({
        severity: 'error',
        scope: `Week of ${weekStart}`,
        message: 'Every published week must contain all seven Monday-to-Sunday dates.',
      });
    }
  }

  for (const link of data.quickLinks) {
    if (!link.label.trim())
      issues.push({ severity: 'error', scope: 'Quick link', message: 'Link label is required.' });
    if (link.label.trim().length > 100)
      issues.push({
        severity: 'error',
        scope: `Quick link ${link.label}`,
        message: 'Quick-link labels must be 100 characters or fewer.',
      });
    if (link.url.trim().length > 2_048)
      issues.push({
        severity: 'error',
        scope: `Quick link ${link.label}`,
        message: 'Quick-link URLs must be 2,048 characters or fewer.',
      });
    if ((link.icon?.trim().length ?? 0) > 80)
      issues.push({
        severity: 'error',
        scope: `Quick link ${link.label}`,
        message: 'Quick-link icon keys must be 80 characters or fewer.',
      });
    const message = validateHttpsUrl(link.url);
    if (message)
      issues.push({ severity: 'error', scope: `Quick link ${link.label || link.id}`, message });
  }
  const linkLabels = new Set<string>();
  for (const link of data.quickLinks) {
    const key = link.label.trim();
    if (linkLabels.has(key))
      issues.push({
        severity: 'error',
        scope: `Quick link ${link.label}`,
        message: 'Quick-link labels must be unique.',
      });
    linkLabels.add(key);
  }

  const themeNames = new Set<string>();
  for (const theme of data.themes) {
    const key = theme.name.trim().toLowerCase();
    if (!theme.name.trim())
      issues.push({
        severity: 'error',
        scope: `Theme ${theme.id}`,
        message: 'Theme name is required.',
      });
    if (theme.name.trim().length > 100)
      issues.push({
        severity: 'error',
        scope: `Theme ${theme.name}`,
        message: 'Theme names must be 100 characters or fewer.',
      });
    if (themeNames.has(key))
      issues.push({
        severity: 'error',
        scope: `Theme ${theme.name}`,
        message: 'Theme names must be unique.',
      });
    themeNames.add(key);
    const colors = Object.values(theme.tokens);
    if (colors.some((color) => !HEX_COLOR.test(color)))
      issues.push({
        severity: 'error',
        scope: `Theme ${theme.name}`,
        message: 'Every theme token must be a six-digit hex color.',
      });
    if (theme.isEnabled && contrastRatio(theme.tokens.primaryText, theme.tokens.background) < 4.5)
      issues.push({
        severity: 'error',
        scope: `Theme ${theme.name}`,
        message: 'Primary text needs at least 4.5:1 contrast on the background.',
      });
    if (theme.isEnabled && contrastRatio(theme.tokens.primaryText, theme.tokens.surface) < 4.5)
      issues.push({
        severity: 'error',
        scope: `Theme ${theme.name}`,
        message: 'Primary text needs at least 4.5:1 contrast on surfaces.',
      });
    if (theme.isEnabled && contrastRatio(theme.tokens.secondaryText, theme.tokens.background) < 4.5)
      issues.push({
        severity: 'error',
        scope: `Theme ${theme.name}`,
        message: 'Secondary text needs at least 4.5:1 contrast on the background.',
      });
  }

  if (!data.settings.schoolName.trim())
    issues.push({
      severity: 'error',
      scope: 'School settings',
      message: 'School name is required.',
    });
  if (configuredSchoolDayStart === null || configuredSchoolDayEnd === null)
    issues.push({
      severity: 'error',
      scope: 'School settings',
      message: 'School-day bounds must use 24-hour HH:mm times.',
    });
  else if (configuredSchoolDayEnd <= configuredSchoolDayStart)
    issues.push({
      severity: 'error',
      scope: 'School settings',
      message: 'School-day end must be after school-day start.',
    });
  if (data.settings.timezone !== 'America/New_York')
    issues.push({
      severity: 'warning',
      scope: 'School settings',
      message: 'Example Academy schedules should use America/New_York.',
    });
  return issues;
};
