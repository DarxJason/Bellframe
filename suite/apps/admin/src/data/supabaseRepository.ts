import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { PublishResultSchema, type PublishResult, type ScheduleDay } from '@bellframe/core';
import type {
  AdminData,
  AdminScheduleTemplate,
  AdminWorkspaceSnapshot,
  CalendarDay,
  DayMarker,
  ExtensionTheme,
  LoginSource,
  PublicationEntry,
  RoleAssignment,
  ScheduleBlock,
  SchoolQuickLink,
  SchoolSettings,
} from '../domain/model';
import type {
  AdminRepository,
  PublishInput,
  RoleUpdateInput,
  SupabaseSessionClient,
} from './repository';

export type DbRow = Record<string, unknown>;
type DbResult<T> = { data: T | null; error: { message: string } | null };
type GenericTableDefinition = { Row: DbRow; Insert: DbRow; Update: DbRow; Relationships: [] };
type BellframeDatabase = {
  api: {
    Tables: Record<string, GenericTableDefinition>;
    Views: Record<string, { Row: DbRow; Relationships: [] }>;
    Functions: Record<string, { Args: DbRow; Returns: unknown }>;
  };
};
type BellframeClient = SupabaseClient<BellframeDatabase, 'api', 'api', BellframeDatabase['api']>;

const asRecord = (value: unknown): DbRow =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as DbRow) : {};
const asRows = (value: unknown): DbRow[] =>
  Array.isArray(value) ? value.map(asRecord).filter((row) => Object.keys(row).length > 0) : [];
const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : fallback;
const asBoolean = (value: unknown, fallback = false): boolean =>
  typeof value === 'boolean' ? value : fallback;
const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' ? value : fallback;
const timeValue = (value: unknown, fallback: string): string =>
  asString(value, fallback).slice(0, 5);

const requireSuccess = <T>(result: DbResult<T>, action: string): T | null => {
  if (result.error) throw new Error(`${action}: ${result.error.message}`);
  return result.data;
};

export const collectPagedRows = async (
  fetchPage: (from: number, to: number) => Promise<DbResult<unknown>>,
  pageSize = 500,
): Promise<DbRow[]> => {
  const rows: DbRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const result = await fetchPage(from, from + pageSize - 1);
    const page = asRows(requireSuccess(result, 'Load paginated draft rows'));
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
};

export const mapMarkerRow = (row: DbRow): DayMarker => ({
  id: asString(row.id),
  code: asString(row.code),
  name: asString(row.name),
  color: asString(row.color, '#3157a4'),
  ...(row.description ? { description: asString(row.description) } : {}),
  isSchoolDay: asBoolean(row.is_school_day, true),
  isActive: asBoolean(row.is_active, true) && !row.archived_at,
});

export const mapBlockRow = (row: DbRow): ScheduleBlock => ({
  id: asString(row.id),
  name: asString(row.name),
  ...(row.period ? { period: asString(row.period) } : {}),
  ...(row.course_label ? { courseLabel: asString(row.course_label) } : {}),
  type: asString(row.block_type, 'class') as ScheduleBlock['type'],
  startTime: timeValue(row.start_time, '08:00'),
  endTime: timeValue(row.end_time, '08:01'),
  ...(row.room ? { room: asString(row.room) } : {}),
  sortOrder: asNumber(row.sort_order),
});

export const msBlocksFor = (rows: readonly DbRow[], templateId: unknown) => {
  const msBlocks = rows
    .filter((block) => block.template_id === templateId && block.division === 'ms')
    .map(mapBlockRow)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return msBlocks.length ? { msBlocks } : {};
};

export const mapThemeRow = (row: DbRow): ExtensionTheme => ({
  id: asString(row.id),
  name: asString(row.name),
  ...(typeof row.preset_key === 'string'
    ? { presetKey: row.preset_key as ExtensionTheme['presetKey'] }
    : {}),
  isEnabled: asBoolean(row.is_enabled, true),
  sortOrder: asNumber(row.sort_order),
  tokens: {
    accent: asString(row.accent_color),
    background: asString(row.background_color),
    surface: asString(row.surface_color),
    primaryText: asString(row.primary_text_color),
    secondaryText: asString(row.secondary_text_color),
    border: asString(row.border_color),
    success: asString(row.success_color),
    warning: asString(row.warning_color),
    error: asString(row.error_color),
  },
});

export const mapRoleRow = (row: DbRow, email = ''): RoleAssignment => ({
  id: asString(row.id),
  userId: asString(row.user_id),
  email,
  role: asString(row.role, 'student') as RoleAssignment['role'],
  status: asString(row.status, 'active') as RoleAssignment['status'],
  createdAt: asString(row.granted_at ?? row.verified_at),
  ...(row.google_last_sign_in_at !== undefined
    ? { lastSignedInAt: asString(row.google_last_sign_in_at) || null }
    : {}),
  ...(Array.isArray(row.login_sources)
    ? {
        loginSources: row.login_sources.filter(
          (source): source is LoginSource => source === 'website' || source === 'extension',
        ),
      }
    : {}),
});

export const parsePublishResult = (value: unknown): PublishResult =>
  PublishResultSchema.parse(value);

const mapQuickLinkRow = (row: DbRow): SchoolQuickLink => ({
  id: asString(row.id),
  label: asString(row.label),
  url: asString(row.url),
  ...(row.icon ? { icon: asString(row.icon) } : {}),
  sortOrder: asNumber(row.sort_order),
  isEnabled: asBoolean(row.is_enabled, true),
});

const mapSettings = (school: DbRow, settings: DbRow): SchoolSettings => ({
  schoolId: asString(school.id),
  schoolName: asString(school.name, 'Example Academy'),
  emailDomain: asString(school.email_domain, 'school.example'),
  timezone: asString(school.timezone, 'America/New_York'),
  schoolDayStart: timeValue(settings.school_day_start, '07:00'),
  schoolDayEnd: timeValue(settings.school_day_end, '18:00'),
});

const comparableBlocks = (blocks: readonly ScheduleBlock[]): string =>
  JSON.stringify(
    [...blocks]
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map((block) => ({
        name: block.name,
        period: block.period ?? '',
        courseLabel: block.courseLabel ?? '',
        type: block.type,
        startTime: block.startTime,
        endTime: block.endTime,
        room: block.room ?? '',
      })),
  );

// Overrides are shared by both divisions, so only template days publish Middle School blocks.
const resolvedBlocks = (data: AdminData, day: CalendarDay): string => {
  const template = data.templates.find((item) => item.id === day.templateId);
  const us = day.overrideBlocks ?? template?.blocks ?? [];
  const ms = day.overrideBlocks ? [] : (template?.msBlocks ?? []);
  return `${comparableBlocks(us)}|${comparableBlocks(ms)}`;
};

export const markCalendarDraftStates = (draft: AdminData, published: AdminData): AdminData => {
  const publishedByDate = new Map(published.calendar.map((day) => [day.date, day]));
  return {
    ...draft,
    calendar: draft.calendar.map((day) => {
      const publishedDay = publishedByDate.get(day.date);
      const matches = Boolean(
        publishedDay &&
        day.markerId === publishedDay.markerId &&
        (day.note ?? '') === (publishedDay.note ?? '') &&
        (day.noSchoolReason ?? '') === (publishedDay.noSchoolReason ?? '') &&
        resolvedBlocks(draft, day) === resolvedBlocks(published, publishedDay),
      );
      return { ...day, draftState: matches ? 'published' : 'draft' };
    }),
  };
};

const publishedData = (snapshot: unknown, fallback: AdminData): AdminData => {
  const source = asRecord(snapshot);
  const parsedDays = Array.isArray(source.days) ? (source.days as ScheduleDay[]) : [];
  const msBlocksByDate = asRecord(source.msBlocksByDate);
  const markers = [...new Map(parsedDays.map((day) => [day.marker.id, day.marker])).values()];
  const templates: AdminScheduleTemplate[] = parsedDays
    .filter((day) => day.blocks.length > 0)
    .map((day) => ({
      id: `published-${day.date}`,
      name: `Published ${day.date}`,
      isActive: true,
      blocks: structuredClone(day.blocks),
      ...(Array.isArray(msBlocksByDate[day.date])
        ? { msBlocks: structuredClone(msBlocksByDate[day.date] as ScheduleBlock[]) }
        : {}),
    }));
  const templateByDate = new Map(
    templates.map((template) => [template.id.slice('published-'.length), template.id]),
  );
  return {
    markers: markers.length ? structuredClone(markers) : structuredClone(fallback.markers),
    templates,
    calendar: parsedDays.map((day) => ({
      date: day.date,
      markerId: day.marker.id,
      ...(templateByDate.get(day.date) ? { templateId: templateByDate.get(day.date)! } : {}),
      ...(day.note ? { note: day.note } : {}),
      ...(day.noSchoolReason ? { noSchoolReason: day.noSchoolReason } : {}),
      draftState: 'published',
    })),
    quickLinks: Array.isArray(source.quickLinks)
      ? structuredClone(source.quickLinks as SchoolQuickLink[])
      : [],
    themes: Array.isArray(source.themes) ? structuredClone(source.themes as ExtensionTheme[]) : [],
    settings: {
      ...fallback.settings,
      schoolName: asString(asRecord(source.school).name, fallback.settings.schoolName),
      timezone: asString(asRecord(source.school).timezone, fallback.settings.timezone),
    },
  };
};

export class SupabaseAdminRepository implements AdminRepository {
  readonly mode = 'supabase' as const;
  readonly #client: BellframeClient;
  #schoolId: string | null = null;
  #draftId: string | null = null;

  constructor(url: string, publishableKey: string) {
    this.#client = createClient<BellframeDatabase, 'api'>(url, publishableKey, {
      db: { schema: 'api' },
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }

  getRealtimeClient(): SupabaseSessionClient {
    return this.#client;
  }

  async loadWorkspace(): Promise<AdminWorkspaceSnapshot> {
    const api = this.#client.schema('api');
    const authResult = await this.#client.auth.getUser();
    if (authResult.error || !authResult.data.user)
      throw new Error(authResult.error?.message ?? 'Authentication is required.');
    const membershipResult = (await api
      .from('school_memberships')
      .select('*')
      .eq('user_id', authResult.data.user.id)
      .eq('role', 'admin')
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()) as unknown as DbResult<DbRow>;
    const membership = requireSuccess(membershipResult, 'Load administrator membership');
    if (!membership) throw new Error('No active administrator membership was found.');
    const schoolId = asString(membership.school_id);
    const [schoolResult, draftResult] = (await Promise.all([
      api.from('schools').select('*').eq('id', schoolId).single(),
      api
        .from('schedule_drafts')
        .select('*')
        .eq('school_id', schoolId)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle(),
    ])) as unknown as [DbResult<DbRow>, DbResult<DbRow>];
    const school = requireSuccess(schoolResult, 'Load school');
    const draftRow = requireSuccess(draftResult, 'Load active draft');
    if (!school || !draftRow) throw new Error('The school or active schedule draft is missing.');
    const draftId = asString(draftRow.id);
    const queries = (await Promise.all([
      api.from('school_settings').select('*').eq('draft_id', draftId).maybeSingle(),
      api.from('day_markers').select('*').eq('draft_id', draftId).order('sort_order'),
      api.from('schedule_templates').select('*').eq('draft_id', draftId).order('sort_order'),
      collectPagedRows(
        (from, to) =>
          api
            .from('schedule_blocks')
            .select('*')
            .eq('draft_id', draftId)
            .order('id')
            .range(from, to) as unknown as Promise<DbResult<unknown>>,
      ).then((data) => ({ data, error: null })),
      api.from('calendar_days').select('*').eq('draft_id', draftId).order('calendar_date'),
      collectPagedRows(
        (from, to) =>
          api
            .from('calendar_day_override_blocks')
            .select('*')
            .eq('draft_id', draftId)
            .order('id')
            .range(from, to) as unknown as Promise<DbResult<unknown>>,
      ).then((data) => ({ data, error: null })),
      api.from('school_quick_links').select('*').eq('draft_id', draftId).order('sort_order'),
      api.from('extension_themes').select('*').eq('draft_id', draftId).order('sort_order'),
      api.rpc('get_publishing_history', { school_id: schoolId }),
      api.from('current_published_schedules').select('*').eq('school_id', schoolId).maybeSingle(),
      collectPagedRows(
        (from, to) =>
          api
            .from('school_memberships')
            .select('*')
            .eq('school_id', schoolId)
            .order('id')
            .range(from, to) as unknown as Promise<DbResult<unknown>>,
      ).then((data) => ({ data, error: null })),
      collectPagedRows(
        (from, to) =>
          api
            .from('app_users')
            .select('user_id,email')
            .order('user_id')
            .range(from, to) as unknown as Promise<DbResult<unknown>>,
      ).then((data) => ({ data, error: null })),
      collectPagedRows(
        (from, to) =>
          api
            .from('published_schedule_snapshots')
            .select('version_id,public_snapshot')
            .eq('school_id', schoolId)
            .order('version_id')
            .range(from, to) as unknown as Promise<DbResult<unknown>>,
      ).then((data) => ({ data, error: null })),
    ])) as unknown as DbResult<unknown>[];
    queries.forEach((result, index) =>
      requireSuccess(result, `Load workspace section ${index + 1}`),
    );
    const settingsRow = asRecord(queries[0]?.data);
    const markerRows = asRows(queries[1]?.data);
    const templateRows = asRows(queries[2]?.data);
    const blockRows = asRows(queries[3]?.data);
    const calendarRows = asRows(queries[4]?.data);
    const overrideRows = asRows(queries[5]?.data);
    const settings = mapSettings(school, settingsRow);
    const draft: AdminData = {
      settings,
      markers: markerRows.map(mapMarkerRow),
      templates: templateRows.map((row) => ({
        id: asString(row.id),
        name: asString(row.name),
        ...(row.description ? { description: asString(row.description) } : {}),
        isActive: asBoolean(row.is_active, true) && !row.archived_at,
        blocks: blockRows
          .filter((block) => block.template_id === row.id && !block.division)
          .map(mapBlockRow)
          .sort((a, b) => a.sortOrder - b.sortOrder),
        ...msBlocksFor(blockRows, row.id),
      })),
      calendar: calendarRows.map((row): CalendarDay => {
        const overrides = overrideRows
          .filter((block) => block.calendar_day_id === row.id)
          .map(mapBlockRow)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        return {
          date: asString(row.calendar_date),
          markerId: asString(row.marker_id),
          ...(row.template_id ? { templateId: asString(row.template_id) } : {}),
          ...(row.note ? { note: asString(row.note) } : {}),
          ...(row.no_school_reason ? { noSchoolReason: asString(row.no_school_reason) } : {}),
          ...(asBoolean(row.has_override) || overrides.length ? { overrideBlocks: overrides } : {}),
          draftState: 'clean',
        };
      }),
      quickLinks: asRows(queries[6]?.data).map(mapQuickLinkRow),
      themes: asRows(queries[7]?.data).map(mapThemeRow),
    };
    const userEmail = new Map(
      asRows(queries[11]?.data).map((row) => [asString(row.user_id), asString(row.email)]),
    );
    const versionRows = asRows(queries[8]?.data);
    const history: PublicationEntry[] = versionRows.map((row) => ({
      id: asString(row.id),
      version: asString(row.version),
      publishedAt: asString(row.publishedAt),
      publishedBy:
        userEmail.get(asString(row.publishedBy)) ?? asString(row.publishedBy, 'Administrator'),
      changeSummary: asString(row.changeSummary),
    }));
    const currentPublished = asRecord(queries[9]?.data);
    const hasCurrentPublication = Object.keys(currentPublished).length > 0;
    const published = hasCurrentPublication
      ? publishedData(currentPublished.snapshot, draft)
      : structuredClone(draft);
    const restoredDraft = hasCurrentPublication
      ? markCalendarDraftStates(draft, published)
      : {
          ...draft,
          calendar: draft.calendar.map((day) => ({ ...day, draftState: 'draft' as const })),
        };
    const versionById = new Map(
      versionRows.map((row) => [asString(row.id), asString(row.version)]),
    );
    const publishedByVersion = Object.fromEntries(
      asRows(queries[12]?.data).flatMap((row) => {
        const version = versionById.get(asString(row.version_id));
        return version ? [[version, publishedData(row.public_snapshot, draft)]] : [];
      }),
    );
    this.#schoolId = schoolId;
    this.#draftId = draftId;
    return {
      draft: restoredDraft,
      published,
      publishedByVersion,
      history,
      roles: await this.listRoles(schoolId),
      draftSavedAt: asString(draftRow.updated_at) || null,
      publishedVersion:
        currentPublished.version_number === undefined
          ? null
          : asString(currentPublished.version_number),
      publishedAt: asString(currentPublished.published_at) || null,
    };
  }

  async saveDraft(data: AdminData): Promise<{ savedAt: string }> {
    if (!this.#draftId || !this.#schoolId) throw new Error('Load the active draft before saving.');
    const payload = {
      settings: {
        schoolDayStart: data.settings.schoolDayStart,
        schoolDayEnd: data.settings.schoolDayEnd,
      },
      markers: data.markers,
      templates: data.templates,
      calendar: data.calendar,
      quickLinks: data.quickLinks.map((link) => ({ ...link, url: link.url.trim() })),
      themes: data.themes,
    };
    const result = (await this.#client.schema('api').rpc('save_schedule_draft', {
      school_id: this.#schoolId,
      payload,
    })) as unknown as DbResult<unknown>;
    const row = asRecord(requireSuccess(result, 'Save schedule draft'));
    this.#draftId = asString(row.draftId, this.#draftId);
    return { savedAt: asString(row.savedAt, new Date().toISOString()) };
  }

  async resetDraftToPublished(schoolId: string): Promise<AdminWorkspaceSnapshot> {
    const result = (await this.#client
      .schema('api')
      .rpc('reset_draft_to_published', { school_id: schoolId })) as unknown as DbResult<unknown>;
    requireSuccess(result, 'Cancel unpublished changes');
    return this.loadWorkspace();
  }

  async publishDraft(input: PublishInput): Promise<PublishResult> {
    const result = (await this.#client.schema('api').rpc('publish_schedule', {
      school_id: input.schoolId,
      change_summary: input.changeSummary,
      idempotency_key: input.idempotencyKey,
    })) as unknown as DbResult<unknown>;
    return parsePublishResult(requireSuccess(result, 'Publish schedule'));
  }

  async getRole(userId: string): Promise<RoleAssignment | null> {
    const result = (await this.#client
      .schema('api')
      .from('school_memberships')
      .select('*')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()) as unknown as DbResult<DbRow>;
    const row = requireSuccess(result, 'Check administrator membership');
    return row ? mapRoleRow(row) : null;
  }

  async listRoles(schoolId: string): Promise<RoleAssignment[]> {
    const result = await this.#client
      .schema('api')
      .rpc('list_google_members', { target_school_id: schoolId });
    const rows = asRows(
      requireSuccess(result as unknown as DbResult<unknown>, 'Load Google users'),
    );
    return rows.map((row) => mapRoleRow(row, asString(row.email)));
  }

  async upsertRole(schoolId: string, assignment: RoleUpdateInput): Promise<RoleAssignment> {
    const api = this.#client.schema('api');
    const existing = (await api
      .from('school_memberships')
      .select('*')
      .eq('school_id', schoolId)
      .eq('user_id', assignment.userId)
      .maybeSingle()) as unknown as DbResult<DbRow>;
    const membership = requireSuccess(existing, 'Find membership');
    if (!membership)
      throw new Error(
        'The user must already be a verified school member before their role can be changed.',
      );
    const userResult = (await api
      .from('app_users')
      .select('user_id,email')
      .eq('user_id', assignment.userId)
      .maybeSingle()) as unknown as DbResult<DbRow>;
    const user = requireSuccess(userResult, 'Verify membership user');
    if (!user || asString(user.email).toLowerCase() !== assignment.email.trim().toLowerCase())
      throw new Error('The email does not match this verified membership user.');
    const result = (await api.rpc('set_membership_role', {
      school_id: schoolId,
      user_id: assignment.userId,
      role: assignment.role,
    })) as unknown as DbResult<unknown>;
    requireSuccess(result, 'Update membership role');
    return mapRoleRow(
      { ...membership, role: assignment.role, granted_at: new Date().toISOString() },
      asString(user.email),
    );
  }

  async removeRole(schoolId: string, assignmentId: string): Promise<void> {
    const api = this.#client.schema('api');
    const existing = (await api
      .from('school_memberships')
      .select('*')
      .eq('school_id', schoolId)
      .eq('id', assignmentId)
      .maybeSingle()) as unknown as DbResult<DbRow>;
    const membership = requireSuccess(existing, 'Find membership');
    if (!membership) throw new Error('Membership not found.');
    const result = (await api.rpc('set_membership_role', {
      school_id: schoolId,
      user_id: asString(membership.user_id),
      role: 'student',
    })) as unknown as DbResult<unknown>;
    requireSuccess(result, 'Remove administrator access');
  }
}

export const createSupabaseRepository = (
  url: string,
  publishableKey: string,
): SupabaseAdminRepository => new SupabaseAdminRepository(url, publishableKey);
