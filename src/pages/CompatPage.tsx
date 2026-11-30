import React, { useEffect, useMemo, useState } from 'react';
import { useLocale } from '../context/LocaleContext';
import { detectCapabilities, getDrmSupport, resetDrmCache, widevineLevel, type DrmResult } from '../lib/capabilities';
import { SERVICES } from '../lib/services';
import { DEVICE_PROFILES, cssSize } from '../lib/deviceProfiles';
import { useLauncher } from '../context/LauncherContext';

const Row: React.FC<{ label: string; ok: boolean | null; value?: string }> = ({ label, ok, value }) => (
  <li className="flex min-h-[48px] items-center justify-between gap-3 border-b border-slate-200/60 py-2 last:border-0 dark:border-slate-700/60">
    <span className="text-base">{label}</span>
    <span className={`text-base font-semibold ${ok === null ? 'text-slate-500' : ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
      {value ?? (ok === null ? '\u2026' : ok ? '\u2714' : '\u2716')}
    </span>
  </li>
);

const card = 'rounded-3xl bg-white/80 p-5 dark:bg-slate-900/80';

export const CompatPage: React.FC = () => {
  const { t } = useLocale();
  const { prefs, setPrefs } = useLauncher();
  const caps = useMemo(() => detectCapabilities(), []);
  const [drm, setDrm] = useState<DrmResult[] | null>(null);
  const [sim, setSim] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    getDrmSupport().then((r) => alive && setDrm(r));
    return () => {
      alive = false;
    };
  }, []);

  const wv = drm ? widevineLevel(drm) : null;
  const profile = DEVICE_PROFILES.find((p) => p.id === sim);
  const report = JSON.stringify({ caps, drm }, null, 2);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold">{t('compatTitle')}</h1>
        <p className="text-base text-slate-600 dark:text-slate-300">{t('compatSubtitle')}</p>
      </header>

      <section className={`${card} ${wv === 'none' ? 'ring-4 ring-rose-400' : wv ? 'ring-4 ring-emerald-400' : ''}`}>
        <h2 className="text-xl font-semibold">{t('compatDrmTitle')}</h2>
        <p className="mt-2 text-lg">
          {wv === null ? t('launchChecking') : wv === 'L1' ? t('compatWidevineL1') : wv === 'L3' ? t('compatWidevineL3') : t('compatWidevineNone')}
        </p>
        <ul className="mt-3">
          {(drm ?? []).map((d) => (
            <Row key={d.system} label={`${d.system} (${d.keySystem})`} ok={d.supported} value={d.supported ? `\u2714 ${d.robustness ?? ''}` : undefined} />
          ))}
        </ul>
        <button
          className="mt-3 min-h-[56px] rounded-2xl bg-slate-100 px-5 font-semibold dark:bg-slate-800"
          onClick={() => {
            resetDrmCache();
            setDrm(null);
            void getDrmSupport().then(setDrm);
          }}
        >
          {t('compatRecheck')}
        </button>
      </section>

      <section className={card}>
        <h2 className="text-xl font-semibold">{t('compatServicesTitle')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('compatServicesInfo')}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-base">
            <thead>
              <tr className="text-sm uppercase text-slate-500">
                <th className="py-2">{t('compatService')}</th>
                <th>{t('compatEmbed')}</th>
                <th>DRM</th>
                <th>{t('compatHere')}</th>
                <th>{t('compatNotes')}</th>
              </tr>
            </thead>
            <tbody>
              {SERVICES.map((s) => {
                const ready = s.drm === 'none' ? true : wv === null ? null : wv !== 'none';
                return (
                  <tr key={s.id} className="border-t border-slate-200/60 align-top dark:border-slate-700/60">
                    <td className="py-2 font-semibold">{s.name}</td>
                    <td>{s.embed ? t('compatEmbedContent') : t('compatTopLevel')}</td>
                    <td>{s.drm === 'widevine' ? 'Widevine' : '\u2014'}</td>
                    <td className={ready === null ? '' : ready ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                      {ready === null ? '\u2026' : ready ? '\u2714' : '\u2716'}
                    </td>
                    <td className="py-2 text-sm text-slate-600 dark:text-slate-300">{s.notes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="text-xl font-semibold">{t('compatMediaTitle')}</h2>
          <ul className="mt-2">
            <Row label="Media Source Extensions" ok={caps.mse || caps.managedMse} />
            <Row label="EME" ok={caps.eme} />
            <Row label={t('compatNativeHls')} ok={caps.hlsNative} />
            {Object.entries(caps.codecs).map(([k, v]) => (
              <Row key={k} label={k} ok={v} />
            ))}
          </ul>
        </section>
        <section className={card}>
          <h2 className="text-xl font-semibold">{t('compatBrowserTitle')}</h2>
          <ul className="mt-2">
            <Row label={t('fullscreen')} ok={caps.fullscreen} />
            <Row label="Picture-in-Picture" ok={caps.pictureInPicture} />
            <Row label="Screen Wake Lock" ok={caps.wakeLock} />
            <Row label="Media Session" ok={caps.mediaSession} />
            <Row label="Remote Playback (Cast)" ok={caps.remotePlayback} />
            <Row label="Presentation API" ok={caps.presentation} />
            <Row label="Web Share" ok={caps.share} />
            <Row label="Service Worker (PWA)" ok={caps.serviceWorker} />
            <Row label={t('compatInstalled')} ok={caps.standalone} />
            <Row label="localStorage" ok={caps.storage} />
            <Row label={t('compatTouch')} ok={caps.touch} value={caps.touch ? `\u2714 ${caps.maxTouchPoints}` : undefined} />
            <Row label={t('compatScreen')} ok={null} value={`${caps.screen.width}\u00D7${caps.screen.height} @${caps.screen.dpr}x`} />
            <Row label={t('compatViewport')} ok={null} value={`${caps.viewport.width}\u00D7${caps.viewport.height}`} />
          </ul>
          <p className="mt-3 break-all text-xs text-slate-500">{caps.userAgent}</p>
        </section>
      </div>

      <section className={card}>
        <h2 className="text-xl font-semibold">{t('compatLaunchPrefs')}</h2>
        <label className="mt-3 flex min-h-[56px] items-center gap-4 text-base">
          <input type="checkbox" className="h-7 w-7" checked={prefs.preferNewTab} onChange={(e) => setPrefs({ preferNewTab: e.target.checked })} />
          {t('compatPreferNewTab')}
        </label>
        <label className="flex min-h-[56px] items-center gap-4 text-base">
          <input type="checkbox" className="h-7 w-7" checked={prefs.skipDrmWarning} onChange={(e) => setPrefs({ skipDrmWarning: e.target.checked })} />
          {t('compatSkipDrm')}
        </label>
        <button
          className="mt-2 min-h-[56px] rounded-2xl bg-slate-100 px-5 font-semibold dark:bg-slate-800"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(report);
              setCopied(true);
            } catch {
              /* ignore */
            }
          }}
        >
          {copied ? '\u2714' : t('compatCopyReport')}
        </button>
      </section>

      <section className={card}>
        <h2 className="text-xl font-semibold">{t('compatSimTitle')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('compatSimInfo')}</p>
        <select value={sim} onChange={(e) => setSim(e.target.value)} className="mt-3 min-h-[56px] w-full max-w-md rounded-2xl border-0 bg-slate-100 px-4 text-base dark:bg-slate-800">
          <option value="">{'\u2014'}</option>
          {DEVICE_PROFILES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} ({p.width}{'\u00D7'}{p.height} @{p.dpr}x)
            </option>
          ))}
        </select>
        {profile && <SimFrame {...cssSize(profile)} />}
      </section>
    </div>
  );
};

/** Our own site in a scaled same-origin frame at a given CSS size (layout testing only). */
const SimFrame: React.FC<{ width: number; height: number }> = ({ width, height }) => {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    if (!box) return;
    const update = () => setScale(Math.min(1, box.clientWidth / width));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(box);
    return () => ro.disconnect();
  }, [box, width]);
  const src = `${import.meta.env.BASE_URL}#/`;
  return (
    <div ref={setBox} className="mt-4 w-full overflow-hidden rounded-2xl border border-slate-300 dark:border-slate-700" style={{ height: height * scale }}>
      <iframe title="simulator" src={src} style={{ width, height, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0 }} />
    </div>
  );
};

export default CompatPage;
