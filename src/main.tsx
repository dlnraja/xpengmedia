import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { LocaleProvider } from './context/LocaleContext';
import { LauncherProvider } from './context/LauncherContext';
import './index.css';
import App from './App';

// A link shared to the installed app (Android share sheet) arrives as
// ?shared_url=... : hand M3U links to the IPTV page.
(() => {
  const q = new URLSearchParams(window.location.search);
  const shared = q.get('shared_url') || (q.get('shared_text') ?? '').match(/https?:\/\/\S+/)?.[0];
  if (shared) {
    window.history.replaceState(null, '', `${window.location.pathname}#/iptv?src=${encodeURIComponent(shared)}`);
  }
})();

// Offline shell + faster repeat visits (production build only)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => undefined);
  });
}

// Utilisation de HashRouter pour une meilleure compatibilité avec GitHub Pages
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <ThemeProvider>
        <LocaleProvider>
          <FavoritesProvider>
            <LauncherProvider>
              <App />
            </LauncherProvider>
          </FavoritesProvider>
        </LocaleProvider>
      </ThemeProvider>
    </HashRouter>
  </StrictMode>
);
