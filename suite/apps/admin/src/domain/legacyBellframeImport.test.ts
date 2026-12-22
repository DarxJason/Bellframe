import { describe, expect, it } from 'vitest';
import { DEMO_ADMIN_DATA } from './demoData';
import { addMiddleSchoolSchedules, importLegacyBellframeSchedules } from './legacyBellframeImport';

const makeIds = () => {
  let index = 0;
  return (prefix: string) => `${prefix}-${++index}`;
};

describe('previous Bellframe schedule import', () => {
  it('adds all legacy day types and templates without changing the calendar', () => {
    const current = structuredClone(DEMO_ADMIN_DATA);
    current.markers = [];
    current.templates = [];
    const originalCalendar = structuredClone(current.calendar);

    const result = importLegacyBellframeSchedules(current, makeIds());

    expect(result.addedMarkers).toBe(9);
    expect(result.addedTemplates).toBe(8);
    expect(result.data.markers.map((marker) => marker.code)).toEqual([
      'A',
      'B',
      'C',
      'P',
      'V',
      'E',
      'I',
      'Z',
      'N',
    ]);
    expect(result.data.markers.find((marker) => marker.code === 'E')?.name).toBe('Exam Day');
    expect(result.data.templates.map((template) => template.name)).toEqual([
      'A Schedule',
      'B Schedule',
      'C Schedule',
      'P Schedule',
      'V Schedule',
      'E Schedule',
      'I Schedule',
      'Z Schedule',
    ]);
    expect(
      result.data.templates.find((template) => template.name === 'A Schedule')?.blocks,
    ).toHaveLength(8);
    expect(
      result.data.templates.find((template) => template.name === 'E Schedule')?.blocks,
    ).toHaveLength(3);
    expect(result.data.calendar).toEqual(originalCalendar);
  });

  it('is additive and idempotent when matching marker codes or template names exist', () => {
    const existing = structuredClone(DEMO_ADMIN_DATA);
    const existingMarker = existing.markers[0]!;
    const existingTemplate = existing.templates[0]!;
    existing.markers = [{ ...existingMarker, name: 'My custom A marker' }];
    existing.templates = [{ ...existingTemplate, name: 'a schedule' }];

    const first = importLegacyBellframeSchedules(existing, makeIds());
    const second = importLegacyBellframeSchedules(first.data, makeIds());

    expect(first.addedMarkers).toBe(8);
    expect(first.addedTemplates).toBe(7);
    expect(first.data.markers[0]?.name).toBe('My custom A marker');
    expect(first.data.templates[0]?.id).toBe(existingTemplate.id);
    expect(second.addedMarkers).toBe(0);
    expect(second.addedTemplates).toBe(0);
    expect(second.data).toEqual(first.data);
  });
});

describe('Middle School setup', () => {
  const legacyTemplate = (name: string, blockNames: string[]) => ({
    id: `template-${name}`,
    name,
    isActive: true,
    blocks: blockNames.map((blockName, index) => ({
      id: `${name}-${index}`,
      name: blockName,
      type: 'special' as const,
      startTime: `0${8 + index}:00`,
      endTime: `0${8 + index}:30`,
      sortOrder: index,
    })),
  });

  it('cleans combined labels and adds website or copied Middle School times', () => {
    const current = structuredClone(DEMO_ADMIN_DATA);
    current.templates = [
      legacyTemplate('A Schedule', ['Period 5P US/MS Lunch (end 13:00)', 'Lunch US/ 5P MS']),
      legacyTemplate('V Schedule', ['Period 1P']),
    ];

    const result = addMiddleSchoolSchedules(current, makeIds());
    const [a, v] = result.data.templates;

    expect(a?.blocks.map((block) => [block.name, block.type, block.period])).toEqual([
      ['Period 5P', 'class', '5P'],
      ['Lunch', 'lunch', undefined],
    ]);
    expect(a?.msBlocks?.find((block) => block.type === 'lunch')).toMatchObject({
      startTime: '11:30',
      endTime: '12:00',
    });
    expect(a?.msBlocks?.some((block) => block.name === 'Study Period')).toBe(false);
    expect(v?.msBlocks?.map((block) => block.name)).toEqual(['Period 1P']);
    expect(v?.msBlocks?.[0]?.id).not.toBe(v?.blocks[0]?.id);
    expect(result.fromWebsite).toEqual(['A Schedule']);
    expect(result.copiedFromUpperSchool).toEqual(['V Schedule']);
    expect(result.cleanedLabels).toBe(2);
  });

  it('handles production labels, Project Expo naming, and unnumbered periods', () => {
    const current = structuredClone(DEMO_ADMIN_DATA);
    const block = (name: string, type: 'class' | 'special' | 'advisory', index: number) => ({
      id: `${name}-${index}`,
      name,
      type,
      startTime: `${String(8 + index).padStart(2, '0')}:00`,
      endTime: `${String(8 + index).padStart(2, '0')}:30`,
      sortOrder: index,
    });
    current.templates = [
      {
        id: 'c',
        name: 'C Schedule',
        isActive: true,
        blocks: [
          block('Period 2', 'class', 0),
          block('US Workshop / MS Advisory', 'special', 1),
          block('Studio US / Lunch MS', 'special', 2),
          block('Lunch US / Studio MS', 'special', 3),
        ],
      },
      {
        id: 'a',
        name: 'A Schedule',
        isActive: true,
        blocks: [
          block('Period 5 US/MS Lunch (end 13:00)', 'special', 0),
          block('Lunch US/ Period 5 MS', 'special', 1),
        ],
      },
      { id: 'p', name: 'Project Expo', isActive: true, blocks: [block('Period 1', 'class', 0)] },
    ];

    const result = addMiddleSchoolSchedules(current, makeIds());
    const [c, a, p] = result.data.templates;

    expect(c?.blocks.map((item) => [item.name, item.type, item.period])).toEqual([
      ['Period 2', 'class', '2'],
      ['Workshop', 'special', undefined],
      ['Studio', 'special', undefined],
      ['Lunch', 'lunch', undefined],
    ]);
    expect(a?.blocks.map((item) => [item.name, item.type, item.period])).toEqual([
      ['Period 5', 'class', '5'],
      ['Lunch', 'lunch', undefined],
    ]);
    expect(result.fromWebsite).toEqual(['C Schedule', 'A Schedule', 'Project Expo']);
    expect(p?.msBlocks?.find((item) => item.type === 'lunch')?.startTime).toBe('11:25');
    expect(p?.msBlocks?.find((item) => item.type === 'class')).toMatchObject({
      name: 'Period 1',
      period: '1',
    });
    expect(result.cleanedLabels).toBe(7);
  });

  it('keeps Middle School times that already exist', () => {
    const current = structuredClone(DEMO_ADMIN_DATA);
    const result = addMiddleSchoolSchedules(current, makeIds());
    const before = current.templates.find((template) => template.id === 'demo-template-a');
    const after = result.data.templates.find((template) => template.id === 'demo-template-a');
    expect(after?.msBlocks).toEqual(before?.msBlocks);
  });
});
