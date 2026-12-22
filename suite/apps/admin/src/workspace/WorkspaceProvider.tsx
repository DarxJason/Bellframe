import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AdminData, AdminWorkspaceSnapshot, ValidationIssue } from '../domain/model';
import { cloneAdminData, createId, normalizeAdminData } from '../domain/model';
import { validateAdminData, validateScheduleBlockTimes } from '../domain/validation';
import type { AdminRepository } from '../data/repository';
import { useAuth } from '../auth/AuthContext';
import {
  WorkspaceContext,
  type WorkspaceContextValue,
  type WorkspaceStatus,
} from './WorkspaceContext';
import {
  hasPendingEditorChanges,
  parseRecovery,
  recoveryKey,
  type DraftRecovery,
  type EditorState,
} from './recovery';

export function WorkspaceProvider({
  repository,
  children,
}: {
  repository: AdminRepository;
  children: ReactNode;
}) {
  const auth = useAuth();
  const identityId = auth.identity?.id ?? null;
  const [status, setStatus] = useState<WorkspaceStatus>('loading');
  const [snapshot, setSnapshot] = useState<AdminWorkspaceSnapshot | null>(null);
  const [draft, setDraft] = useState<AdminData | null>(null);
  const [dirty, setDirty] = useState(false);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState>({});
  const [recovery, setRecovery] = useState<DraftRecovery | null>(null);
  const [writerId] = useState(() => createId('recovery-writer'));
  const generation = useRef(0);
  const busy = useRef(false);
  const loadedIdentity = useRef<string | null>(null);
  const state = useRef({ draft, snapshot, dirty, editor, recovery, identityId });
  useLayoutEffect(() => {
    state.current = { draft, snapshot, dirty, editor, recovery, identityId };
  }, [draft, snapshot, dirty, editor, recovery, identityId]);
  const pendingPublish = useRef<{ fingerprint: string; idempotencyKey: string } | null>(null);
  const storageWarning = useRef(false);

  const persistRecovery = useCallback(() => {
    const current = state.current;
    if (
      !current.draft ||
      !current.snapshot ||
      !current.identityId ||
      current.recovery ||
      loadedIdentity.current !== current.identityId
    )
      return;
    try {
      const key = recoveryKey(repository.mode, current.identityId, current.draft.settings.schoolId);
      if (current.dirty || hasPendingEditorChanges(current.editor)) {
        const saved: DraftRecovery = {
          version: 1,
          writerId,
          baselineSavedAt: current.snapshot.draftSavedAt,
          draft: current.draft,
          dirty: current.dirty,
          editor: current.editor,
        };
        window.localStorage.setItem(key, JSON.stringify(saved));
      } else {
        const stored = parseRecovery(
          window.localStorage.getItem(key),
          current.draft.settings.schoolId,
        );
        if (stored?.writerId === writerId) window.localStorage.removeItem(key);
      }
    } catch {
      if (!storageWarning.current) {
        storageWarning.current = true;
        setNotice(
          'Local recovery is unavailable in this browser. Keep this tab open until you save.',
        );
      }
    }
  }, [repository.mode, writerId]);

  const reload = useCallback(async (): Promise<void> => {
    if (!identityId || (loadedIdentity.current === identityId && state.current.draft)) return;
    const request = ++generation.current;
    setStatus('loading');
    setError(null);
    try {
      const next = await repository.loadWorkspace();
      if (request !== generation.current || state.current.identityId !== identityId) return;
      loadedIdentity.current = identityId;
      setSnapshot(next);
      setDraft(cloneAdminData(next.draft));
      setDirty(false);
      setIssues([]);
      try {
        const recovered = parseRecovery(
          window.localStorage.getItem(
            recoveryKey(repository.mode, identityId, next.draft.settings.schoolId),
          ),
          next.draft.settings.schoolId,
        );
        if (recovered?.baselineSavedAt === next.draftSavedAt) {
          setDraft(recovered.draft);
          setDirty(recovered.dirty);
          setEditor(recovered.editor);
          setNotice('Recovered your unfinished work from this device.');
        } else if (recovered) setRecovery(recovered);
      } catch {
        setNotice('Local recovery is unavailable. You can continue editing and save normally.');
      }
      setStatus('ready');
    } catch (loadError) {
      if (request !== generation.current) return;
      setStatus('error');
      setError(
        loadError instanceof Error ? loadError.message : 'The admin workspace could not be loaded.',
      );
    }
  }, [identityId, repository]);

  useEffect(() => {
    let active = true;
    busy.current = false;
    loadedIdentity.current = null;
    pendingPublish.current = null;
    queueMicrotask(() => {
      if (!active) return;
      setSnapshot(null);
      setDraft(null);
      setDirty(false);
      setEditor({});
      setRecovery(null);
      setNotice(null);
      void reload();
    });
    return () => {
      active = false;
      generation.current += 1;
    };
  }, [reload]);
  useEffect(() => {
    persistRecovery();
  }, [draft, dirty, editor, snapshot, recovery, persistRecovery]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      persistRecovery();
      if (!state.current.dirty && !hasPendingEditorChanges(state.current.editor)) return;
      event.preventDefault();
      event.returnValue = '';
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') persistRecovery();
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      persistRecovery();
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [persistRecovery]);

  const updateDraft = useCallback((updater: (current: AdminData) => AdminData) => {
    if (busy.current || state.current.recovery) return;
    setDraft((current) => (current ? updater(current) : current));
    setDirty(true);
    setIssues([]);
    setNotice(null);
  }, []);
  const updateEditor = useCallback((updater: (current: EditorState) => EditorState) => {
    if (!busy.current && !state.current.recovery) setEditor(updater);
  }, []);
  const resolveRecovery = useCallback(
    (restore: boolean) => {
      const current = state.current;
      if (!restore && current.recovery && current.identityId) {
        try {
          const key = recoveryKey(
            repository.mode,
            current.identityId,
            current.recovery.draft.settings.schoolId,
          );
          const stored = parseRecovery(
            window.localStorage.getItem(key),
            current.recovery.draft.settings.schoolId,
          );
          // Discard only the copy the user reviewed, not newer work from another tab.
          if (JSON.stringify(stored) === JSON.stringify(current.recovery))
            window.localStorage.removeItem(key);
        } catch {
          setNotice('The local recovery copy could not be removed. Editing can continue.');
        }
      }
      if (restore && state.current.recovery) {
        setDraft(state.current.recovery.draft);
        setDirty(true);
        setEditor(state.current.recovery.editor);
        setNotice('Recovered work restored. Review it before saving over the newer server draft.');
      }
      setRecovery(null);
    },
    [repository.mode],
  );
  const discardChanges = useCallback(() => {
    if (busy.current || !state.current.snapshot) return;
    setDraft(cloneAdminData(state.current.snapshot.draft));
    setDirty(false);
    setIssues([]);
    setEditor((current) => ({ ...current, override: undefined, publishSummary: undefined }));
    setError(null);
    setNotice('Unsaved changes discarded. Your saved draft is unchanged.');
  }, []);
  const validate = useCallback((): ValidationIssue[] => {
    const next = draft ? validateAdminData(draft) : [];
    setIssues(next);
    setNotice(
      next.length
        ? `${next.length} validation item${next.length === 1 ? '' : 's'} found.`
        : 'Validation passed — the draft is ready to publish.',
    );
    return next;
  }, [draft]);
  const refreshRoles = useCallback(async () => {
    const current = state.current;
    if (!current.draft) return;
    const request = generation.current;
    const roles = await repository.listRoles(current.draft.settings.schoolId);
    if (request === generation.current)
      setSnapshot((latest) => (latest ? { ...latest, roles } : latest));
  }, [repository]);

  const saveDraft = useCallback(async (): Promise<boolean> => {
    const current = state.current;
    if (!current.draft || busy.current || current.recovery) return false;
    if (current.editor.override?.changed) {
      setNotice('Apply or discard the unfinished one-off override before saving.');
      return false;
    }
    const timeIssues = validateScheduleBlockTimes(current.draft);
    if (timeIssues.length) {
      setIssues(timeIssues);
      const first = timeIssues[0]!;
      setError(
        `Fix schedule block times before saving: ${first.scope}: ${first.message}${timeIssues.length > 1 ? ` (${timeIssues.length - 1} more).` : ''}`,
      );
      setNotice(null);
      return false;
    }
    busy.current = true;
    const request = generation.current;
    setStatus('saving');
    setError(null);
    const normalized = normalizeAdminData(current.draft);
    try {
      const result = await repository.saveDraft(normalized);
      if (request !== generation.current) return false;
      setSnapshot((latest) =>
        latest
          ? { ...latest, draft: cloneAdminData(normalized), draftSavedAt: result.savedAt }
          : latest,
      );
      setDraft(cloneAdminData(normalized));
      setDirty(false);
      try {
        const next = await repository.loadWorkspace();
        if (request !== generation.current) return false;
        setSnapshot(next);
        setDraft(cloneAdminData(next.draft));
        setNotice(repository.mode === 'demo' ? 'Demo draft saved on this device.' : 'Draft saved.');
      } catch {
        setNotice(
          'Draft saved. The workspace could not be refreshed; your saved changes are safe.',
        );
      }
      return true;
    } catch (saveError) {
      if (request === generation.current)
        setError(
          saveError instanceof Error
            ? saveError.message
            : 'The draft could not be saved. Click Save draft to retry.',
        );
      return false;
    } finally {
      if (request === generation.current) {
        busy.current = false;
        setStatus('ready');
      }
    }
  }, [repository]);
  const cancelDraft = useCallback(async (): Promise<void> => {
    const current = state.current;
    if (!current.draft || busy.current || current.recovery) return;
    busy.current = true;
    const request = generation.current;
    setStatus('saving');
    setError(null);
    try {
      const next = await repository.resetDraftToPublished(current.draft.settings.schoolId);
      if (request !== generation.current) return;
      setSnapshot(next);
      setDraft(cloneAdminData(next.draft));
      setDirty(false);
      setIssues([]);
      setEditor((latest) => ({ ...latest, override: undefined, publishSummary: undefined }));
      setNotice('Draft reset to the published version.');
    } catch (cancelError) {
      if (request === generation.current)
        setError(
          cancelError instanceof Error ? cancelError.message : 'The draft could not be reset.',
        );
    } finally {
      if (request === generation.current) {
        busy.current = false;
        setStatus('ready');
      }
    }
  }, [repository]);

  const publishDraft = useCallback(
    async (changeSummary: string): Promise<boolean> => {
      const current = state.current;
      if (!current.draft || !auth.identity || busy.current || current.recovery) return false;
      if (current.editor.override?.changed) {
        setNotice('Apply or discard the unfinished one-off override before publishing.');
        return false;
      }
      if (!changeSummary.trim() || changeSummary.trim().length > 500) {
        setNotice('Add a change summary between 1 and 500 characters.');
        return false;
      }
      const normalized = normalizeAdminData(current.draft);
      setIssues(validateAdminData(normalized));
      const timeIssues = validateScheduleBlockTimes(normalized);
      if (timeIssues.length) {
        const first = timeIssues[0]!;
        setError(
          `Fix schedule block times before publishing: ${first.scope}: ${first.message}${timeIssues.length > 1 ? ` (${timeIssues.length - 1} more).` : ''}`,
        );
        setNotice(null);
        return false;
      }
      busy.current = true;
      const request = generation.current;
      setStatus('publishing');
      setError(null);
      try {
        if (current.dirty) {
          const saved = await repository.saveDraft(normalized);
          if (request !== generation.current) return false;
          setSnapshot((latest) =>
            latest
              ? { ...latest, draft: cloneAdminData(normalized), draftSavedAt: saved.savedAt }
              : latest,
          );
        }
        if (request !== generation.current) return false;
        const fingerprint = JSON.stringify({
          draft: normalized,
          changeSummary: changeSummary.trim(),
        });
        const idempotencyKey =
          pendingPublish.current?.fingerprint === fingerprint
            ? pendingPublish.current.idempotencyKey
            : createId('publish');
        pendingPublish.current = { fingerprint, idempotencyKey };
        const result = await repository.publishDraft({
          schoolId: normalized.settings.schoolId,
          changeSummary: changeSummary.trim(),
          idempotencyKey,
          actorEmail: auth.identity.email,
          actorId: auth.identity.id,
        });
        if (request !== generation.current) return false;
        // Publication success is independent of whether the follow-up read succeeds.
        pendingPublish.current = null;
        setDraft(cloneAdminData(normalized));
        setDirty(false);
        setEditor((latest) => ({ ...latest, publishSummary: undefined }));
        const actorEmail = auth.identity.email;
        setSnapshot((latest) =>
          latest
            ? {
                ...latest,
                draft: cloneAdminData(normalized),
                published: cloneAdminData(normalized),
                publishedByVersion: {
                  ...latest.publishedByVersion,
                  [result.version]: cloneAdminData(normalized),
                },
                publishedVersion: result.version,
                publishedAt: result.publishedAt,
                history: [
                  {
                    id: idempotencyKey,
                    version: result.version,
                    publishedAt: result.publishedAt,
                    publishedBy: actorEmail,
                    changeSummary: changeSummary.trim(),
                  },
                  ...latest.history,
                ],
              }
            : latest,
        );
        try {
          const next = await repository.loadWorkspace();
          if (request !== generation.current) return false;
          setSnapshot(next);
          setDraft(cloneAdminData(next.draft));
          setNotice(
            repository.mode === 'demo'
              ? `Simulated publish ${result.version}. Nothing was sent to production.`
              : `Published ${result.version}.`,
          );
        } catch {
          setNotice(
            `Published ${result.version}. The workspace could not be refreshed; the publication succeeded.`,
          );
        }
        return true;
      } catch (publishError) {
        if (request === generation.current)
          setError(
            publishError instanceof Error
              ? publishError.message
              : 'The schedule could not be published. Your work is retained.',
          );
        return false;
      } finally {
        if (request === generation.current) {
          busy.current = false;
          setStatus('ready');
        }
      }
    },
    [auth.identity, repository],
  );
  const value = useMemo<WorkspaceContextValue>(
    () => ({
      status,
      snapshot,
      draft,
      dirty,
      issues,
      error,
      notice,
      editor,
      recovery,
      updateDraft,
      updateEditor,
      resolveRecovery,
      discardChanges,
      refreshRoles,
      saveDraft,
      cancelDraft,
      publishDraft,
      validate,
      reload,
      setNotice,
    }),
    [
      status,
      snapshot,
      draft,
      dirty,
      issues,
      error,
      notice,
      editor,
      recovery,
      updateDraft,
      updateEditor,
      resolveRecovery,
      discardChanges,
      refreshRoles,
      saveDraft,
      cancelDraft,
      publishDraft,
      validate,
      reload,
    ],
  );
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
