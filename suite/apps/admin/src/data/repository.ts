import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { PublishResult } from '@bellframe/core';
import type {
  AdminData,
  AdminRoleName,
  AdminWorkspaceSnapshot,
  MembershipRole,
  RoleAssignment,
} from '../domain/model';

export type PublishInput = {
  schoolId: string;
  changeSummary: string;
  idempotencyKey: string;
  actorEmail: string;
  actorId: string;
};

export type RoleUpdateInput = { userId: string; email: string; role: MembershipRole };
export type SupabaseSessionClient = {
  auth: SupabaseClient['auth'];
  channel(name: string): RealtimeChannel;
  removeChannel(channel: RealtimeChannel): Promise<string>;
};

export type AdminRepository = {
  readonly mode: 'demo' | 'supabase';
  loadWorkspace(): Promise<AdminWorkspaceSnapshot>;
  saveDraft(data: AdminData): Promise<{ savedAt: string }>;
  resetDraftToPublished(schoolId: string): Promise<AdminWorkspaceSnapshot>;
  publishDraft(input: PublishInput): Promise<PublishResult>;
  getRole(userId: string): Promise<RoleAssignment | null>;
  listRoles(schoolId: string): Promise<RoleAssignment[]>;
  upsertRole(schoolId: string, assignment: RoleUpdateInput): Promise<RoleAssignment>;
  removeRole(schoolId: string, assignmentId: string): Promise<void>;
  getRealtimeClient?(): SupabaseSessionClient;
};

export type RepositoryMode = 'demo' | 'supabase' | 'misconfigured';

export const PRODUCTION_SUPABASE_URL = 'https://api.example.org';

export type RepositoryEnvironment = {
  isProduction: boolean;
  supabaseUrl?: string;
  supabasePublishableKey?: string;
};

function isLegacyAnonKey(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = parts[1]?.replace(/-/g, '+').replace(/_/g, '/') ?? '';
    const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const decoded = JSON.parse(atob(padded)) as unknown;
    return (
      typeof decoded === 'object' &&
      decoded !== null &&
      'role' in decoded &&
      decoded.role === 'anon'
    );
  } catch {
    return false;
  }
}

export const isPublicSupabaseKey = (value: string | undefined): value is string =>
  Boolean(value && (value.startsWith('sb_publishable_') || isLegacyAnonKey(value)));

function isDevelopmentSupabaseUrl(value: string | undefined): value is string {
  if (!value || /[<>]/.test(value)) return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

export const resolveRepositoryMode = (environment: RepositoryEnvironment): RepositoryMode => {
  const hasUrl = environment.isProduction
    ? environment.supabaseUrl === PRODUCTION_SUPABASE_URL
    : isDevelopmentSupabaseUrl(environment.supabaseUrl);
  const hasKey = isPublicSupabaseKey(environment.supabasePublishableKey);
  if (hasUrl && hasKey) return 'supabase';
  return environment.isProduction ? 'misconfigured' : 'demo';
};

export const canManageAdmin = (role: string | null | undefined): role is AdminRoleName =>
  role === 'admin';

export const hasExactEmailDomain = (
  email: string | null | undefined,
  allowedDomain: string,
): boolean => {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const parts = normalized.split('@');
  return parts.length === 2 && Boolean(parts[0]) && parts[1] === allowedDomain.trim().toLowerCase();
};
