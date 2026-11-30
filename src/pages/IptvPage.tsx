import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLocale } from '../context/LocaleContext';
import { parseM3U, looksLikeM3U, type Channel, type ParsedPlaylist } from '../lib/m3u';
import { StreamPlayer, externalPlayerLinks, clearDead, isDead, type PlayerStatus } from '../lib/streamPlayer';
import {
  fetchPlaylist,
  getFavorites,
  getIptvPrefs,
  iptvOrgUrl,
  IPTV_ORG_COUNTRIES,
  listPlaylists,
  PlaylistFetchError,
  removePlaylist,
  savePlaylist,
  setIptvPrefs,
  toggleFavorite,
  type StoredPlaylist,
} from '../lib/playlistStore';
import { toggleFullscreen, useLongPress, useSwipe, useWakeLock } from '../hooks/useCarInput';
import { SafeDrivingNotice } from '../components/SafeDrivingNotice';

const PAGE = 120;
const FAV_GROUP = '\u2605';

const big =
  'min-h-[56px] rounded-2xl px-5 text-base font-semibold transition active:scale-[0.97] focus-visible:outline focus-visible:outline-4 focus-visible:outline-cyan-400 disabled:opacity-40';

const ChannelRow: React.FC<{
  channel: Channel;
  active: boolean;
  fav: boolean;
  onPlay: () => void;
  onMenu: () => void;
}> = ({ channel, active, fav, onPlay, onMenu }) => {
  const { props, consumeLongPress } = useLongPress(onMenu);
  const dead = channel.sources.every((s) => isDead(s.url));
  return (
    <li>
      <button
        {...props}
        onClick={() => {
          if (consumeLongPress()) return;
          onPlay();
        }}
        className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition focus-visible:outline focus-visible:outline-4 focus-visible:outline-cyan-400 ${
          active ? 'bg-cyan-500 text-white' : 'bg-white/70 hover:bg-white dark:bg-slate-800/70 dark:hover:bg-slate-800'
        } ${dead ? 'opacity-50' : ''}`}
      >
        {channel.logo ? (
          <img src={channel.logo} alt="" loading="lazy" className="h-11 w-11 flex-shrink-0 rounded-lg bg-white object-contain p-0.5" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
        ) : (
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-slate-200 text-lg font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
            {channel.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold">{channel.name}</span>
          <span className="block truncate text-xs opacity-70">
            {channel.group}
            {channel.sources.length > 1 ? ` \u00B7 ${channel.sources.length} sources` : ''}
          </span>
        </span>
        {fav && <span aria-hidden className="text-xl text-amber-400">{'\u2605'}</span>}
      </button>
    </li>
  );
};

export const IptvPage: React.FC = () => {
  const { t, locale } = useLocale();
  const [params, setParams] = useSearchParams();
  const [playlists, setPlaylists] = useState<StoredPlaylist[]>(() => listPlaylists());
  const [active, setActive] = useState<string | undefined>(() => getIptvPrefs().activePlaylist ?? listPlaylists()[0]?.id);
  const [parsed, setParsed] = useState<ParsedPlaylist | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(() => listPlaylists().length === 0);
  const [urlInput, setUrlInput] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [relay, setRelay] = useState(() => getIptvPrefs().relayTemplate);
  const [group, setGroup] = useState<string>('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [favs, setFavs] = useState<Set<string>>(() => getFavorites());
  const [current, setCurrent] = useState<Channel | null>(null);
  const [status, setStatus] = useState<PlayerStatus>({ state: 'idle', sourceIndex: 0, sourceCount: 0 });
  const [menuFor, setMenuFor] = useState<Channel | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<StreamPlayer | null>(null);
  const playerBoxRef = useRef<HTMLDivElement>(null);
  const country = useMemo(() => {
    const map: Record<string, string> = { france: 'fr', belgium: 'be', switzerland: 'ch', germany: 'de', austria: 'de', spain: 'es', italy: 'it', netherlands: 'nl', sweden: 'se', norway: 'no', denmark: 'dk', uk: 'uk', usa: 'us', china: 'cn', uae: 'ae', israel: 'il' };
    return map[locale.region] ?? 'fr';
  }, [locale.region]);
  const [orgCountry, setOrgCountry] = useState(country);

  useWakeLock(status.state === 'playing');

  // player instance
  useEffect(() => {
    if (!videoRef.current) return;
    const p = new StreamPlayer(videoRef.current, { relayTemplate: getIptvPrefs().relayTemplate, onStatus: setStatus });
    playerRef.current = p;
    return () => p.destroy();
  }, []);

  const describeFetchError = useCallback(
    (e: unknown) => {
      if (e instanceof PlaylistFetchError) {
        if (e.kind === 'http') return `${t('iptvErrHttp')} (${e.message})`;
        if (e.kind === 'not-m3u') return t('iptvErrNotM3u');
        if (e.kind === 'mixed-content') return t('iptvErrMixed');
      }
      return t('iptvErrCors');
    },
    [t],
  );

  // load the active playlist
  useEffect(() => {
    const pl = playlists.find((p) => p.id === active);
    if (!pl) {
      setParsed(null);
      return;
    }
    setIptvPrefs({ activePlaylist: pl.id });
    if (pl.text) {
      setParsed(parseM3U(pl.text, pl.url));
      return;
    }
    if (pl.url) {
      setLoading(true);
      setError(null);
      fetchPlaylist(pl.url, getIptvPrefs().relayTemplate)
        .then((r) => setParsed(r.parsed))
        .catch((e) => setError(describeFetchError(e)))
        .finally(() => setLoading(false));
    }
  }, [active, playlists, describeFetchError]);

  const addFromText = useCallback(
    (text: string, name: string, url?: string) => {
      if (!looksLikeM3U(text)) {
        setError(t('iptvErrNotM3u'));
        return;
      }
      const p = parseM3U(text, url);
      const saved = savePlaylist({ name, url, text, count: p.channels.length });
      setPlaylists(listPlaylists());
      setActive(saved.id);
      setParsed(p);
      setShowImport(false);
      setError(null);
    },
    [t],
  );

  const addFromUrl = useCallback(
    async (url: string, name?: string) => {
      const clean = url.trim();
      if (!/^https?:\/\//i.test(clean)) {
        setError(t('iptvErrUrl'));
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const r = await fetchPlaylist(clean, getIptvPrefs().relayTemplate);
        addFromText(r.text, name || new URL(clean).hostname, clean);
      } catch (e) {
        setError(describeFetchError(e));
      } finally {
        setLoading(false);
      }
    },
    [addFromText, describeFetchError, t],
  );

  // #/iptv?src=<url> lets a phone hand a playlist to the car (QR / shared link)
  useEffect(() => {
    const src = params.get('src');
    if (src) {
      params.delete('src');
      setParams(params, { replace: true });
      void addFromUrl(src);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const channels = useMemo(() => parsed?.channels ?? [], [parsed]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels.filter(
      (c) =>
        (!group || (group === FAV_GROUP ? favs.has(c.key) : c.group === group)) &&
        (!q || c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)),
    );
  }, [channels, group, query, favs]);

  const play = useCallback(
    (c: Channel) => {
      setCurrent(c);
      setIptvPrefs({ lastChannel: c.key });
      void playerRef.current?.play(c);
    },
    [],
  );

  const step = useCallback(
    (delta: number) => {
      const list = filtered.length ? filtered : channels;
      if (!list.length) return;
      const idx = current ? list.findIndex((c) => c.key === current.key) : -1;
      const next = list[(idx + delta + list.length) % list.length];
      if (next) play(next);
    },
    [filtered, channels, current, play],
  );

  // Media Session: steering-wheel / car media buttons, when the browser forwards them
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (current) {
      try {
        ms.metadata = new MediaMetadata({
          title: current.name,
          artist: current.group,
          album: 'XPENG Media Hub',
          artwork: current.logo ? [{ src: current.logo, sizes: '512x512' }] : [],
        });
      } catch {
        /* ignore */
      }
    }
    const v = videoRef.current;
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(a, h);
      } catch {
        /* unsupported action */
      }
    };
    set('play', () => void v?.play());
    set('pause', () => v?.pause());
    set('nexttrack', () => step(1));
    set('previoustrack', () => step(-1));
    set('stop', () => playerRef.current?.stop());
    return () => {
      (['play', 'pause', 'nexttrack', 'previoustrack', 'stop'] as MediaSessionAction[]).forEach((a) => set(a, null));
    };
  }, [current, step]);

  // hardware keys: channel up/down, media next/previous
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ChannelUp', 'MediaTrackNext', 'PageDown'].includes(e.key)) {
        e.preventDefault();
        step(1);
      } else if (['ChannelDown', 'MediaTrackPrevious', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        step(-1);
      } else if (e.key === 'MediaPlayPause') {
        const v = videoRef.current;
        if (v) void (v.paused ? v.play() : v.pause());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  const swipeRef = useSwipe<HTMLDivElement>({ onLeft: () => step(1), onRight: () => step(-1) });

  const castVideo = async () => {
    const v = videoRef.current as (HTMLVideoElement & { remote?: { prompt: () => Promise<void> } }) | null;
    try {
      await v?.remote?.prompt();
    } catch {
      setError(t('iptvCastUnavailable'));
    }
  };
  const pip = async () => {
    const v = videoRef.current;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v?.requestPictureInPicture();
    } catch {
      /* unsupported */
    }
  };

  const statusText = (() => {
    const n = `${status.sourceIndex + 1}/${status.sourceCount}`;
    switch (status.state) {
      case 'loading':
        return `${t('iptvLoading')} \u00B7 ${t('iptvSource')} ${n} \u00B7 ${status.method}`;
      case 'retrying':
        return `${t('iptvRetrying')} \u00B7 ${t('iptvSource')} ${n}`;
      case 'failover':
        return `${t('iptvFailover')} (${t(`iptvReason_${status.reason ?? 'media'}`)})`;
      case 'failed':
        return t('iptvAllFailed');
      default:
        return '';
    }
  })();

  const hasRemote = typeof document !== 'undefined' && 'remote' in document.createElement('video');
  const hasPip = typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{t('iptvTitle')}</h1>
          <p className="text-base text-slate-600 dark:text-slate-300">{t('iptvSubtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {playlists.length > 0 && (
            <select
              value={active}
              onChange={(e) => setActive(e.target.value)}
              className="min-h-[56px] rounded-2xl border-0 bg-white px-4 text-base font-semibold dark:bg-slate-800"
              aria-label={t('iptvPlaylists')}
            >
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.count})
                </option>
              ))}
            </select>
          )}
          <button className={`${big} bg-cyan-500 text-white`} onClick={() => setShowImport((v) => !v)}>
            {showImport ? t('close') : t('iptvAddPlaylist')}
          </button>
          {active && (
            <button
              className={`${big} bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-100`}
              onClick={() => {
                if (!window.confirm(t('iptvDeleteConfirm'))) return;
                removePlaylist(active);
                const rest = listPlaylists();
                setPlaylists(rest);
                setActive(rest[0]?.id);
              }}
            >
              {t('delete')}
            </button>
          )}
        </div>
      </header>

      <SafeDrivingNotice />

      {error && (
        <p role="alert" className="rounded-2xl bg-rose-100 p-4 text-base text-rose-900 dark:bg-rose-500/20 dark:text-rose-100">
          {error}
        </p>
      )}

      {showImport && (
        <section className="grid gap-4 rounded-3xl bg-white/80 p-5 dark:bg-slate-900/80 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">{t('iptvFromUrl')}</h2>
            <input
              type="url"
              inputMode="url"
              autoComplete="off"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/playlist.m3u8"
              className="min-h-[56px] w-full rounded-2xl border-slate-300 px-4 text-base dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex flex-wrap gap-2">
              {navigator.clipboard?.readText && (
                <button
                  className={`${big} bg-slate-100 dark:bg-slate-800`}
                  onClick={async () => {
                    try {
                      const txt = (await navigator.clipboard.readText()).trim();
                      if (looksLikeM3U(txt)) addFromText(txt, t('iptvPasted'));
                      else setUrlInput(txt);
                    } catch {
                      setError(t('iptvClipboardDenied'));
                    }
                  }}
                >
                  {t('paste')}
                </button>
              )}
              <button className={`${big} bg-cyan-500 text-white`} disabled={loading || !urlInput} onClick={() => void addFromUrl(urlInput)}>
                {loading ? t('iptvLoading') : t('iptvLoad')}
              </button>
            </div>
            <h2 className="pt-2 text-xl font-semibold">{t('iptvFromFile')}</h2>
            <label className={`${big} inline-flex cursor-pointer items-center bg-slate-100 dark:bg-slate-800`}>
              {t('iptvChooseFile')}
              <input
                type="file"
                accept=".m3u,.m3u8,.txt,audio/x-mpegurl,application/vnd.apple.mpegurl"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) addFromText(await f.text(), f.name.replace(/\.(m3u8?|txt)$/i, ''));
                  e.target.value = '';
                }}
              />
            </label>
            <h2 className="pt-2 text-xl font-semibold">{t('iptvPublicLists')}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('iptvPublicListsInfo')}</p>
            <div className="flex flex-wrap gap-2">
              <select value={orgCountry} onChange={(e) => setOrgCountry(e.target.value)} className="min-h-[56px] rounded-2xl border-0 bg-slate-100 px-4 text-base dark:bg-slate-800" aria-label={t('iptvCountry')}>
                {IPTV_ORG_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c.toUpperCase()}
                  </option>
                ))}
              </select>
              <button className={`${big} bg-slate-100 dark:bg-slate-800`} disabled={loading} onClick={() => void addFromUrl(iptvOrgUrl(orgCountry), `iptv-org ${orgCountry.toUpperCase()}`)}>
                {t('iptvAddPublic')}
              </button>
            </div>
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">{t('iptvFromText')}</h2>
            <textarea
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              rows={7}
              placeholder={'#EXTM3U\n#EXTINF:-1 tvg-logo="..." group-title="News",Channel\nhttps://example.com/live.m3u8'}
              className="w-full rounded-2xl border-slate-300 p-4 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <button className={`${big} bg-cyan-500 text-white`} disabled={!pasteInput.trim()} onClick={() => addFromText(pasteInput, t('iptvPasted'))}>
              {t('iptvImport')}
            </button>
            <details className="rounded-2xl bg-slate-100 p-4 dark:bg-slate-800">
              <summary className="min-h-[44px] cursor-pointer text-base font-semibold">{t('iptvAdvanced')}</summary>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('iptvRelayInfo')}</p>
              <input
                value={relay}
                onChange={(e) => setRelay(e.target.value)}
                onBlur={() => {
                  setIptvPrefs({ relayTemplate: relay.trim() });
                  playerRef.current?.setRelay(relay.trim());
                }}
                placeholder="https://my-relay.example/?url={url}"
                className="mt-2 min-h-[56px] w-full rounded-2xl border-slate-300 px-4 text-base dark:border-slate-700 dark:bg-slate-900"
              />
              <button className={`${big} mt-3 bg-white dark:bg-slate-900`} onClick={() => clearDead()}>
                {t('iptvResetDead')}
              </button>
            </details>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('iptvLegal')}</p>
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(320px,2fr)_3fr]">
        <section className="order-2 flex min-h-0 flex-col gap-3 lg:order-1">
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            placeholder={t('iptvSearch')}
            className="min-h-[56px] w-full rounded-2xl border-slate-300 px-4 text-base dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist">
            {['', FAV_GROUP, ...(parsed?.groups ?? [])].map((g) => (
              <button
                key={g || 'all'}
                role="tab"
                aria-selected={group === g}
                onClick={() => {
                  setGroup(g);
                  setLimit(PAGE);
                }}
                className={`min-h-[48px] flex-shrink-0 rounded-full px-5 text-sm font-semibold ${group === g ? 'bg-slate-900 text-white dark:bg-cyan-500' : 'bg-white/70 dark:bg-slate-800'}`}
              >
                {g === '' ? t('iptvAll') : g === FAV_GROUP ? `${FAV_GROUP} ${t('favorites')}` : g}
              </button>
            ))}
          </div>
          {loading && <p className="text-base">{t('iptvLoading')}</p>}
          {!loading && parsed && filtered.length === 0 && <p className="text-base text-slate-500">{t('iptvNoChannels')}</p>}
          {!parsed && !loading && !showImport && <p className="text-base text-slate-500">{t('iptvEmpty')}</p>}
          <ul className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
            {filtered.slice(0, limit).map((c) => (
              <ChannelRow key={c.key} channel={c} active={current?.key === c.key} fav={favs.has(c.key)} onPlay={() => play(c)} onMenu={() => setMenuFor(c)} />
            ))}
          </ul>
          {filtered.length > limit && (
            <button className={`${big} bg-slate-100 dark:bg-slate-800`} onClick={() => setLimit((l) => l + PAGE)}>
              {t('iptvShowMore')} ({filtered.length - limit})
            </button>
          )}
        </section>

        <section className="order-1 space-y-3 lg:order-2">
          <div ref={(el) => { swipeRef.current = el; playerBoxRef.current = el; }} className="relative overflow-hidden rounded-3xl bg-black" style={{ touchAction: 'pan-y' }}>
            <video ref={videoRef} controls playsInline className="aspect-video w-full bg-black" />
            {statusText && <div className="pointer-events-none absolute inset-x-0 top-0 bg-black/60 px-4 py-2 text-sm text-white">{statusText}</div>}
          </div>
          {current && <p className="truncate text-xl font-semibold">{current.name}</p>}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            <button className={`${big} bg-white dark:bg-slate-800`} onClick={() => step(-1)} aria-label={t('iptvPrev')}>
              {'\u23EE'} <span className="hidden xl:inline">{t('iptvPrev')}</span>
            </button>
            <button className={`${big} bg-white dark:bg-slate-800`} onClick={() => step(1)} aria-label={t('iptvNext')}>
              {'\u23ED'} <span className="hidden xl:inline">{t('iptvNext')}</span>
            </button>
            <button className={`${big} bg-white dark:bg-slate-800`} disabled={!current || current.sources.length < 2} onClick={() => void playerRef.current?.next()}>
              {t('iptvNextSource')}
            </button>
            <button className={`${big} bg-white dark:bg-slate-800`} onClick={() => void toggleFullscreen(playerBoxRef.current)}>
              {t('fullscreen')}
            </button>
            {hasPip && (
              <button className={`${big} bg-white dark:bg-slate-800`} onClick={() => void pip()}>
                PiP
              </button>
            )}
            {hasRemote && (
              <button className={`${big} bg-white dark:bg-slate-800`} onClick={() => void castVideo()}>
                {t('iptvCast')}
              </button>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('iptvSwipeHint')}</p>
          {status.state === 'failed' && current && (
            <div className="space-y-2 rounded-2xl bg-amber-100 p-4 text-amber-950 dark:bg-amber-500/20 dark:text-amber-50">
              <p className="font-semibold">{t('iptvExternalTitle')}</p>
              <div className="flex flex-wrap gap-2">
                {externalPlayerLinks(current.sources[0]?.url ?? '').map((l) => (
                  <a key={l.id} href={l.href} className={`${big} inline-flex items-center bg-white/80 dark:bg-slate-900/60`} rel="noreferrer noopener">
                    {l.label}
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {menuFor && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={() => setMenuFor(null)}>
          <div data-focus-trap="true" role="menu" className="w-full max-w-md space-y-2 rounded-3xl bg-white p-5 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <p className="truncate pb-2 text-xl font-semibold">{menuFor.name}</p>
            <button role="menuitem" className={`${big} w-full bg-slate-100 dark:bg-slate-800`} onClick={() => { play(menuFor); setMenuFor(null); }}>
              {t('iptvPlay')}
            </button>
            <button role="menuitem" className={`${big} w-full bg-slate-100 dark:bg-slate-800`} onClick={() => { setFavs(new Set(toggleFavorite(menuFor.key))); setMenuFor(null); }}>
              {favs.has(menuFor.key) ? t('iptvUnfavorite') : t('iptvFavorite')}
            </button>
            {navigator.clipboard && (
              <button role="menuitem" className={`${big} w-full bg-slate-100 dark:bg-slate-800`} onClick={() => { void navigator.clipboard.writeText(menuFor.sources[0]?.url ?? ''); setMenuFor(null); }}>
                {t('iptvCopyUrl')}
              </button>
            )}
            <button role="menuitem" className={`${big} w-full bg-slate-100 dark:bg-slate-800`} onClick={() => { menuFor.sources.forEach((s) => clearDead(s.url)); setMenuFor(null); }}>
              {t('iptvRetryDead')}
            </button>
            <button role="menuitem" className={`${big} w-full`} onClick={() => setMenuFor(null)}>
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default IptvPage;
