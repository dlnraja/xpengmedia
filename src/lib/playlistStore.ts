// Playlists, favourites and preferences for the IPTV player, kept in
// localStorage. Large playlists are stored by URL only and fetched again.
import { looksLikeM3U, parseM3U, type ParsedPlaylist } from './m3u';
import { applyRelay } from './streamPlayer';

export interface StoredPlaylist {
  id: string;
  name: string;
  url?: string;
  text?: string;
  addedAt: number;
  count: number;
}

const LISTS = 'xm_playlists_v1';
const FAVS = 'xm_iptv_favs_v1';
const PREFS = 'xm_iptv_prefs_v1';
const MAX_TEXT = 1_500_000;

export interface IptvPrefs {
  relayTemplate: string;
  activePlaylist?: string;
  lastChannel?: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const listPlaylists = () => read<StoredPlaylist[]>(LISTS, []);

export function savePlaylist(p: Omit<StoredPlaylist, 'id' | 'addedAt'> & { id?: string }): StoredPlaylist {
  const lists = listPlaylists();
  const entry: StoredPlaylist = {
    ...p,
    id: p.id ?? `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    addedAt: Date.now(),
    text: p.text && p.text.length <= MAX_TEXT ? p.text : undefined,
  };
  const next = [entry, ...lists.filter((l) => l.id !== entry.id && (!entry.url || l.url !== entry.url))];
  if (!write(LISTS, next)) {
    // quota exceeded: keep only the URL
    entry.text = undefined;
    write(LISTS, [entry, ...lists.filter((l) => l.id !== entry.id)]);
  }
  return entry;
}

export function removePlaylist(id: string) {
  write(LISTS, listPlaylists().filter((l) => l.id !== id));
}

export const getFavorites = () => new Set(read<string[]>(FAVS, []));
export function toggleFavorite(key: string): Set<string> {
  const favs = getFavorites();
  if (favs.has(key)) favs.delete(key);
  else favs.add(key);
  write(FAVS, Array.from(favs));
  return favs;
}

export const getIptvPrefs = () => read<IptvPrefs>(PREFS, { relayTemplate: '' });
export const setIptvPrefs = (p: Partial<IptvPrefs>) => write(PREFS, { ...getIptvPrefs(), ...p });

export type FetchError = 'cors-or-network' | 'http' | 'not-m3u' | 'mixed-content';

export class PlaylistFetchError extends Error {
  constructor(public kind: FetchError, detail?: string) {
    super(detail || kind);
  }
}

/** Fetch a playlist directly, then through the user's own relay if one is set. */
export async function fetchPlaylist(url: string, relayTemplate?: string): Promise<{ text: string; parsed: ParsedPlaylist }> {
  const attempts = [url];
  if (relayTemplate?.includes('{url}')) attempts.push(applyRelay(url, relayTemplate));
  let lastError: PlaylistFetchError = new PlaylistFetchError('cors-or-network');
  for (const target of attempts) {
    if (location.protocol === 'https:' && target.startsWith('http://')) {
      lastError = new PlaylistFetchError('mixed-content');
      continue;
    }
    try {
      const res = await fetch(target, { credentials: 'omit', cache: 'no-store' });
      if (!res.ok) {
        lastError = new PlaylistFetchError('http', String(res.status));
        continue;
      }
      const text = await res.text();
      if (!looksLikeM3U(text)) {
        lastError = new PlaylistFetchError('not-m3u');
        continue;
      }
      return { text, parsed: parseM3U(text, url) };
    } catch (e) {
      lastError = new PlaylistFetchError('cors-or-network', (e as Error).message);
    }
  }
  throw lastError;
}

/** Public lists from iptv-org (Unlicense; links to publicly available streams). Imported only on request. */
export const IPTV_ORG_COUNTRIES = ['fr', 'be', 'ch', 'de', 'es', 'it', 'nl', 'se', 'no', 'dk', 'uk', 'us', 'cn', 'ae', 'il'] as const;
export const iptvOrgUrl = (country: string) => `https://iptv-org.github.io/iptv/countries/${country}.m3u`;
