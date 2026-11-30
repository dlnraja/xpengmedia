import { useTheme } from './context/ThemeContext';
import { lazy, Suspense, useCallback } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSpatialNavigation } from './hooks/useCarInput';
import { HomePage } from './pages/HomePage';
import { SettingsPage } from './pages/SettingsPage';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { Footer } from './components/layout/Footer';
import { CategoriesPage } from './pages/CategoriesPage';
import AllServicesPage from './pages/AllServicesPage';
import VideosPage from './pages/VideosPage';
import MusicPage from './pages/MusicPage';
import GamesPage from './pages/GamesPage';
import ChargingPage from './pages/ChargingPage';
import OtherServicesPage from './pages/OtherServicesPage';

// heavier pages are loaded on demand to keep the first load fast
const IptvPage = lazy(() => import('./pages/IptvPage'));
const CompatPage = lazy(() => import('./pages/CompatPage'));

export default function App() {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  // Escape / Back key: close an open sheet first, otherwise go back
  const onBack = useCallback(() => {
    const trap = document.querySelector<HTMLElement>('[data-focus-trap="true"]');
    if (trap) {
      trap.parentElement?.click();
      return;
    }
    if (location.pathname !== '/') navigate(-1);
  }, [location.pathname, navigate]);
  useSpatialNavigation(onBack);

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-500 ${
        theme === 'dark' ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <Navbar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto">
          <div className="min-h-screen px-4 py-6 md:px-8 md:py-10">
            <div className="mx-auto w-full max-w-6xl space-y-10">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/videos" element={<VideosPage />} />
                <Route path="/music" element={<MusicPage />} />
                <Route path="/games" element={<GamesPage />} />
                <Route path="/charging" element={<ChargingPage />} />
                <Route path="/other-services" element={<OtherServicesPage />} />
                <Route path="/all-services" element={<AllServicesPage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/iptv" element={<Suspense fallback={null}><IptvPage /></Suspense>} />
                <Route path="/compat" element={<Suspense fallback={null}><CompatPage /></Suspense>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
            <Footer />
          </div>
        </main>
      </div>
    </div>
  );
}
