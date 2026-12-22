import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthGate, AuthProvider } from './auth/AuthProvider';
import { AppShell } from './components/AppShell';
import { adminRepository, repositoryMode } from './data/runtime';
import { WorkspaceProvider } from './workspace/WorkspaceProvider';
import { SchedulePage } from './pages/SchedulePage';
import { HousePointsPage } from './pages/HousePointsPage';
import { SettingsPage } from './pages/SettingsPage';
import { DataPage } from './pages/DataPage';

export function App() {
  return (
    <AuthProvider repository={adminRepository} mode={repositoryMode}>
      <AuthGate>
        {adminRepository ? (
          <WorkspaceProvider repository={adminRepository}>
            <Routes>
              <Route element={<AppShell repository={adminRepository} />}>
                <Route index element={<Navigate to="/schedule" replace />} />
                <Route path="schedule" element={<SchedulePage />} />
                <Route path="house-points" element={<HousePointsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="data" element={<DataPage repository={adminRepository} />} />
                <Route path="calendar" element={<Navigate to="/schedule" replace />} />
                <Route
                  path="templates"
                  element={<Navigate to="/schedule?editor=templates" replace />}
                />
                <Route
                  path="day-markers"
                  element={<Navigate to="/schedule?editor=markers" replace />}
                />
                <Route path="themes" element={<Navigate to="/settings#themes" replace />} />
                <Route path="roles" element={<Navigate to="/data?view=users" replace />} />
                <Route path="history" element={<Navigate to="/data?view=history" replace />} />
                <Route path="quick-links" element={<Navigate to="/house-points" replace />} />
                <Route path="*" element={<Navigate to="/schedule" replace />} />
              </Route>
            </Routes>
          </WorkspaceProvider>
        ) : null}
      </AuthGate>
    </AuthProvider>
  );
}
