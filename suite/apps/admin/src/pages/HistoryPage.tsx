import { useWorkspace } from '../workspace/WorkspaceContext';
import { PageHeader } from '../components/PageHeader';
import { StatusDot } from '../components/Form';
import { Input, EmptyState } from '../components/Form';
import { useState } from 'react';

export function HistoryPage({ embedded = false }: { embedded?: boolean }) {
  const { snapshot } = useWorkspace();
  const [search, setSearch] = useState('');
  if (!snapshot) return null;
  const entries = snapshot.history.filter((entry) =>
    `${entry.version} ${entry.publishedBy} ${entry.changeSummary}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <div className={embedded ? 'data-section' : 'page'}>
      <PageHeader
        title="Publishing history"
        level={embedded ? 2 : 1}
        description="Immutable versions and change summaries provide the schedule's audit trail."
        actions={
          <Input
            type="search"
            aria-label="Search history"
            placeholder="Search history"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
      />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Version</th>
              <th>Published</th>
              <th>Published by</th>
              <th>Change summary</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td>
                  <strong>{entry.version}</strong>
                  {entry.version === snapshot.publishedVersion ? (
                    <StatusDot tone="good">Current</StatusDot>
                  ) : null}
                </td>
                <td>
                  {new Intl.DateTimeFormat('en-US', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: 'America/New_York',
                  }).format(new Date(entry.publishedAt))}
                </td>
                <td>{entry.publishedBy}</td>
                <td className="summary-cell">{entry.changeSummary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {entries.length === 0 ? (
        <EmptyState title={search ? 'No matching publications' : 'No publishing history'}>
          {search
            ? 'Try a different version, publisher, or change summary.'
            : 'Publish a schedule to see its history here.'}
        </EmptyState>
      ) : null}
    </div>
  );
}
