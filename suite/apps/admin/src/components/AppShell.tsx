import { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import type { AdminRepository } from '../data/repository';
import { useAuth } from '../auth/AuthContext';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { hasPendingEditorChanges } from '../workspace/recovery';
import { Icon, type IconName } from './Icon';
import { IconButton, Textarea } from './Form';
import { PreviewPanel } from './PreviewPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { Dialog } from './Dialog';
import { IssuePanel } from './IssuePanel';
import { WarningDismissalProvider } from './WarningDismissalProvider';
import { WarningStack } from './WarningStack';
import { warningDismissalStorageKey } from './warningDismissals';
import { validateAdminData } from '../domain/validation';

const navigation: { to: string; label: string; icon: IconName }[] = [
  { to: '/schedule', label: 'Schedule', icon: 'calendar' },
  { to: '/house-points', label: 'House points', icon: 'trophy' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
  { to: '/data', label: 'Data', icon: 'data' },
];

export function AppShell({ repository }: { repository: AdminRepository }) {
  const auth = useAuth();
  const workspace = useWorkspace();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [showPublishIssues, setShowPublishIssues] = useState(false);
  const [confirm, setConfirm] = useState<'discard' | 'reset' | null>(null);
  const summary = workspace.editor.publishSummary ?? '';
  const activeTitle =
    navigation.find((item) => location.pathname.startsWith(item.to))?.label ?? 'Bellframe Admin';
  const busy = workspace.status === 'saving' || workspace.status === 'publishing';
  const unsaved = workspace.dirty || hasPendingEditorChanges(workspace.editor);
  const currentIssues = useMemo(
    () => (workspace.draft ? validateAdminData(workspace.draft) : []),
    [workspace.draft],
  );
  const warningStorageKey = warningDismissalStorageKey(
    repository.mode,
    auth.identity?.id ?? 'unknown',
    workspace.draft?.settings.schoolId ?? 'unknown',
  );
  const confirmPublish = async () => {
    if (await workspace.publishDraft(summary)) setPublishOpen(false);
  };
  const navigationContent = (
    <nav aria-label="Administration">
      <ul>
        {navigation.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} onClick={() => setMenuOpen(false)}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
  return (
    <WarningDismissalProvider
      key={warningStorageKey}
      storageKey={warningStorageKey}
      activeIssues={currentIssues}
    >
      <div className={`admin-shell ${menuOpen ? 'menu-open' : ''}`}>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <aside className="admin-sidebar">
          <div className="sidebar-brand">
            <Icon name="clock" />
            <span>
              <strong>Bellframe</strong>
              <small>Admin</small>
            </span>
          </div>
          {navigationContent}
          <div className="sidebar-footer">
            <strong>{workspace.draft?.settings.schoolName ?? 'Example Academy'}</strong>
            <small>America/New_York</small>
          </div>
        </aside>
        <div className="admin-main">
          <header className="admin-topbar">
            <IconButton
              label="Toggle navigation"
              className="mobile-menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((value) => !value)}
            >
              <Icon name="menu" />
            </IconButton>
            <div className="topbar-title">
              <strong>{activeTitle}</strong>
            </div>
            <div className="topbar-actions">
              <span className={unsaved ? 'unsaved-indicator' : 'saved-indicator'}>
                {unsaved ? 'Unsaved changes' : 'Draft saved'}
              </span>
              <button
                className="button preview-toggle"
                type="button"
                onClick={() => setPreviewOpen(true)}
              >
                <Icon name="preview" /> Preview
              </button>
              <details className="account-menu">
                <summary aria-label="Account">
                  <span className="account-avatar">
                    <Icon name="user" />
                  </span>
                </summary>
                <div>
                  <strong>{auth.identity?.email}</strong>
                  <small>
                    {repository.mode === 'demo' ? 'Demo administrator' : 'Administrator'}
                  </small>
                  {repository.mode === 'supabase' ? (
                    <button className="button" type="button" onClick={() => void auth.signOut()}>
                      <Icon name="logout" /> Sign out
                    </button>
                  ) : null}
                </div>
              </details>
            </div>
          </header>
          <div className="workspace-messages">
            {repository.mode === 'demo' ? (
              <div className="demo-banner">
                <Icon name="warning" />
                <strong>Development demo</strong>
                <span>Local browser data only · simulated publishing · no production access</span>
              </div>
            ) : null}
            {workspace.error ? (
              <div className="global-message error" role="alert">
                <span>{workspace.error}</span>
                {!workspace.draft ? (
                  <button type="button" onClick={() => void workspace.reload()}>
                    Retry loading
                  </button>
                ) : (
                  <span> Your work is retained. Retry the action when ready.</span>
                )}
              </div>
            ) : null}
            {workspace.notice ? (
              <div className="global-message" role="status">
                <span>{workspace.notice}</span>
                <button
                  type="button"
                  aria-label="Dismiss message"
                  onClick={() => workspace.setNotice(null)}
                >
                  <Icon name="close" />
                </button>
              </div>
            ) : null}
            <WarningStack issues={currentIssues} />
          </div>
          <main className="workspace-content" id="main-content" tabIndex={-1} aria-busy={busy}>
            {!workspace.draft && workspace.status === 'loading' ? (
              <div className="workspace-loading">
                <Icon name="refresh" className="loading-icon" />
                <strong>Loading schedule workspace…</strong>
              </div>
            ) : (
              <ErrorBoundary title="This editor encountered an error" resetKey={location.pathname}>
                <fieldset
                  className="workspace-editors"
                  disabled={busy || Boolean(workspace.recovery)}
                >
                  <legend className="sr-only">Administration workspace</legend>
                  <Outlet />
                </fieldset>
              </ErrorBoundary>
            )}
          </main>
          <footer className="action-dock">
            <div className="action-state">
              <span className={unsaved ? 'state-dot warning' : 'state-dot good'} />
              <span>
                {busy
                  ? workspace.status === 'saving'
                    ? 'Saving draft…'
                    : 'Publishing…'
                  : unsaved
                    ? 'Unsaved changes'
                    : 'Draft saved'}
              </span>
              {workspace.snapshot?.publishedVersion ? (
                <small title={workspace.snapshot.publishedVersion}>
                  Published{' '}
                  {workspace.snapshot.publishedAt
                    ? new Intl.DateTimeFormat('en-US', {
                        month: 'short',
                        day: 'numeric',
                        timeZone: 'America/New_York',
                      }).format(new Date(workspace.snapshot.publishedAt))
                    : workspace.snapshot.publishedVersion}
                </small>
              ) : null}
            </div>
            <div className="dock-actions">
              <details className="draft-menu">
                <summary className="button" aria-label="Draft options">
                  <Icon name="menu" />
                </summary>
                <div>
                  <button
                    className="validate-menu-item"
                    type="button"
                    disabled={busy || !workspace.draft}
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      workspace.validate();
                    }}
                  >
                    Validate draft
                  </button>
                  <button
                    type="button"
                    disabled={busy || !workspace.draft}
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      setConfirm('reset');
                    }}
                  >
                    Reset draft to published
                  </button>
                </div>
              </details>
              <button
                className="button discard-button"
                type="button"
                disabled={busy || !unsaved}
                onClick={() => setConfirm('discard')}
              >
                Discard changes
              </button>
              <button
                className="button validate-button"
                type="button"
                disabled={busy || !workspace.draft}
                onClick={() => workspace.validate()}
              >
                <Icon name="check" /> Validate
              </button>
              <button
                className="button"
                type="button"
                disabled={busy || !workspace.dirty || Boolean(workspace.editor.override?.changed)}
                onClick={(event) => {
                  const button = event.currentTarget;
                  void workspace.saveDraft().then(() =>
                    requestAnimationFrame(() => {
                      if (button.isConnected && document.activeElement === document.body)
                        button.focus();
                    }),
                  );
                }}
              >
                <Icon name="save" />
                <span>{workspace.status === 'saving' ? 'Saving…' : 'Save draft'}</span>
              </button>
              <button
                className="button primary"
                type="button"
                disabled={busy || !workspace.draft || Boolean(workspace.editor.override?.changed)}
                onClick={() => {
                  workspace.validate();
                  setShowPublishIssues(false);
                  setPublishOpen(true);
                }}
              >
                <Icon name="publish" />
                {workspace.status === 'publishing' ? 'Publishing…' : 'Publish'}
              </button>
            </div>
          </footer>
        </div>
        {menuOpen ? (
          <Dialog
            title="Navigation"
            onClose={() => setMenuOpen(false)}
            className="navigation-drawer"
          >
            {navigationContent}
          </Dialog>
        ) : null}
        {previewOpen ? (
          <Dialog
            title="Extension preview"
            onClose={() => setPreviewOpen(false)}
            className="preview-drawer"
          >
            <ErrorBoundary title="The extension preview encountered an error">
              <PreviewPanel />
            </ErrorBoundary>
          </Dialog>
        ) : null}
        {publishOpen ? (
          <Dialog
            title="Publish schedule"
            dismissible={!busy}
            description="Create one versioned snapshot for Bellframe Extension."
            onClose={() => {
              if (!busy) setPublishOpen(false);
            }}
          >
            <fieldset className="dialog-fields" disabled={busy}>
              {workspace.issues.length ? (
                <div className="publish-validation">
                  <strong>
                    {workspace.issues.length} validation suggestion
                    {workspace.issues.length === 1 ? '' : 's'}
                  </strong>
                  <span>Suggestions do not block publishing. Review them or keep editing.</span>
                  <button
                    className="button compact"
                    type="button"
                    aria-expanded={showPublishIssues}
                    onClick={() => setShowPublishIssues((value) => !value)}
                  >
                    {showPublishIssues ? 'Hide suggestions' : 'Review suggestions'}
                  </button>
                  {showPublishIssues ? <IssuePanel issues={workspace.issues} /> : null}
                </div>
              ) : (
                <p className="publish-validation good">
                  <Icon name="check" />
                  Validation passed.
                </p>
              )}
              <label className="field" htmlFor="publish-change-summary">
                <span className="field-label">Change summary</span>
                <Textarea
                  id="publish-change-summary"
                  rows={4}
                  maxLength={500}
                  value={summary}
                  placeholder="What changed for students and staff?"
                  onChange={(event) =>
                    workspace.updateEditor((current) => ({
                      ...current,
                      publishSummary: event.target.value,
                    }))
                  }
                />
              </label>
              <div className="dialog-actions">
                <button className="button" type="button" onClick={() => setPublishOpen(false)}>
                  Keep editing
                </button>
                <span className="dialog-spacer" />
                <button
                  className="button primary"
                  type="button"
                  disabled={!summary.trim() || busy}
                  onClick={() => void confirmPublish()}
                >
                  {busy
                    ? 'Publishing…'
                    : repository.mode === 'demo'
                      ? 'Simulate publish'
                      : 'Confirm publish'}
                </button>
              </div>
            </fieldset>
          </Dialog>
        ) : null}
        {confirm ? (
          <Dialog
            title={confirm === 'discard' ? 'Discard unsaved changes?' : 'Reset draft to published?'}
            dismissible={!busy}
            description={
              confirm === 'discard'
                ? 'Return to your last saved draft. Your published schedule stays unchanged.'
                : 'Replace the saved draft and all unfinished work with the current published schedule.'
            }
            onClose={() => {
              if (!busy) setConfirm(null);
            }}
          >
            <div className="dialog-actions">
              <button
                className="button"
                type="button"
                disabled={busy}
                onClick={() => setConfirm(null)}
              >
                Keep editing
              </button>
              <span className="dialog-spacer" />
              <button
                className="button danger"
                type="button"
                disabled={busy}
                onClick={() => {
                  if (confirm === 'discard') {
                    workspace.discardChanges();
                    setConfirm(null);
                  } else void workspace.cancelDraft().then(() => setConfirm(null));
                }}
              >
                {busy ? 'Resetting…' : confirm === 'discard' ? 'Discard changes' : 'Reset draft'}
              </button>
            </div>
          </Dialog>
        ) : null}
        {workspace.recovery ? (
          <Dialog
            title="Recover unfinished work?"
            dismissible={false}
            description="The server draft was saved after your local recovery copy. Choose which version to continue editing."
            onClose={() => workspace.resolveRecovery(false)}
          >
            <div className="dialog-actions">
              <button
                className="button"
                type="button"
                onClick={() => workspace.resolveRecovery(false)}
              >
                Use server draft
              </button>
              <span className="dialog-spacer" />
              <button
                className="button primary"
                type="button"
                onClick={() => workspace.resolveRecovery(true)}
              >
                Restore local work
              </button>
            </div>
          </Dialog>
        ) : null}
      </div>
    </WarningDismissalProvider>
  );
}
