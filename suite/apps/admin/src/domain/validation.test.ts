import { describe, expect, it } from 'vitest';
import { DEMO_ADMIN_DATA } from './demoData';
import {
  contrastRatio,
  validateAdminData,
  validateHttpsUrl,
  validateScheduleBlockTimes,
} from './validation';

describe('admin draft validation', () => {
  it('accepts the complete demo publication baseline', () => {
    expect(
      validateAdminData(structuredClone(DEMO_ADMIN_DATA)).filter(
        (issue) => issue.severity === 'error',
      ),
    ).toEqual([]);
  });

  it('reports invalid times across archived templates, middle school blocks, and overrides', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    const template = data.templates[0]!;
    template.isActive = false;
    template.blocks[0]!.endTime = template.blocks[0]!.startTime;
    template.msBlocks = [{ ...template.blocks[0]!, name: 'MS block', startTime: '25:00' }];
    data.calendar[0]!.overrideBlocks = [
      { ...template.blocks[0]!, name: 'Override block', startTime: '10:00', endTime: '09:00' },
    ];

    expect(validateScheduleBlockTimes(data)).toEqual([
      expect.objectContaining({
        scope: `${template.name} / ${template.blocks[0]!.name}`,
        message: 'End time must be after start time.',
      }),
      expect.objectContaining({
        scope: `${template.name} (Middle School) / MS block`,
        message: 'Use 24-hour HH:mm times.',
      }),
      expect.objectContaining({
        scope: `Override ${data.calendar[0]!.date} / Override block`,
        message: 'End time must be after start time.',
      }),
    ]);
    expect(
      validateAdminData(data).filter(
        (issue) => issue.message === 'End time must be after start time.',
      ),
    ).toHaveLength(2);
  });

  it('keeps long valid block durations as warnings', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    const block = data.templates[0]!.blocks[0]!;
    block.startTime = '06:00';
    block.endTime = '10:00';

    expect(validateScheduleBlockTimes(data)).toEqual([]);
    expect(
      validateAdminData(data).some(
        (issue) => issue.severity === 'warning' && issue.message.includes('Unusually long'),
      ),
    ).toBe(true);
  });

  it('rejects unsafe and malformed quick-link protocols', () => {
    expect(validateHttpsUrl('https://www.school.example/')).toBeNull();
    expect(validateHttpsUrl('http://www.school.example/')).toMatch(/https/);
    expect(validateHttpsUrl('javascript:alert(1)')).toMatch(/https/);
    expect(validateHttpsUrl('https://user:secret@school.example/')).toMatch(/credentials/);
    expect(validateHttpsUrl(' HTTPS://www.school.example/ ')).toBeNull();
    expect(validateHttpsUrl('HTTPS://www.school.example/')).toBeNull();
    expect(validateHttpsUrl('https:///foo')).toMatch(/valid/);
    expect(validateHttpsUrl('https://localhost:8443/tools')).toBeNull();
    expect(validateHttpsUrl('https://0.2.3.4/tools')).toBeNull();
    expect(validateHttpsUrl('https://127.0.0.1/tools')).toBeNull();
    expect(validateHttpsUrl('https://[::1]/tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://xn--mnich-kva.example/tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://münich.example/tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://bad_host.example/tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://example.com./tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://999.1.1.1/tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://09.2.3.4/tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://a1.2.3.4/tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://example.0x1/tools')).toMatch(/valid/);
    expect(validateHttpsUrl('https://1.2.3.example/tools')).toBeNull();
    expect(validateHttpsUrl('not a url')).toMatch(/valid/);
  });

  it('blocks overlaps but treats schedule gaps as implicit passing time', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.templates = [
      {
        id: 'test-template',
        name: 'Validation template',
        isActive: true,
        blocks: [
          {
            id: 'first',
            name: 'First',
            type: 'class',
            startTime: '08:00',
            endTime: '08:50',
            sortOrder: 0,
          },
          {
            id: 'overlap',
            name: 'Overlap',
            type: 'class',
            startTime: '08:45',
            endTime: '09:10',
            sortOrder: 1,
          },
          {
            id: 'gap',
            name: 'After gap',
            type: 'class',
            startTime: '09:30',
            endTime: '10:00',
            sortOrder: 2,
          },
        ],
      },
    ];
    data.calendar = [];
    const issues = validateAdminData(data);
    expect(
      issues.some((issue) => issue.severity === 'error' && issue.message.includes('Overlaps')),
    ).toBe(true);
    expect(issues.some((issue) => issue.message.includes('gap'))).toBe(false);
  });

  it('checks controlled theme token contrast', () => {
    expect(contrastRatio('#13213c', '#ffffff')).toBeGreaterThan(4.5);
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.themes[0] = {
      ...data.themes[0]!,
      tokens: { ...data.themes[0]!.tokens, primaryText: '#eeeeee', background: '#ffffff' },
    };
    expect(
      validateAdminData(data).some(
        (issue) => issue.severity === 'error' && issue.scope.startsWith('Theme'),
      ),
    ).toBe(true);
  });

  it('blocks partial calendar weeks', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.calendar.pop();
    expect(
      validateAdminData(data).some(
        (issue) => issue.severity === 'error' && issue.message.includes('all seven'),
      ),
    ).toBe(true);
  });

  it('treats schedule bounds as advisory while retaining theme contrast errors', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.templates[0]!.blocks[0] = { ...data.templates[0]!.blocks[0]!, startTime: '07:59' };
    data.themes[0] = {
      ...data.themes[0]!,
      tokens: { ...data.themes[0]!.tokens, secondaryText: '#eeeeee' },
    };
    const issues = validateAdminData(data);
    expect(
      issues.some(
        (issue) => issue.severity === 'warning' && issue.message.includes('configured school day'),
      ),
    ).toBe(true);
    expect(
      issues.some(
        (issue) => issue.severity === 'error' && issue.message.includes('configured school day'),
      ),
    ).toBe(false);
    expect(
      issues.some(
        (issue) => issue.severity === 'error' && issue.message.includes('Secondary text'),
      ),
    ).toBe(true);
  });

  it('reports very long blocks as suggestions instead of errors', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.templates[0]!.blocks[0] = {
      ...data.templates[0]!.blocks[0]!,
      startTime: '06:00',
      endTime: '23:59',
    };

    const blockIssues = validateAdminData(data).filter((issue) =>
      issue.scope.includes(data.templates[0]!.blocks[0]!.name),
    );

    expect(blockIssues.some((issue) => issue.message.includes('Unusually long'))).toBe(true);
    expect(blockIssues.some((issue) => issue.message.includes('configured school day'))).toBe(true);
    expect(blockIssues.every((issue) => issue.severity === 'warning')).toBe(true);
  });

  it('validates one-off override blocks with the same publish rules', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.calendar[0] = {
      ...data.calendar[0]!,
      overrideBlocks: [
        {
          id: 'override-one',
          name: 'Duplicate',
          type: 'class',
          startTime: '07:30',
          endTime: '08:30',
          sortOrder: 0,
        },
        {
          id: 'override-two',
          name: 'Duplicate',
          type: 'class',
          startTime: '07:30',
          endTime: '08:30',
          sortOrder: 1,
        },
      ],
    };
    const issues = validateAdminData(data);
    expect(
      issues.some(
        (issue) =>
          issue.severity === 'error' &&
          issue.scope.startsWith(`Override ${data.calendar[0]!.date}`) &&
          issue.message.includes('Duplicate'),
      ),
    ).toBe(true);
    expect(
      issues.some((issue) => issue.severity === 'error' && issue.message.includes('Overlaps')),
    ).toBe(true);
    expect(
      issues.some(
        (issue) => issue.severity === 'warning' && issue.message.includes('configured school day'),
      ),
    ).toBe(true);
  });

  it('blocks calendar assignments the database cannot publish', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.markers[0] = { ...data.markers[0]!, isActive: false };
    data.templates[0] = { ...data.templates[0]!, isActive: false };
    data.templates.push({ id: 'empty-template', name: 'Empty', isActive: true, blocks: [] });
    data.calendar[0] = { ...data.calendar[0]!, templateId: undefined, overrideBlocks: undefined };
    data.calendar[1] = { ...data.calendar[1]!, templateId: data.templates[0].id };
    data.calendar[5] = { ...data.calendar[5]!, templateId: data.templates[1]?.id };
    const errors = validateAdminData(data)
      .filter((issue) => issue.severity === 'error')
      .map((issue) => issue.message);
    expect(errors).toContain('Every school day needs a template or a one-off override.');
    expect(errors).toContain('Published calendar days cannot use archived templates.');
    expect(errors).toContain('No-school days cannot publish schedule blocks.');
    expect(errors).toContain('Every active template must contain at least one block.');
    expect(errors.some((message) => message.includes('archived marker'))).toBe(true);
  });

  it('blocks missing or reversed school-day settings', () => {
    const missing = structuredClone(DEMO_ADMIN_DATA);
    missing.settings.schoolDayStart = '';
    expect(
      validateAdminData(missing).some(
        (issue) => issue.severity === 'error' && issue.message.includes('HH:mm'),
      ),
    ).toBe(true);

    const reversed = structuredClone(DEMO_ADMIN_DATA);
    reversed.settings.schoolDayStart = '17:00';
    reversed.settings.schoolDayEnd = '08:00';
    expect(
      validateAdminData(reversed).some(
        (issue) => issue.severity === 'error' && issue.message.includes('end must be after'),
      ),
    ).toBe(true);
  });

  it('blocks entity keys that the database requires to be unique', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.markers.push({
      ...data.markers[0]!,
      id: 'duplicate-marker',
      code: data.markers[0]!.code.toLowerCase(),
    });
    data.templates.push({
      ...data.templates[0]!,
      id: 'duplicate-template',
      name: data.templates[0]!.name.toUpperCase(),
    });
    data.quickLinks.push({
      ...data.quickLinks[0]!,
      id: 'duplicate-link',
      label: ` ${data.quickLinks[0]!.label} `,
    });
    data.themes.push({
      ...data.themes[0]!,
      id: 'duplicate-theme',
      name: data.themes[0]!.name.toLowerCase(),
    });
    const messages = validateAdminData(data)
      .filter((issue) => issue.severity === 'error')
      .map((issue) => issue.message);
    expect(messages).toContain('Marker codes must be unique.');
    expect(messages).toContain('Template names must be unique.');
    expect(messages).toContain('Quick-link labels must be unique.');
    expect(messages).toContain('Theme names must be unique.');
  });

  it('blocks editable values beyond database field bounds', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.markers[0] = { ...data.markers[0]!, name: 'M'.repeat(121) };
    data.templates[0] = { ...data.templates[0]!, description: 'D'.repeat(1_001) };
    data.quickLinks[0] = { ...data.quickLinks[0]!, icon: 'I'.repeat(81) };
    data.themes[0] = { ...data.themes[0]!, name: '' };
    const messages = validateAdminData(data)
      .filter((issue) => issue.severity === 'error')
      .map((issue) => issue.message);
    expect(messages).toContain('Marker names must be 120 characters or fewer.');
    expect(messages).toContain('Template descriptions must be 1,000 characters or fewer.');
    expect(messages).toContain('Quick-link icon keys must be 80 characters or fewer.');
    expect(messages).toContain('Theme name is required.');
  });

  it('does not apply publish-only block semantics to archived templates', () => {
    const data = structuredClone(DEMO_ADMIN_DATA);
    data.templates.push({
      id: 'archived-template',
      name: 'Archived template',
      isActive: false,
      blocks: [
        {
          id: 'archived-one',
          name: 'Old block',
          type: 'class',
          startTime: '07:00',
          endTime: '08:30',
          sortOrder: 0,
        },
        {
          id: 'archived-two',
          name: 'Old block',
          type: 'class',
          startTime: '07:00',
          endTime: '08:30',
          sortOrder: 1,
        },
      ],
    });
    expect(
      validateAdminData(data).filter(
        (issue) => issue.severity === 'error' && issue.scope.startsWith('Archived template'),
      ),
    ).toEqual([]);
  });
});
