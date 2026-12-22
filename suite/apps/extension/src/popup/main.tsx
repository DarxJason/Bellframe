import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@bellframe/ui/styles.css';
import './styles.css';
import { App } from './App';
import { loadLocalPopupBootstrap } from './bootstrap';

const root = document.getElementById('root');
if (!root) throw new Error('Bellframe popup root is missing.');

const initialBootstrap = await loadLocalPopupBootstrap();
window.__BELLFRAME_STOP_INSTANT__?.();

createRoot(root).render(
  <StrictMode>
    <App initialBootstrap={initialBootstrap} />
  </StrictMode>,
);

if (initialBootstrap.maintenance && Object.values(initialBootstrap.maintenance).some(Boolean)) {
  const maintenance = initialBootstrap.maintenance;
  const runMaintenance = () => {
    void import('./storage-maintenance').then(({ runPopupStorageMaintenance }) =>
      runPopupStorageMaintenance(
        maintenance,
        'public@school.example',
      ),
    );
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(runMaintenance);
  else window.setTimeout(runMaintenance, 0);
}
