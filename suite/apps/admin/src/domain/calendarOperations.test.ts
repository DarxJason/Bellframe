import { describe, expect, it } from 'vitest';
import { assignRange, dateRange } from './calendarOperations';
import { cloneAdminData } from './model';
import { DEMO_ADMIN_DATA } from './demoData';

describe('exact calendar assignments', () => {
  it('includes every date across both daylight-saving transitions and year boundaries', () => {
    expect(dateRange('2026-03-07', '2026-03-10')).toEqual([
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
      '2026-03-10',
    ]);
    expect(dateRange('2026-10-31', '2026-11-03')).toHaveLength(4);
    expect(dateRange('2026-12-31', '2027-01-01')).toEqual(['2026-12-31', '2027-01-01']);
    expect(dateRange('2028-02-28', '2028-03-01')).toHaveLength(3);
  });
  it('rejects reversed, invalid, and oversized ranges instead of truncating', () => {
    expect(dateRange('2026-01-01', '2027-01-01')).toHaveLength(366);
    expect(dateRange('2026-01-01', '2027-01-02')).toBeNull();
    expect(dateRange('2026-02-30', '2026-03-01')).toBeNull();
    expect(dateRange('2026-03-02', '2026-03-01')).toBeNull();
    expect(dateRange('', '')).toBeNull();
  });
  it('distinguishes keep from clear and removes overrides when assigning a template', () => {
    const data = cloneAdminData(DEMO_ADMIN_DATA);
    const marker = data.markers.find((item) => item.isSchoolDay)!;
    const date = '2026-03-08';
    data.calendar = [
      {
        date,
        markerId: marker.id,
        templateId: data.templates[0]!.id,
        overrideBlocks: data.templates[0]!.blocks,
        note: 'Keep this note',
        draftState: 'draft',
      },
    ];
    expect(assignRange(data, [date], marker.id, 'keep').calendar[0]?.overrideBlocks).toBeDefined();
    const cleared = assignRange(data, [date], marker.id, '').calendar[0]!;
    expect(cleared.templateId).toBeUndefined();
    expect(cleared.overrideBlocks).toBeUndefined();
    expect(cleared.note).toBe('Keep this note');
    const assigned = assignRange(data, [date], marker.id, data.templates[1]!.id).calendar[0]!;
    expect(assigned.templateId).toBe(data.templates[1]!.id);
    expect(assigned.overrideBlocks).toBeUndefined();
    const noSchool = data.markers.find((item) => !item.isSchoolDay)!;
    expect(assignRange(data, [date], noSchool.id, 'keep').calendar[0]?.templateId).toBeUndefined();
  });
});
