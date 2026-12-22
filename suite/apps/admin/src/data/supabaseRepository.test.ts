import { describe, expect, it } from 'vitest';
import {
  collectPagedRows,
  markCalendarDraftStates,
  mapBlockRow,
  mapRoleRow,
  mapThemeRow,
  msBlocksFor,
  parsePublishResult,
} from './supabaseRepository';
import { DEMO_ADMIN_DATA } from '../domain/demoData';

describe('Supabase migration row mappings', () => {
  it('maps block_type and time columns from api.schedule_blocks', () => {
    expect(
      mapBlockRow({
        id: '10000000-0000-4000-8000-000000000004',
        name: 'Lunch',
        block_type: 'lunch',
        start_time: '11:00:00',
        end_time: '12:00:00',
        sort_order: 20,
      }),
    ).toMatchObject({ type: 'lunch', startTime: '11:00', endTime: '12:00', sortOrder: 20 });
  });

  it('maps the exact extension theme color columns', () => {
    const theme = mapThemeRow({
      id: '10000000-0000-4000-8000-000000000004',
      name: 'Ocean',
      preset_key: 'nord',
      is_enabled: true,
      sort_order: 4,
      accent_color: '#3157a4',
      background_color: '#ffffff',
      surface_color: '#f7f9fc',
      primary_text_color: '#13213c',
      secondary_text_color: '#5c667a',
      border_color: '#d7dce5',
      success_color: '#18794e',
      warning_color: '#9a6700',
      error_color: '#b42318',
    });
    expect(theme.name).toBe('Ocean');
    expect(theme.presetKey).toBe('nord');
    expect(theme.tokens.primaryText).toBe('#13213c');
    expect(theme.tokens.secondaryText).toBe('#5c667a');
    expect(theme.isEnabled).toBe(true);
  });

  it('maps school_memberships roles and status', () => {
    expect(
      mapRoleRow(
        {
          id: 'membership',
          user_id: 'user',
          role: 'admin',
          status: 'active',
          granted_at: '2026-07-14T20:00:00.000Z',
        },
        'admin@school.example',
      ),
    ).toEqual({
      id: 'membership',
      userId: 'user',
      email: 'admin@school.example',
      role: 'admin',
      status: 'active',
      createdAt: '2026-07-14T20:00:00.000Z',
    });
  });

  it('restores draft calendar state by comparing saved rows to the publication', () => {
    const published = structuredClone(DEMO_ADMIN_DATA);
    const draft = structuredClone(DEMO_ADMIN_DATA);
    draft.calendar[0] = { ...draft.calendar[0]!, note: 'Unpublished note', draftState: 'clean' };
    draft.calendar[1] = { ...draft.calendar[1]!, draftState: 'clean' };

    const restored = markCalendarDraftStates(draft, published);
    expect(restored.calendar[0]?.draftState).toBe('draft');
    expect(restored.calendar[1]?.draftState).toBe('published');
  });

  it('marks template days as draft when only Middle School times change', () => {
    const published = structuredClone(DEMO_ADMIN_DATA);
    const draft = structuredClone(DEMO_ADMIN_DATA);
    const templateA = draft.templates.find((template) => template.id === 'demo-template-a')!;
    templateA.msBlocks = templateA.msBlocks!.map((block) =>
      block.type === 'lunch' ? { ...block, endTime: '12:25' } : block,
    );
    draft.calendar = draft.calendar.map((day) => ({ ...day, draftState: 'clean' }));

    const restored = markCalendarDraftStates(draft, published);
    expect(restored.calendar[0]?.draftState).toBe('draft');
    expect(restored.calendar[2]?.draftState).toBe('published');
  });

  it('separates Upper and Middle School rows by division', () => {
    const row = (id: string, division: string | null) => ({
      id,
      template_id: 'template',
      name: id,
      block_type: 'class',
      start_time: '08:00:00',
      end_time: '09:00:00',
      sort_order: 0,
      division,
    });
    expect(msBlocksFor([row('us', null), row('ms', 'ms')], 'template')).toMatchObject({
      msBlocks: [{ id: 'ms' }],
    });
    expect(msBlocksFor([row('us', null)], 'template')).toEqual({});
  });

  it('loads every row when a draft section exceeds the Data API row cap', async () => {
    const source = Array.from({ length: 1_205 }, (_, index) => ({
      id: `row-${index}`,
      sort_order: index,
    }));
    const requests: Array<[number, number]> = [];
    const rows = await collectPagedRows((from, to) => {
      requests.push([from, to]);
      return Promise.resolve({ data: source.slice(from, to + 1), error: null });
    });

    expect(rows).toHaveLength(1_205);
    expect(rows[1_204]?.id).toBe('row-1204');
    expect(requests).toEqual([
      [0, 499],
      [500, 999],
      [1000, 1499],
    ]);
  });

  it('requires the exact publication RPC result contract', () => {
    expect(
      parsePublishResult({
        version: '4',
        publishedAt: '2026-07-14T21:00:00.000Z',
        publishedBy: '10000000-0000-4000-8000-000000000003',
      }),
    ).toEqual({
      version: '4',
      publishedAt: '2026-07-14T21:00:00.000Z',
      publishedBy: '10000000-0000-4000-8000-000000000003',
    });
    expect(() => parsePublishResult({ version: '4' })).toThrow();
  });
});
