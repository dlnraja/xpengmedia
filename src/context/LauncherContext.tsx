import React, { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

// loaded on first use to keep the first page load small
const ServiceLauncher = lazy(() => import('../components/launch/ServiceLauncher').then((m) => ({ default: m.ServiceLauncher })));

export interface LaunchPrefs {
  /** Open regular sites in a new tab instead of the current one. */
  preferNewTab: boolean;
  /** Skip the DRM warning and go straight to the site. */
  skipDrmWarning: boolean;
}

interface LaunchRequest {
  url: string;
  name?: string;
  /** Show every option instead of running the chain (long press). */
  menu?: boolean;
}

interface LauncherContextType {
  launch: (req: LaunchRequest) => void;
  prefs: LaunchPrefs;
  setPrefs: (p: Partial<LaunchPrefs>) => void;
}

const KEY = 'xm_launch_prefs_v1';
const DEFAULT_PREFS: LaunchPrefs = { preferNewTab: false, skipDrmWarning: false };

const LauncherContext = createContext<LauncherContextType | undefined>(undefined);

export const LauncherProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [request, setRequest] = useState<LaunchRequest | null>(null);
  const [prefs, setPrefsState] = useState<LaunchPrefs>(() => {
    try {
      return { ...DEFAULT_PREFS, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<LaunchPrefs>) };
    } catch {
      return DEFAULT_PREFS;
    }
  });

  const setPrefs = useCallback((p: Partial<LaunchPrefs>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...p };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const launch = useCallback((req: LaunchRequest) => setRequest({ ...req }), []);

  // Every external link (<a target="_blank" href="http...">) goes through the
  // launch chain. A tap runs it, a long press (contextmenu) shows all options.
  // Opt out with data-launch="off"; data-launch-menu="off" keeps the element's
  // own long-press behaviour. Repeated taps within 600 ms are ignored.
  const lastTap = useRef(0);
  useEffect(() => {
    const external = (e: Event): HTMLAnchorElement | null => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.dataset['launch'] === 'off' || a.closest('[data-launch="off"]')) return null;
      if (!/^https?:/i.test(a.href) || a.origin === location.origin) return null;
      return a;
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = external(e);
      if (!a) return;
      e.preventDefault();
      const now = Date.now();
      if (now - lastTap.current < 600) return;
      lastTap.current = now;
      launch({ url: a.href, name: a.getAttribute('aria-label') || a.textContent?.trim().slice(0, 60) || undefined });
    };
    const onContext = (e: MouseEvent) => {
      const a = external(e);
      if (!a || a.dataset['launchMenu'] === 'off') return;
      e.preventDefault();
      launch({ url: a.href, name: a.textContent?.trim().slice(0, 60) || undefined, menu: true });
    };
    document.addEventListener('click', onClick);
    document.addEventListener('contextmenu', onContext);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('contextmenu', onContext);
    };
  }, [launch]);
  const value = useMemo(() => ({ launch, prefs, setPrefs }), [launch, prefs, setPrefs]);

  return (
    <LauncherContext.Provider value={value}>
      {children}
      {request && (
        <Suspense fallback={null}>
          <ServiceLauncher key={request.url + String(request.menu)} {...request} prefs={prefs} onClose={() => setRequest(null)} />
        </Suspense>
      )}
    </LauncherContext.Provider>
  );
};

export const useLauncher = (): LauncherContextType => {
  const ctx = useContext(LauncherContext);
  if (!ctx) throw new Error('useLauncher must be used within LauncherProvider');
  return ctx;
};
