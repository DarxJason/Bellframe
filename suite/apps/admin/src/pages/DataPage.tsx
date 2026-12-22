import { useSearchParams } from 'react-router-dom';
import type { AdminRepository } from '../data/repository';
import { PageHeader } from '../components/PageHeader';
import { HistoryPage } from './HistoryPage';
import { RolesPage } from './RolesPage';

export function DataPage({ repository }: { repository: AdminRepository }) {
  const [params, setParams] = useSearchParams();
  const users = params.get('view') === 'users';
  return (
    <div className="page data-page">
      <PageHeader title="Data" description="Publishing history and verified Google users." />
      <section className="data-workspace">
        <nav className="section-tabs" aria-label="Data views">
          <button
            type="button"
            aria-current={!users ? 'page' : undefined}
            className={!users ? 'active' : ''}
            onClick={() => setParams({ view: 'history' })}
          >
            Publishing history
          </button>
          <button
            type="button"
            aria-current={users ? 'page' : undefined}
            className={users ? 'active' : ''}
            onClick={() => setParams({ view: 'users' })}
          >
            Google users
          </button>
        </nav>
        <div hidden={users}>
          <HistoryPage embedded />
        </div>
        <div hidden={!users}>
          <RolesPage repository={repository} embedded />
        </div>
      </section>
    </div>
  );
}
