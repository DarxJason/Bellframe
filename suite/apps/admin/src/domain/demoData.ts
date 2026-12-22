import { DEMO_DAY_MARKERS, DEMO_PUBLISHED_WEEK, DEMO_SCHEDULE_TEMPLATES } from '@bellframe/core';
import type { AdminData, AdminWorkspaceSnapshot } from './model';

const markerKeys = ['A', 'B', 'C', 'P', 'V', 'E', 'I', 'Z', 'N'] as const;
const markers: AdminData['markers'] = markerKeys.map((key) =>
  structuredClone(DEMO_DAY_MARKERS[key]),
);
const templates: AdminData['templates'] = DEMO_SCHEDULE_TEMPLATES.map((template) => {
  const clone = structuredClone(template);
  delete clone.markerId;
  return clone;
});

const weekStart = new Date();
const weekday = weekStart.getDay();
weekStart.setDate(weekStart.getDate() - (weekday === 0 ? 6 : weekday - 1));
weekStart.setHours(0, 0, 0, 0);

const isoDate = (offset: number): string => {
  const value = new Date(weekStart);
  value.setDate(value.getDate() + offset);
  return `${String(value.getFullYear()).padStart(4, '0')}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
};

const assignments = [
  [DEMO_DAY_MARKERS.A.id, 'demo-template-a'],
  [DEMO_DAY_MARKERS.A.id, 'demo-template-a'],
  [DEMO_DAY_MARKERS.B.id, 'demo-template-b'],
  [DEMO_DAY_MARKERS.C.id, 'demo-template-c'],
  [DEMO_DAY_MARKERS.A.id, 'demo-template-a'],
  [DEMO_DAY_MARKERS.N.id, undefined],
  [DEMO_DAY_MARKERS.N.id, undefined],
] as const;

export const DEMO_ADMIN_DATA: AdminData = {
  markers,
  templates,
  calendar: assignments.map(([markerId, templateId], index) => ({
    date: isoDate(index),
    markerId,
    ...(templateId ? { templateId } : {}),
    ...(index > 4 ? { noSchoolReason: 'Weekend' } : {}),
    draftState: 'published',
  })),
  quickLinks: structuredClone(DEMO_PUBLISHED_WEEK.quickLinks),
  themes: [
    {
      id: 'demo-theme-ocean',
      name: 'Ocean Blue',
      isEnabled: true,
      sortOrder: 0,
      tokens: {
        accent: '#3157a4',
        background: '#ffffff',
        surface: '#f7f9fc',
        primaryText: '#13213c',
        secondaryText: '#5c667a',
        border: '#d7dce5',
        success: '#18794e',
        warning: '#9a6700',
        error: '#b42318',
      },
    },
  ],
  settings: {
    schoolId: 'demo-example',
    schoolName: DEMO_PUBLISHED_WEEK.school.name,
    emailDomain: 'school.example',
    timezone: DEMO_PUBLISHED_WEEK.school.timezone,
    schoolDayStart: '08:00',
    schoolDayEnd: '16:00',
  },
};

export const createDemoSnapshot = (): AdminWorkspaceSnapshot => ({
  draft: structuredClone(DEMO_ADMIN_DATA),
  published: structuredClone(DEMO_ADMIN_DATA),
  publishedByVersion: { [DEMO_PUBLISHED_WEEK.version]: structuredClone(DEMO_ADMIN_DATA) },
  history: [
    {
      id: 'demo-version-1',
      version: DEMO_PUBLISHED_WEEK.version,
      publishedAt: DEMO_PUBLISHED_WEEK.publishedAt,
      publishedBy: 'Demo administrator',
      changeSummary: 'Loaded sample schedules.',
    },
  ],
  roles: [
    {
      id: 'demo-role-1',
      userId: '10000000-0000-4000-8000-000000000003',
      email: 'admin@school.example',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
      loginSources: ['website', 'extension'],
    },
  ],
  draftSavedAt: null,
  publishedVersion: DEMO_PUBLISHED_WEEK.version,
  publishedAt: DEMO_PUBLISHED_WEEK.publishedAt,
});
