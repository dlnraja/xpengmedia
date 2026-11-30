// Knowledge about streaming services and how each one can be opened legally
// from a web page: official embed players, top-level navigation, new tab,
// mobile site, Android app links (intent://) and QR hand-off to a phone.
//
// Nothing here bypasses DRM or a site's framing policy. Services that refuse
// to be framed (X-Frame-Options / CSP frame-ancestors) are opened top-level.

export type LaunchMethod = 'embed' | 'top' | 'tab' | 'mobile' | 'app' | 'qr';

export interface ServiceInfo {
  id: string;
  name: string;
  hosts: string[];
  /** DRM the service needs for its main catalogue. */
  drm: 'widevine' | 'none';
  /** The service home page refuses to be shown in an iframe. */
  frameBlocked: boolean;
  /** Turns a content URL into an official embed URL, or null if not embeddable. */
  embed?: (url: URL, parentHost: string) => string | null;
  mobileUrl?: string;
  /** Android package, used for intent:// links when the browser supports them. */
  androidPackage?: string;
  /** Short English notes shown in the compatibility table. */
  notes?: string;
}

function youtubeId(u: URL): string | null {
  if (u.hostname.endsWith('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
  if (u.pathname === '/watch') return u.searchParams.get('v');
  const m = u.pathname.match(/^\/(embed|shorts|live)\/([\w-]{6,})/);
  return m?.[2] ?? null;
}

export const SERVICES: ServiceInfo[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    hosts: ['youtube.com', 'youtu.be', 'm.youtube.com', 'youtube-nocookie.com'],
    drm: 'none',
    frameBlocked: true,
    embed: (u) => {
      const id = youtubeId(u);
      if (id) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0`;
      const list = u.searchParams.get('list');
      return list ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}` : null;
    },
    mobileUrl: 'https://m.youtube.com',
    androidPackage: 'com.google.android.youtube',
    notes: 'Videos and playlists use the official embed player. The home page cannot be framed. Paid movies need Widevine.',
  },
  {
    id: 'twitch',
    name: 'Twitch',
    hosts: ['twitch.tv', 'm.twitch.tv'],
    drm: 'none',
    frameBlocked: true,
    embed: (u, parent) => {
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts[0] === 'videos' && parts[1]) return `https://player.twitch.tv/?video=${encodeURIComponent(parts[1])}&parent=${parent}`;
      if (parts.length === 1 && parts[0] && !['directory', 'p', 'search', 'settings'].includes(parts[0]))
        return `https://player.twitch.tv/?channel=${encodeURIComponent(parts[0])}&parent=${parent}`;
      return null;
    },
    mobileUrl: 'https://m.twitch.tv',
    androidPackage: 'tv.twitch.android.app',
    notes: 'Channels and VODs use the official player (parent domain required).',
  },
  {
    id: 'dailymotion',
    name: 'Dailymotion',
    hosts: ['dailymotion.com', 'dai.ly'],
    drm: 'none',
    frameBlocked: true,
    embed: (u) => {
      const m = u.pathname.match(/\/video\/([a-z0-9]+)/i) || (u.hostname === 'dai.ly' ? u.pathname.match(/\/([a-z0-9]+)/i) : null);
      return m?.[1] ? `https://www.dailymotion.com/embed/video/${m[1]}?autoplay=1` : null;
    },
    androidPackage: 'com.dailymotion.dailymotion',
    notes: 'Videos use the official embed player.',
  },
  {
    id: 'vimeo',
    name: 'Vimeo',
    hosts: ['vimeo.com'],
    drm: 'none',
    frameBlocked: true,
    embed: (u) => {
      const m = u.pathname.match(/^\/(\d+)/);
      return m?.[1] ? `https://player.vimeo.com/video/${m[1]}?autoplay=1` : null;
    },
    notes: 'Videos use the official embed player.',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    hosts: ['open.spotify.com', 'spotify.com'],
    drm: 'widevine',
    frameBlocked: true,
    embed: (u) => {
      const m = u.pathname.match(/^\/(?:intl-[a-z]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/);
      return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null;
    },
    androidPackage: 'com.spotify.music',
    notes: 'Embeds play previews, or full tracks when signed in. The web player needs Widevine.',
  },
  {
    id: 'deezer',
    name: 'Deezer',
    hosts: ['deezer.com'],
    drm: 'none',
    frameBlocked: true,
    embed: (u) => {
      const m = u.pathname.match(/\/(track|album|playlist|artist)\/(\d+)/);
      return m ? `https://widget.deezer.com/widget/dark/${m[1]}/${m[2]}` : null;
    },
    androidPackage: 'deezer.android.app',
    notes: 'Official widget for tracks, albums and playlists.',
  },
  {
    id: 'soundcloud',
    name: 'SoundCloud',
    hosts: ['soundcloud.com'],
    drm: 'none',
    frameBlocked: true,
    embed: (u) =>
      u.pathname.split('/').filter(Boolean).length >= 2
        ? `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.toString())}&auto_play=true`
        : null,
    notes: 'Official widget for tracks and playlists.',
  },
  { id: 'netflix', name: 'Netflix', hosts: ['netflix.com'], drm: 'widevine', frameBlocked: true, androidPackage: 'com.netflix.mediaclient', notes: 'Cannot be framed. Needs Widevine; without hardware L1 Netflix limits quality. Netflix decides which browsers it supports.' },
  { id: 'disney-plus', name: 'Disney+', hosts: ['disneyplus.com'], drm: 'widevine', frameBlocked: true, androidPackage: 'com.disney.disneyplus', notes: 'Cannot be framed. Needs Widevine.' },
  { id: 'prime-video', name: 'Prime Video', hosts: ['primevideo.com', 'amazon.com', 'amazon.fr', 'amazon.de', 'amazon.co.uk'], drm: 'widevine', frameBlocked: true, androidPackage: 'com.amazon.avod.thirdpartyclient', notes: 'Cannot be framed. Needs Widevine.' },
  { id: 'hbo-max', name: 'Max', hosts: ['max.com', 'hbomax.com'], drm: 'widevine', frameBlocked: true, androidPackage: 'com.wbd.stream', notes: 'Cannot be framed. Needs Widevine.' },
  { id: 'apple-tv', name: 'Apple TV+', hosts: ['tv.apple.com'], drm: 'widevine', frameBlocked: true, notes: 'Cannot be framed. Needs Widevine in Chromium browsers.' },
  { id: 'paramount-plus', name: 'Paramount+', hosts: ['paramountplus.com'], drm: 'widevine', frameBlocked: true, notes: 'Cannot be framed. Needs Widevine.' },
  { id: 'canal-plus', name: 'CANAL+', hosts: ['canalplus.com', 'mycanal.fr'], drm: 'widevine', frameBlocked: true, notes: 'Cannot be framed. Needs Widevine.' },
  { id: 'molotov', name: 'Molotov', hosts: ['molotov.tv'], drm: 'widevine', frameBlocked: true, notes: 'Needs Widevine.' },
  { id: 'crunchyroll', name: 'Crunchyroll', hosts: ['crunchyroll.com'], drm: 'widevine', frameBlocked: true, notes: 'Needs Widevine.' },
  { id: 'apple-music', name: 'Apple Music', hosts: ['music.apple.com'], drm: 'widevine', frameBlocked: false, embed: (u) => (u.pathname.split('/').filter(Boolean).length >= 3 ? `https://embed.music.apple.com${u.pathname}${u.search}` : null), notes: 'Official embed for albums and playlists; full playback needs a subscription and Widevine.' },
];

export function hostMatches(hostname: string, host: string): boolean {
  const h = hostname.toLowerCase().replace(/^www\./, '');
  return h === host || h.endsWith(`.${host}`);
}

export function findService(url: string): ServiceInfo | undefined {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return undefined;
  }
  return SERVICES.find((s) => s.hosts.some((h) => hostMatches(u.hostname, h)));
}

export function buildIntentUrl(url: string, pkg: string): string {
  const u = new URL(url);
  const scheme = u.protocol.replace(':', '');
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${scheme};package=${pkg};S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

export interface LaunchStep {
  method: LaunchMethod;
  url: string;
}

export interface LaunchPlanOptions {
  parentHost: string;
  /** Preferred way to open regular pages: same tab is safest in single-tab car browsers. */
  preferNewTab?: boolean;
  /** Only offer intent:// links when the browser looks like Android (feature, not spoofing). */
  allowAppLinks?: boolean;
}

/**
 * Ordered list of ways to open a URL. The UI tries them in order and moves on
 * when one fails (iframe timeout, blocked pop-up, missing DRM...).
 */
export function buildLaunchPlan(url: string, opts: LaunchPlanOptions): { service?: ServiceInfo; steps: LaunchStep[] } {
  const service = findService(url);
  const steps: LaunchStep[] = [];
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    return { service, steps: [] };
  }
  const embedUrl = service?.embed?.(parsed, opts.parentHost) ?? null;
  if (embedUrl) steps.push({ method: 'embed', url: embedUrl });
  const top: LaunchStep = { method: 'top', url };
  const tab: LaunchStep = { method: 'tab', url };
  if (opts.preferNewTab) steps.push(tab, top);
  else steps.push(top, tab);
  if (service?.mobileUrl && !hostMatches(parsed.hostname, new URL(service.mobileUrl).hostname.replace(/^www\./, ''))) {
    const mobile = new URL(service.mobileUrl);
    mobile.pathname = parsed.pathname;
    mobile.search = parsed.search;
    steps.push({ method: 'mobile', url: mobile.toString() });
  }
  if (service?.androidPackage && opts.allowAppLinks) steps.push({ method: 'app', url: buildIntentUrl(url, service.androidPackage) });
  steps.push({ method: 'qr', url });
  return { service, steps };
}
