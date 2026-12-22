import { describe, expect, it } from 'vitest';
import { cloneAdminData } from '../domain/model';
import { DEMO_ADMIN_DATA } from '../domain/demoData';
import { parseRecovery, recoveryKey, type DraftRecovery } from './recovery';

describe('local recovery boundary', () => {
  it('preserves unfinished fields and editor inputs without persisting credentials', () => {
    const draft = cloneAdminData(DEMO_ADMIN_DATA);
    draft.templates[0]!.name = '';
    draft.templates[0]!.blocks[0]!.startTime = '';
    const record: DraftRecovery = {
      version: 1,
      baselineSavedAt: null,
      draft,
      dirty: true,
      editor: {
        publishSummary: 'In progress',
        override: { date: '2026-10-03', blocks: draft.templates[0]!.blocks, changed: true },
      },
    };
    expect(parseRecovery(JSON.stringify(record), draft.settings.schoolId)).toEqual(record);
    expect(JSON.stringify(record)).not.toMatch(/access_token|refresh_token/);
  });
  it('isolates accounts, schools, and demo/production repositories', () => {
    expect(recoveryKey('demo', 'a', 'school')).not.toBe(recoveryKey('supabase', 'a', 'school'));
    expect(recoveryKey('demo', 'a', 'school')).not.toBe(recoveryKey('demo', 'b', 'school'));
    expect(recoveryKey('demo', 'a', 'school')).not.toBe(recoveryKey('demo', 'a', 'other'));
  });
  it('rejects corrupt data and strips invalid calendar selections and unexpected metadata', () => {
    expect(parseRecovery('{broken', 'school')).toBeNull();
    const record = {
      version: 1,
      baselineSavedAt: null,
      dirty: true,
      draft: DEMO_ADMIN_DATA,
      editor: {
        calendar: { view: 'month', anchor: '2026-99-99', selectedDate: '2026-10-03' },
        access_token: 'do-not-keep',
      },
    };
    const recovered = parseRecovery(JSON.stringify(record), DEMO_ADMIN_DATA.settings.schoolId)!;
    expect(recovered.editor).toEqual({});
    expect(parseRecovery(JSON.stringify(record), 'another-school')).toBeNull();
    expect(
      parseRecovery(
        JSON.stringify({
          ...record,
          draft: { ...DEMO_ADMIN_DATA, templates: [{ blocks: 'broken' }] },
        }),
        DEMO_ADMIN_DATA.settings.schoolId,
      ),
    ).toBeNull();
  });
});
