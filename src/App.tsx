import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Header } from './components/layout/Header';
import { SessionWarning } from './components/layout/SessionWarning';
import { Navigation } from './components/layout/Navigation';
import { UploadMappingPage } from './pages/UploadMappingPage';
import { DashboardPage } from './pages/DashboardPage';
import { DuplicatesPage } from './pages/DuplicatesPage';
import { MissingEntriesPage } from './pages/MissingEntriesPage';
import { MasterMappingPage } from './pages/MasterMappingPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { ExportPage } from './pages/ExportPage';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <div className="app">
          <Header />
          <SessionWarning />
          <Navigation />
          <main className="main-content">
            <Routes>
              <Route path="/" element={<UploadMappingPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/duplicates" element={<DuplicatesPage />} />
              <Route path="/missing" element={<MissingEntriesPage />} />
              <Route path="/master-mapping" element={<MasterMappingPage />} />
              <Route path="/audit" element={<AuditLogPage />} />
              <Route path="/export" element={<ExportPage />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AppProvider>
  );
}
