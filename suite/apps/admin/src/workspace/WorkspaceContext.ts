import { createContext, useContext } from 'react';
import type { AdminData, AdminWorkspaceSnapshot, ValidationIssue } from '../domain/model';
import type { DraftRecovery, EditorState } from './recovery';

export type WorkspaceStatus = 'loading' | 'ready' | 'saving' | 'publishing' | 'error';

export type WorkspaceContextValue = {
  status: WorkspaceStatus;
  snapshot: AdminWorkspaceSnapshot | null;
  draft: AdminData | null;
  dirty: boolean;
  issues: ValidationIssue[];
  error: string | null;
  notice: string | null;
  editor: EditorState;
  recovery: DraftRecovery | null;
  updateEditor(updater: (current: EditorState) => EditorState): void;
  resolveRecovery(restore: boolean): void;
  discardChanges(): void;
  refreshRoles(): Promise<void>;
  updateDraft(updater: (current: AdminData) => AdminData): void;
  saveDraft(): Promise<boolean>;
  cancelDraft(): Promise<void>;
  publishDraft(changeSummary: string): Promise<boolean>;
  validate(): ValidationIssue[];
  reload(): Promise<void>;
  setNotice(message: string | null): void;
};

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const useWorkspace = (): WorkspaceContextValue => {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider.');
  return value;
};
