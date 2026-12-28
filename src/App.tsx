import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ToastProvider } from './hooks/useToast';
import { dismissSplash } from './lib/splash';
import { AdminPage } from './pages/AdminPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { VoterEntryPage } from './pages/VoterEntryPage';
import { VoterPage } from './pages/VoterPage';

export default function App() {
  useEffect(() => {
    dismissSplash();
  }, []);

  return (
    <ToastProvider>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/v" element={<VoterEntryPage />} />
        <Route path="/v/:token/:view?" element={<VoterPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/resultados" element={<AdminPage />} />
        <Route path="/admin/presentacion" element={<AdminPage />} />
        <Route path="/admin/presentacion/presentar" element={<AdminPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </ToastProvider>
  );
}
