import { describe, expect, it } from 'vitest';
import { DemoAdminRepository, type StorageLike } from './demoRepository';

class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

describe('development demo repository', () => {
  it('keeps saved drafts isolated from the published snapshot', async () => {
    const storage = new MemoryStorage();
    const repository = new DemoAdminRepository(storage);
    const initial = await repository.loadWorkspace();
    const edited = structuredClone(initial.draft);
    edited.settings.schoolName = 'Draft-only name';
    await repository.saveDraft(edited);

    const afterSave = await repository.loadWorkspace();
    expect(afterSave.draft.settings.schoolName).toBe('Draft-only name');
    expect(afterSave.published.settings.schoolName).toBe('Example Academy');

    const reloaded = new DemoAdminRepository(storage);
    expect((await reloaded.loadWorkspace()).draft.settings.schoolName).toBe('Draft-only name');
  });

  it('publishes a complete local snapshot and records history', async () => {
    const repository = new DemoAdminRepository(new MemoryStorage());
    const snapshot = await repository.loadWorkspace();
    const edited = structuredClone(snapshot.draft);
    edited.quickLinks[0] = { ...edited.quickLinks[0]!, label: 'Updated portal' };
    await repository.saveDraft(edited);
    const result = await repository.publishDraft({
      schoolId: edited.settings.schoolId,
      actorEmail: 'admin@school.example',
      actorId: '10000000-0000-4000-8000-000000000003',
      changeSummary: 'Updated the portal label.',
      idempotencyKey: 'test-publish',
    });
    const published = await repository.loadWorkspace();

    expect(result.version).toMatch(/^demo-/);
    expect(result.publishedBy).toBe('10000000-0000-4000-8000-000000000003');
    expect(published.published.quickLinks[0]?.label).toBe('Updated portal');
    expect(published.history[0]?.changeSummary).toBe('Updated the portal label.');
    expect(repository.mode).toBe('demo');
  });

  it('can reset saved draft rows to the published snapshot', async () => {
    const repository = new DemoAdminRepository(new MemoryStorage());
    const snapshot = await repository.loadWorkspace();
    const edited = structuredClone(snapshot.draft);
    edited.markers[0] = { ...edited.markers[0]!, code: 'CHANGED' };
    await repository.saveDraft(edited);
    const reset = await repository.resetDraftToPublished(edited.settings.schoolId);
    expect(reset.draft.markers[0]?.code).toBe(snapshot.published.markers[0]?.code);
  });
});
