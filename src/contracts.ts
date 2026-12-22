// Copyright 2026 DarxJason
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from 'zod';

const isRealIsoDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  return (
    date.getUTCFullYear() === Number(yearText) &&
    date.getUTCMonth() + 1 === Number(monthText) &&
    date.getUTCDate() === Number(dayText)
  );
};

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date in YYYY-MM-DD format')
  .refine(isRealIsoDate, 'Expected a real calendar date');

export const TimeOfDaySchema = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Expected a time in 24-hour HH:mm format');

export const EntityIdSchema = z.string().trim().min(1).max(160);

export const ScheduleBlockTypeSchema = z.enum([
  'class',
  'passing',
  'lunch',
  'advisory',
  'assembly',
  'exam',
  'break',
  'special',
]);
export type ScheduleBlockType = z.infer<typeof ScheduleBlockTypeSchema>;

export const ScheduleBlockSchema = z
  .object({
    id: EntityIdSchema,
    name: z.string().trim().min(1).max(240),
    period: z.string().trim().min(1).max(40).optional(),
    courseLabel: z.string().trim().min(1).max(240).optional(),
    type: ScheduleBlockTypeSchema,
    startTime: TimeOfDaySchema,
    endTime: TimeOfDaySchema,
    room: z.string().trim().min(1).max(80).optional(),
    sortOrder: z.number().int().min(0).max(1_000_000),
  })
  .strict()
  .refine((block) => block.endTime > block.startTime, {
    message: 'Block end time must be after its start time',
    path: ['endTime'],
  });
export type ScheduleBlock = z.infer<typeof ScheduleBlockSchema>;
