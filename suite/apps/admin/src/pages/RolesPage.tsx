import { useState } from 'react';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { useAuth } from '../auth/AuthContext';
import type { AdminRepository } from '../data/repository';
import type { LoginSource, MembershipRole, RoleAssignment } from '../domain/model';
import { PageHeader } from '../components/PageHeader';
import { Input, Select, StatusDot, EmptyState } from '../components/Form';

export function RolesPage({
  repository,
  embedded = false,
}: {
  repository: AdminRepository;
  embedded?: boolean;
}) {
  const workspace = useWorkspace();
  const auth = useAuth();
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | LoginSource>('all');
  const [edits, setEdits] = useState<Record<string, MembershipRole>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [updatedRoles, setUpdatedRoles] = useState<Record<string, RoleAssignment>>({});
  const { draft, snapshot } = workspace;
  if (!draft || !snapshot) return null;
  const roles = snapshot.roles
    .map((role) => updatedRoles[role.id] ?? role)
    .filter(
      (role) =>
        role.email.toLowerCase().includes(search.trim().toLowerCase()) &&
        (sourceFilter === 'all' || role.loginSources?.includes(sourceFilter)),
    );
  const save = async (assignment: RoleAssignment) => {
    if (assignment.userId === auth.identity?.id || busyId) return;
    const role = edits[assignment.id] ?? assignment.role;
    setBusyId(assignment.id);
    setMessage(null);
    try {
      const next = await repository.upsertRole(draft.settings.schoolId, {
        userId: assignment.userId,
        email: assignment.email,
        role,
      });
      setUpdatedRoles((current) => ({
        ...current,
        [assignment.id]: {
          ...next,
          ...(assignment.loginSources ? { loginSources: assignment.loginSources } : {}),
        },
      }));
      setEdits((current) => {
        const nextEdits = { ...current };
        delete nextEdits[assignment.id];
        return nextEdits;
      });
      setMessage(
        repository.mode === 'demo'
          ? 'Demo role updated on this device only.'
          : 'Role updated. Schedule edits are unchanged.',
      );
      try {
        await workspace.refreshRoles();
        setUpdatedRoles((current) => {
          const nextRoles = { ...current };
          delete nextRoles[assignment.id];
          return nextRoles;
        });
      } catch {
        setMessage(
          'Role updated, but the user list could not be refreshed. Schedule edits are unchanged.',
        );
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Role could not be saved. Your selection is retained.',
      );
    } finally {
      setBusyId(null);
    }
  };
  return (
    <div className={embedded ? 'data-section' : 'page'}>
      <PageHeader
        title="Google users"
        level={embedded ? 2 : 1}
        description="Roles take effect immediately, separately from the schedule draft."
        actions={
          <div className="user-filters">
            <Input
              type="search"
              aria-label="Search users"
              placeholder="Search users by email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Select
              aria-label="Filter users by sign-in source"
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value as 'all' | LoginSource)}
            >
              <option value="all">All Google users</option>
              <option value="extension">Extension</option>
              <option value="website">Website</option>
            </Select>
          </div>
        }
      />
      {repository.mode === 'demo' ? (
        <p className="demo-callout">
          Local role simulation. Demo changes cannot grant production access.
        </p>
      ) : null}
      {message ? (
        <p className="inline-notice" role="status">
          {message}
        </p>
      ) : null}
      <div className="table-wrap">
        <table className="data-table users-table">
          <thead>
            <tr>
              <th>School email</th>
              <th>Signs in to</th>
              <th>Role</th>
              <th>Last Google sign-in</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((assignment) => {
              const isSelf = assignment.userId === auth.identity?.id;
              const selectedRole = edits[assignment.id] ?? assignment.role;
              return (
                <tr key={assignment.id}>
                  <td>
                    <strong>{assignment.email}</strong>
                    {isSelf ? <small>Current session</small> : null}
                    <details className="user-details">
                      <summary>Details</summary>
                      <span>
                        User ID <code>{assignment.userId}</code>
                      </span>
                      <span>Membership status: {assignment.status}</span>
                    </details>
                  </td>
                  <td>
                    {assignment.loginSources?.length ? (
                      <div className="user-source-list">
                        {assignment.loginSources.includes('website') ? (
                          <StatusDot tone="info">Website</StatusDot>
                        ) : null}
                        {assignment.loginSources.includes('extension') ? (
                          <StatusDot tone="info">Extension</StatusDot>
                        ) : null}
                      </div>
                    ) : (
                      'Not yet recorded'
                    )}
                  </td>
                  <td>
                    {isSelf ? (
                      <StatusDot tone="info">Administrator</StatusDot>
                    ) : (
                      <Select
                        aria-label={`Role for ${assignment.email}`}
                        disabled={Boolean(busyId)}
                        value={selectedRole}
                        onChange={(event) =>
                          setEdits((current) => ({
                            ...current,
                            [assignment.id]: event.target.value as MembershipRole,
                          }))
                        }
                      >
                        <option value="student">Student</option>
                        <option value="staff">Staff</option>
                        <option value="admin">Administrator</option>
                      </Select>
                    )}
                  </td>
                  <td>
                    {assignment.lastSignedInAt
                      ? new Intl.DateTimeFormat('en-US', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                          timeZone: 'America/New_York',
                        }).format(new Date(assignment.lastSignedInAt))
                      : '—'}
                  </td>
                  <td>
                    <button
                      className="button primary"
                      type="button"
                      disabled={isSelf || Boolean(busyId) || selectedRole === assignment.role}
                      onClick={() => void save(assignment)}
                    >
                      {busyId === assignment.id ? 'Saving…' : 'Save role'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!roles.length ? (
        <EmptyState
          title={
            search
              ? 'No matching users'
              : sourceFilter === 'all'
                ? 'No Google users yet'
                : `No ${sourceFilter} users yet`
          }
        >
          {search
            ? 'Try a different school email.'
            : sourceFilter === 'all'
              ? 'Verified Google users appear here after they sign in.'
              : `Verified users who sign in to the ${sourceFilter} will appear here.`}
        </EmptyState>
      ) : null}
    </div>
  );
}
