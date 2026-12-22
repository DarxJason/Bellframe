import type {
  CalendarDay,
  DayMarker,
  ExtensionTheme,
  ScheduleBlock,
  ScheduleTemplate,
  SchoolQuickLink,
} from '@bellframe/core';

export type {
  CalendarDay,
  DayMarker,
  ExtensionTheme,
  ScheduleBlock,
  ScheduleTemplate,
  SchoolQuickLink,
};

// Marker/template pairing belongs to a calendar date in the admin data model.
// The shared core contract retains markerId for legacy extension fixtures, but
// the admin must never imply or persist a template-level default marker.
export type AdminScheduleTemplate = Omit<ScheduleTemplate, 'markerId'>;

export type MembershipRole = 'student' | 'staff' | 'admin';
export type AdminRoleName = 'admin';
export type LoginSource = 'extension' | 'website';

export type SchoolSettings = {
  schoolId: string;
  schoolName: string;
  emailDomain: string;
  timezone: string;
  schoolDayStart: string;
  schoolDayEnd: string;
};

export type RoleAssignment = {
  id: string;
  userId: string;
  email: string;
  role: MembershipRole;
  status: 'active' | 'suspended' | 'revoked';
  createdAt: string;
  lastSignedInAt?: string | null;
  loginSources?: LoginSource[];
};

export type PublicationEntry = {
  id: string;
  version: string;
  publishedAt: string;
  publishedBy: string;
  changeSummary: string;
};

export type AdminData = {
  markers: DayMarker[];
  templates: AdminScheduleTemplate[];
  calendar: CalendarDay[];
  quickLinks: SchoolQuickLink[];
  themes: ExtensionTheme[];
  settings: SchoolSettings;
};

export type AdminWorkspaceSnapshot = {
  draft: AdminData;
  published: AdminData;
  publishedByVersion: Record<string, AdminData>;
  history: PublicationEntry[];
  roles: RoleAssignment[];
  draftSavedAt: string | null;
  publishedVersion: string | null;
  publishedAt: string | null;
};

export type ValidationIssue = {
  severity: 'error' | 'warning';
  scope: string;
  message: string;
};

export const cloneAdminData = (data: AdminData): AdminData => structuredClone(data);

export const normalizeAdminData = (data: AdminData): AdminData => ({
  ...data,
  quickLinks: data.quickLinks.map((link) => ({ ...link, url: link.url.trim() })),
});

export const createId = (_prefix: string): string => {
  void _prefix;
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  globalThis.crypto?.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const dateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const parseDateKey = (value: string): Date => {
  const [year = '1970', month = '01', day = '01'] = value.split('-');
  return new Date(Number(year), Number(month) - 1, Number(day));
};

export const startOfWeek = (date: Date): Date => {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDay();
  result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));
  return result;
};

export const addDays = (date: Date, days: number): Date => {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + days);
  return result;
};

export const weekKeys = (anchor: Date): string[] => {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, index) => dateKey(addDays(start, index)));
};

export const timeToMinutes = (value: string): number | null => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours = '0', minutes = '0'] = value.split(':');
  return Number(hours) * 60 + Number(minutes);
};
