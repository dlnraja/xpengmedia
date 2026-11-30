import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { buildLaunchPlan, type LaunchMethod, type LaunchStep } from '../../lib/services';
import { hasWidevine } from '../../lib/capabilities';
import { useLocale } from '../../context/LocaleContext';
import type { LaunchPrefs } from '../../context/LauncherContext';
import { QrCode } from '../QrCode';
import { toggleFullscreen } from '../../hooks/useCarInput';
import { SafeDrivingNotice } from '../SafeDrivingNotice';

interface Props {
  url: string;
  name?: string;
  menu?: boolean;
  prefs: LaunchPrefs;
  onClose: () => void;
}

const EMBED_TIMEOUT_MS = 10000;
const LEAVE_TIMEOUT_MS = 3000;

const METHOD_KEY: Record<LaunchMethod, string> = {
  embed: 'launchEmbed',
  top: 'launchTop',
  tab: 'launchTab',
  mobile: 'launchMobile',
  app: 'launchApp',
  qr: 'launchQr',
};

const METHOD_ICON: Record<LaunchMethod, string> = {
  embed: '\u25B6',
  top: '\u2197',
  tab: '\u29C9',
  mobile: '\u260E',
  app: '\u25A3',
  qr: '\u25A6',
};

type View = { kind: 'checking' } | { kind: 'menu' } | { kind: 'embed'; url: string } | { kind: 'qr'; url: string } | { kind: 'leaving' };

export const ServiceLauncher: React.FC<Props> = ({ url, name, menu, prefs, onClose }) => {
  const { t } = useLocale();
  const plan = useMemo(
    () => buildLaunchPlan(url, { parentHost: location.hostname || 'localhost', preferNewTab: prefs.preferNewTab, allowAppLinks: true }),
    [url, prefs.preferNewTab],
  );
  // app links and QR are offered in the menu, never run automatically
  const autoSteps = useMemo(() => plan.steps.filter((s) => s.method !== 'app' && s.method !== 'qr' && s.method !== 'mobile'), [plan]);
  const [view, setView] = useState<View>({ kind: 'checking' });
  const [notice, setNotice] = useState<string | null>(null);
  const [drmMissing, setDrmMissing] = useState(false);
  const [embedLoaded, setEmbedLoaded] = useState(false);
  const stepRef = useRef(0);
  const overlayRef = useRef<HTMLDivElement>(null);
  const label = name || plan.service?.name || new URL(url).hostname;

  const runStep = useCallback(
    (step: LaunchStep | undefined, fromAuto: boolean) => {
      if (!step) {
        setView({ kind: 'menu' });
        return;
      }
      switch (step.method) {
        case 'embed':
          setEmbedLoaded(false);
          setView({ kind: 'embed', url: step.url });
          return;
        case 'tab': {
          const w = window.open(step.url, '_blank');
          if (!w) {
            setNotice(t('launchPopupBlocked'));
            if (fromAuto) {
              stepRef.current += 1;
              runStep(autoSteps[stepRef.current], true);
            } else setView({ kind: 'menu' });
            return;
          }
          try {
            w.opener = null;
          } catch {
            /* cross-origin */
          }
          onClose();
          return;
        }
        case 'qr':
          setView({ kind: 'qr', url: step.url });
          return;
        default:
          setView({ kind: 'leaving' });
          window.location.assign(step.url);
          // still here after a while: the navigation was refused (unknown scheme, blocked...)
          window.setTimeout(() => {
            if (document.visibilityState === 'visible') {
              setNotice(t('launchStillHere'));
              setView({ kind: 'menu' });
            }
          }, LEAVE_TIMEOUT_MS);
      }
    },
    [autoSteps, onClose, t],
  );

  // decide: menu, DRM warning, or run the chain
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (plan.service?.drm === 'widevine') {
        const ok = await hasWidevine().catch(() => false);
        if (cancelled) return;
        setDrmMissing(!ok);
        if (!ok && !prefs.skipDrmWarning) {
          setView({ kind: 'menu' });
          return;
        }
      }
      if (menu) {
        setView({ kind: 'menu' });
        return;
      }
      stepRef.current = 0;
      runStep(autoSteps[0], true);
    })();
    return () => {
      cancelled = true;
    };
    // run once per request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // embed watchdog: no load event in time -> next step
  useEffect(() => {
    if (view.kind !== 'embed' || embedLoaded) return;
    const timer = window.setTimeout(() => {
      setNotice(t('launchEmbedTimeout'));
      stepRef.current += 1;
      runStep(autoSteps[stepRef.current], true);
    }, EMBED_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [view, embedLoaded, autoSteps, runStep, t]);

  // Escape / Back closes; focus the first control
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'GoBack') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  useEffect(() => {
    overlayRef.current?.querySelector<HTMLElement>('button, a[href], iframe')?.focus();
  }, [view.kind]);

  const btn =
    'flex min-h-[64px] w-full items-center gap-4 rounded-2xl px-5 py-3 text-left text-lg font-semibold transition active:scale-[0.98] focus-visible:outline focus-visible:outline-4 focus-visible:outline-cyan-400';

  if (view.kind === 'embed') {
    return (
      <div ref={overlayRef} data-focus-trap="true" role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[100] flex flex-col bg-black">
        <div className="flex items-center gap-2 bg-slate-900 p-2 text-white">
          <button className="min-h-[56px] min-w-[56px] rounded-xl bg-white/10 px-4 text-lg font-semibold" onClick={onClose} aria-label={t('close')}>
            {'\u2715'}
          </button>
          <span className="flex-1 truncate px-2 text-lg font-semibold">{label}</span>
          <button className="min-h-[56px] rounded-xl bg-white/10 px-4" onClick={() => void toggleFullscreen(overlayRef.current)}>
            {t('fullscreen')}
          </button>
          <button className="min-h-[56px] rounded-xl bg-white/10 px-4" onClick={() => runStep({ method: 'top', url }, false)}>
            {t('launchTop')}
          </button>
          <button className="min-h-[56px] rounded-xl bg-white/10 px-4" onClick={() => setView({ kind: 'menu' })}>
            {t('launchMoreOptions')}
          </button>
        </div>
        <SafeDrivingNotice compact />
        <iframe
          title={label}
          src={view.url}
          className="w-full flex-1 border-0"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setEmbedLoaded(true)}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        ref={overlayRef}
        data-focus-trap="true"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-2xl font-bold">{t('launchTitle').replace('{name}', label)}</h2>
          <button className="min-h-[56px] min-w-[56px] rounded-xl bg-slate-100 text-xl dark:bg-slate-800" onClick={onClose} aria-label={t('close')}>
            {'\u2715'}
          </button>
        </div>

        {view.kind === 'checking' && <p className="text-lg">{t('launchChecking')}</p>}
        {view.kind === 'leaving' && <p className="text-lg">{t('launchOpening').replace('{name}', label)}</p>}

        {notice && <p className="mb-4 rounded-2xl bg-amber-100 p-4 text-base text-amber-900 dark:bg-amber-500/20 dark:text-amber-100">{notice}</p>}

        {drmMissing && (
          <div className="mb-4 rounded-2xl bg-rose-100 p-4 text-base text-rose-900 dark:bg-rose-500/20 dark:text-rose-100">
            <p className="font-semibold">{t('launchDrmMissingTitle')}</p>
            <p className="mt-1">{t('launchDrmMissing')}</p>
            <Link to="/compat" onClick={onClose} className="mt-2 inline-block font-semibold underline">
              {t('launchCheckBrowser')}
            </Link>
          </div>
        )}

        {view.kind === 'menu' && (
          <>
            {plan.service?.frameBlocked && !plan.steps.some((s) => s.method === 'embed') && (
              <p className="mb-4 text-base text-slate-600 dark:text-slate-300">{t('launchFrameBlocked')}</p>
            )}
            <div className="grid gap-3">
              {plan.steps.map((step) => (
                <button
                  key={step.method}
                  className={`${btn} ${step.method === plan.steps[0]?.method ? 'bg-cyan-500 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
                  onClick={() => runStep(step, false)}
                >
                  <span aria-hidden className="text-2xl">
                    {METHOD_ICON[step.method]}
                  </span>
                  <span>{t(METHOD_KEY[step.method])}</span>
                </button>
              ))}
            </div>
            {plan.service?.notes && <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{plan.service.notes}</p>}
          </>
        )}

        {view.kind === 'qr' && (
          <div className="flex flex-col items-center gap-4 text-center">
            <QrCode value={view.url} label={label} />
            <p className="text-lg">{t('launchQrHint')}</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('launchCastHint')}</p>
            <button className={`${btn} justify-center bg-slate-100 dark:bg-slate-800`} onClick={() => setView({ kind: 'menu' })}>
              {t('back')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
