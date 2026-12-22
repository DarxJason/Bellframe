// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/unbound-method -- Repository methods are Vitest mocks, not instance-bound production methods. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../auth/AuthContext';
import { WorkspaceProvider } from './WorkspaceProvider';
import { useWorkspace, type WorkspaceContextValue } from './WorkspaceContext';
import { createDemoSnapshot } from '../domain/demoData';
import type { AdminRepository } from '../data/repository';
import { recoveryKey } from './recovery';

const identity = {
  id: 'admin-a',
  email: 'admin@school.example',
  role: 'admin' as const,
  isDemo: true,
};

describe('workspace draft protection', () => {
  let container: HTMLDivElement;
  let root: Root;
  let workspace: WorkspaceContextValue;
  let repository: AdminRepository;
  let server: ReturnType<typeof createDemoSnapshot>;
  const Probe = () => {
    workspace = useWorkspace();
    return <p>{workspace.status}</p>;
  };
  const render = async (account = identity) => {
    const auth: AuthContextValue = {
      status: 'demo',
      identity: { ...account },
      message: null,
      signIn: vi.fn(),
      signOut: vi.fn(),
      retry: vi.fn(),
    };
    await act(async () => {
      await Promise.resolve();
      root.render(
        <AuthContext.Provider value={auth}>
          <WorkspaceProvider repository={repository}>
            <Probe />
          </WorkspaceProvider>
        </AuthContext.Provider>,
      );
    });
  };
  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    server = createDemoSnapshot();
    repository = {
      mode: 'demo',
      loadWorkspace: vi.fn(() => Promise.resolve(structuredClone(server))),
      saveDraft: vi.fn(async (draft) => {
        await Promise.resolve();
        server = { ...server, draft: structuredClone(draft), draftSavedAt: '2026-10-03T22:00:00Z' };
        return { savedAt: server.draftSavedAt! };
      }),
      publishDraft: vi.fn(() =>
        Promise.resolve({
          version: 'v2',
          publishedAt: '2026-10-03T22:01:00Z',
          publishedBy: identity.id,
        }),
      ),
      listRoles: vi.fn(() => Promise.resolve([])),
      resetDraftToPublished: vi.fn(),
      getRole: vi.fn(),
      upsertRole: vi.fn(),
      removeRole: vi.fn(),
    };
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    localStorage.clear();
  });
  const edit = (name = 'My unsaved template') =>
    act(async () => {
      await Promise.resolve();
      workspace.updateDraft((draft) => ({
        ...draft,
        templates: draft.templates.map((template, index) =>
          index === 0 ? { ...template, name } : template,
        ),
      }));
    });

  it('never reloads on equivalent identities, visibility changes, or role refreshes', async () => {
    await render();
    await edit();
    await act(async () => {
      await Promise.resolve();
      workspace.updateEditor(() => ({
        calendar: { view: 'week', anchor: '2026-10-03', selectedDate: '2026-10-05' },
        publishSummary: 'Still typing',
      }));
    });
    await render();
    await render();
    await act(async () => {
      await Promise.resolve();
      document.dispatchEvent(new Event('visibilitychange'));
      await workspace.refreshRoles();
    });
    expect(repository.loadWorkspace).toHaveBeenCalledTimes(1);
    expect(workspace.draft?.templates[0]?.name).toBe('My unsaved template');
    expect(workspace.editor.publishSummary).toBe('Still typing');
    expect(workspace.status).toBe('ready');
    expect(workspace.dirty).toBe(true);
  });
  it('recovers drafts, calendar selections, and pending override input after remount', async () => {
    await render();
    await edit();
    await act(async () => {
      await Promise.resolve();
      workspace.updateEditor(() => ({
        calendar: { view: 'month', anchor: '2026-10-01', selectedDate: '2026-10-05' },
        override: { date: '2026-10-05', blocks: server.draft.templates[0]!.blocks, changed: true },
      }));
    });
    await act(async () => {
      await Promise.resolve();
      root.unmount();
    });
    root = createRoot(container);
    await render();
    expect(workspace.draft?.templates[0]?.name).toBe('My unsaved template');
    expect(workspace.dirty).toBe(true);
    expect(workspace.editor.override?.changed).toBe(true);
    expect(workspace.editor.calendar?.selectedDate).toBe('2026-10-05');
    expect(repository.saveDraft).not.toHaveBeenCalled();
  });
  it('offers a choice when the server baseline changed and preserves the recovery until chosen', async () => {
    await render();
    await edit();
    await act(async () => {
      await Promise.resolve();
      root.unmount();
    });
    root = createRoot(container);
    server.draftSavedAt = '2026-10-03T23:00:00Z';
    await render();
    expect(workspace.recovery).not.toBeNull();
    expect(workspace.draft?.templates[0]?.name).not.toBe('My unsaved template');
    await act(async () => {
      await Promise.resolve();
      workspace.resolveRecovery(true);
    });
    expect(workspace.draft?.templates[0]?.name).toBe('My unsaved template');
    expect(workspace.dirty).toBe(true);
  });
  it('retains failed saves and publishes, then saves in place without resetting editor state', async () => {
    await render();
    await edit();
    await act(async () => {
      await Promise.resolve();
      workspace.updateEditor(() => ({
        calendar: { view: 'week', anchor: '2026-10-03', selectedDate: '2026-10-05' },
      }));
    });
    vi.mocked(repository.saveDraft).mockRejectedValueOnce(new Error('Network interrupted'));
    await act(async () => {
      await Promise.resolve();
      expect(await workspace.saveDraft()).toBe(false);
    });
    expect(workspace.dirty).toBe(true);
    expect(workspace.error).toBe('Network interrupted');
    expect(
      localStorage.getItem(recoveryKey('demo', identity.id, server.draft.settings.schoolId)),
    ).not.toBeNull();
    vi.mocked(repository.publishDraft).mockRejectedValueOnce(new Error('Publish interrupted'));
    await act(async () => {
      await Promise.resolve();
      expect(await workspace.publishDraft('Test update')).toBe(false);
    });
    expect(workspace.dirty).toBe(true);
    expect(workspace.editor.calendar?.view).toBe('week');
    await act(async () => {
      await Promise.resolve();
      expect(await workspace.saveDraft()).toBe(true);
    });
    expect(workspace.dirty).toBe(false);
    expect(workspace.editor.calendar?.selectedDate).toBe('2026-10-05');
  });
  it('blocks invalid-time saves and publishes before repository writes, preserving work for retry', async () => {
    await render();
    await act(async () => {
      await Promise.resolve();
      workspace.updateDraft((draft) => ({
        ...draft,
        templates: draft.templates.map((template, index) =>
          index === 0
            ? {
                ...template,
                blocks: template.blocks.map((block, blockIndex) =>
                  blockIndex === 0 ? { ...block, endTime: block.startTime } : block,
                ),
              }
            : template,
        ),
      }));
      workspace.updateEditor(() => ({ publishSummary: 'Still editing' }));
    });
    await act(async () => {
      expect(await workspace.saveDraft()).toBe(false);
    });
    expect(repository.saveDraft).not.toHaveBeenCalled();
    expect(workspace.error).toContain(workspace.draft!.templates[0]!.name);
    expect(workspace.error).toContain('End time must be after start time.');
    expect(workspace.dirty).toBe(true);
    expect(workspace.editor.publishSummary).toBe('Still editing');
    expect(
      localStorage.getItem(recoveryKey('demo', identity.id, server.draft.settings.schoolId)),
    ).not.toBeNull();

    await act(async () => {
      await Promise.resolve();
      workspace.updateDraft((draft) => ({
        ...draft,
        templates: draft.templates.map((template, index) =>
          index === 0
            ? {
                ...template,
                blocks: template.blocks.map((block, blockIndex) =>
                  blockIndex === 0 ? { ...block, endTime: '10:00' } : block,
                ),
              }
            : template,
        ),
      }));
    });
    await act(async () => {
      expect(await workspace.saveDraft()).toBe(true);
    });
    await act(async () => {
      await Promise.resolve();
      workspace.updateDraft((draft) => ({
        ...draft,
        templates: draft.templates.map((template, index) =>
          index === 0
            ? {
                ...template,
                msBlocks: [
                  { ...template.blocks[0]!, name: 'Middle School issue', startTime: '25:00' },
                ],
              }
            : template,
        ),
      }));
    });
    await act(async () => {
      expect(await workspace.publishDraft('Update')).toBe(false);
    });
    expect(repository.saveDraft).toHaveBeenCalledTimes(1);
    expect(repository.publishDraft).not.toHaveBeenCalled();
    expect(workspace.error).toContain('(Middle School) / Middle School issue');
    expect(workspace.dirty).toBe(true);
  });
  it('does not block draft saves for unrelated publication validation errors', async () => {
    await render();
    await act(async () => {
      await Promise.resolve();
      workspace.updateDraft((draft) => ({
        ...draft,
        quickLinks: draft.quickLinks.map((link, index) =>
          index === 0 ? { ...link, url: 'http://invalid.example' } : link,
        ),
      }));
    });
    await act(async () => {
      expect(await workspace.saveDraft()).toBe(true);
    });
    expect(repository.saveDraft).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repository.saveDraft).mock.calls[0]?.[0].quickLinks[0]?.url).toBe(
      'http://invalid.example',
    );
  });
  it('locks edits and duplicate submissions during an operation', async () => {
    await render();
    await edit();
    let finish!: (result: { savedAt: string }) => void;
    vi.mocked(repository.saveDraft).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let saving!: Promise<boolean>;
    await act(async () => {
      await Promise.resolve();
      saving = workspace.saveDraft();
    });
    await act(async () => {
      await Promise.resolve();
      workspace.updateDraft((draft) => ({ ...draft, templates: [] }));
      expect(await workspace.saveDraft()).toBe(false);
    });
    expect(workspace.draft?.templates.length).toBeGreaterThan(0);
    await act(async () => {
      await Promise.resolve();
      finish({ savedAt: '2026-10-03T22:00:00Z' });
      await saving;
    });
    expect(repository.saveDraft).toHaveBeenCalledTimes(1);
  });
  it('ignores stale account responses and does not leak recovery across accounts', async () => {
    let release!: (snapshot: typeof server) => void;
    vi.mocked(repository.loadWorkspace).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    await render();
    await render({ ...identity, id: 'admin-b' });
    await edit('Account B');
    await act(async () => {
      await Promise.resolve();
      release(createDemoSnapshot());
    });
    expect(workspace.draft?.templates[0]?.name).toBe('Account B');
    expect(
      localStorage.getItem(recoveryKey('demo', identity.id, server.draft.settings.schoolId)),
    ).toBeNull();
  });
  it('does not turn a successful publication into a failure when refresh fails', async () => {
    await render();
    await edit();
    vi.mocked(repository.loadWorkspace).mockRejectedValueOnce(new Error('Read unavailable'));
    await act(async () => {
      await Promise.resolve();
      expect(await workspace.publishDraft('Update')).toBe(true);
    });
    expect(workspace.snapshot?.publishedVersion).toBe('v2');
    expect(workspace.dirty).toBe(false);
    expect(workspace.notice).toContain('publication succeeded');
    expect(workspace.error).toBeNull();
  });
  it('discards to the saved baseline locally, without resetting the published draft', async () => {
    await render();
    const savedName = workspace.draft?.templates[0]?.name;
    await edit();
    await act(async () => {
      await Promise.resolve();
      workspace.discardChanges();
    });
    expect(workspace.draft?.templates[0]?.name).toBe(savedName);
    expect(workspace.dirty).toBe(false);
    expect(repository.resetDraftToPublished).not.toHaveBeenCalled();
    expect(repository.loadWorkspace).toHaveBeenCalledTimes(1);
  });
  it('continues editing if local recovery storage is blocked', async () => {
    await render();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded');
    });
    await edit();
    expect(workspace.draft?.templates[0]?.name).toBe('My unsaved template');
    expect(workspace.notice).toContain('Local recovery is unavailable');
  });
  it("a clean tab and its cleanup do not erase another tab's unfinished work", async () => {
    await render();
    const key = recoveryKey('demo', identity.id, server.draft.settings.schoolId);
    const otherCopy = JSON.stringify({
      version: 1,
      writerId: 'another-tab',
      baselineSavedAt: server.draftSavedAt,
      dirty: true,
      draft: server.draft,
      editor: { publishSummary: 'Other tab is still typing' },
    });
    localStorage.setItem(key, otherCopy);
    await act(async () => {
      await workspace.refreshRoles();
    });
    expect(localStorage.getItem(key)).toBe(otherCopy);
    await act(async () => {
      root.render(null);
      await Promise.resolve();
    });
    expect(localStorage.getItem(key)).toBe(otherCopy);
  });
  it('explicitly discards a conflicting recovery copy only when the user chooses the server draft', async () => {
    const key = recoveryKey('demo', identity.id, server.draft.settings.schoolId);
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        writerId: 'another-tab',
        baselineSavedAt: 'older-save',
        dirty: true,
        draft: server.draft,
        editor: {},
      }),
    );
    await render();
    expect(workspace.recovery).not.toBeNull();
    await act(async () => {
      workspace.resolveRecovery(false);
      await Promise.resolve();
    });
    expect(workspace.recovery).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
  });
});
