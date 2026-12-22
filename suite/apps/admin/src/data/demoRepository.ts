import {
  cloneAdminData,
  createId,
  type AdminData,
  type AdminWorkspaceSnapshot,
  type RoleAssignment,
} from '../domain/model';
import { createDemoSnapshot } from '../domain/demoData';
import type { PublishResult } from '@bellframe/core';
import type { AdminRepository, PublishInput, RoleUpdateInput } from './repository';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const STORAGE_KEY = 'bellframe.admin.demo-workspace.v1';

const parseSnapshot = (value: string | null): AdminWorkspaceSnapshot | null => {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || !('draft' in parsed) || !('published' in parsed))
      return null;
    return parsed as AdminWorkspaceSnapshot;
  } catch {
    return null;
  }
};

export class DemoAdminRepository implements AdminRepository {
  readonly mode = 'demo' as const;
  readonly #storage: StorageLike;
  #snapshot: AdminWorkspaceSnapshot;

  constructor(storage: StorageLike = window.localStorage) {
    this.#storage = storage;
    this.#snapshot = parseSnapshot(storage.getItem(STORAGE_KEY)) ?? createDemoSnapshot();
    this.#persist();
  }

  loadWorkspace(): Promise<AdminWorkspaceSnapshot> {
    return Promise.resolve(structuredClone(this.#snapshot));
  }

  saveDraft(data: AdminData): Promise<{ savedAt: string }> {
    const savedAt = new Date().toISOString();
    this.#snapshot = { ...this.#snapshot, draft: cloneAdminData(data), draftSavedAt: savedAt };
    this.#persist();
    return Promise.resolve({ savedAt });
  }

  resetDraftToPublished(schoolId: string): Promise<AdminWorkspaceSnapshot> {
    void schoolId;
    this.#snapshot = {
      ...this.#snapshot,
      draft: cloneAdminData(this.#snapshot.published),
      draftSavedAt: new Date().toISOString(),
    };
    this.#persist();
    return Promise.resolve(structuredClone(this.#snapshot));
  }

  publishDraft(input: PublishInput): Promise<PublishResult> {
    const publishedAt = new Date().toISOString();
    const version = `demo-${publishedAt}`;
    const entry = {
      id: createId('demo-version'),
      version,
      publishedAt,
      publishedBy: input.actorEmail,
      changeSummary: input.changeSummary,
    };
    this.#snapshot = {
      ...this.#snapshot,
      published: cloneAdminData(this.#snapshot.draft),
      publishedAt,
      publishedVersion: version,
      history: [entry, ...this.#snapshot.history],
    };
    this.#persist();
    return Promise.resolve({ version, publishedAt, publishedBy: input.actorId });
  }

  getRole(userId: string): Promise<RoleAssignment | null> {
    return Promise.resolve(
      structuredClone(this.#snapshot.roles.find((role) => role.userId === userId) ?? null),
    );
  }

  listRoles(): Promise<RoleAssignment[]> {
    return Promise.resolve(structuredClone(this.#snapshot.roles));
  }

  upsertRole(schoolId: string, assignment: RoleUpdateInput): Promise<RoleAssignment> {
    void schoolId;
    const existing = this.#snapshot.roles.find((role) => role.userId === assignment.userId);
    const role: RoleAssignment = {
      id: existing?.id ?? createId('demo-role'),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      status: existing?.status ?? 'active',
      ...(existing?.loginSources ? { loginSources: existing.loginSources } : {}),
      ...assignment,
    };
    this.#snapshot = {
      ...this.#snapshot,
      roles: [role, ...this.#snapshot.roles.filter((item) => item.id !== role.id)],
    };
    this.#persist();
    return Promise.resolve(structuredClone(role));
  }

  removeRole(schoolId: string, assignmentId: string): Promise<void> {
    void schoolId;
    this.#snapshot = {
      ...this.#snapshot,
      roles: this.#snapshot.roles.filter((role) => role.id !== assignmentId),
    };
    this.#persist();
    return Promise.resolve();
  }

  clear(): void {
    this.#storage.removeItem(STORAGE_KEY);
    this.#snapshot = createDemoSnapshot();
    this.#persist();
  }

  #persist(): void {
    this.#storage.setItem(STORAGE_KEY, JSON.stringify(this.#snapshot));
  }
}
