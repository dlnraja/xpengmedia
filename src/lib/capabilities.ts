// Feature detection for the browser the site runs in (XPENG in-car browser,
// Tesla, Android Automotive, phones, desktops...). Everything here is based on
// what the browser actually exposes; the user agent is only shown for
// information and never used to change behaviour.

export type DrmSystem = 'widevine' | 'playready' | 'fairplay' | 'clearkey';

export interface DrmResult {
  system: DrmSystem;
  keySystem: string;
  supported: boolean;
  /** Best robustness level that answered, when the browser reports one. */
  robustness?: string;
  error?: string;
}

export interface Capabilities {
  userAgent: string;
  touch: boolean;
  maxTouchPoints: number;
  coarsePointer: boolean;
  hover: boolean;
  screen: { width: number; height: number; dpr: number; orientation: string };
  viewport: { width: number; height: number };
  prefersDark: boolean;
  prefersReducedMotion: boolean;
  prefersMoreContrast: boolean;
  online: boolean;
  standalone: boolean;
  serviceWorker: boolean;
  fullscreen: boolean;
  pictureInPicture: boolean;
  wakeLock: boolean;
  mediaSession: boolean;
  remotePlayback: boolean;
  presentation: boolean;
  share: boolean;
  clipboard: boolean;
  gamepad: boolean;
  mse: boolean;
  managedMse: boolean;
  eme: boolean;
  hlsNative: boolean;
  codecs: Record<string, boolean>;
  storage: boolean;
  cookies: boolean;
  topLevel: boolean;
}

const CODECS: Record<string, string> = {
  'H.264 (AVC)': 'video/mp4; codecs="avc1.42E01E"',
  'H.264 High': 'video/mp4; codecs="avc1.640028"',
  'H.265 (HEVC)': 'video/mp4; codecs="hvc1.1.6.L93.B0"',
  VP9: 'video/webm; codecs="vp9"',
  AV1: 'video/mp4; codecs="av01.0.05M.08"',
  AAC: 'audio/mp4; codecs="mp4a.40.2"',
  'E-AC-3 (Dolby)': 'audio/mp4; codecs="ec-3"',
  Opus: 'audio/webm; codecs="opus"',
  MP3: 'audio/mpeg',
};

function mq(query: string): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

function hasStorage(): boolean {
  try {
    const k = '__xm_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function detectCapabilities(): Capabilities {
  const nav = navigator as Navigator & { standalone?: boolean };
  const video = document.createElement('video');
  const MS = (window as unknown as { MediaSource?: { isTypeSupported(t: string): boolean } }).MediaSource;
  const MMS = (window as unknown as { ManagedMediaSource?: { isTypeSupported(t: string): boolean } }).ManagedMediaSource;
  const codecs: Record<string, boolean> = {};
  for (const [label, type] of Object.entries(CODECS)) {
    const viaMse = MS?.isTypeSupported?.(type) || MMS?.isTypeSupported?.(type);
    codecs[label] = Boolean(viaMse || video.canPlayType(type) === 'probably');
  }
  return {
    userAgent: nav.userAgent,
    touch: 'ontouchstart' in window || nav.maxTouchPoints > 0,
    maxTouchPoints: nav.maxTouchPoints || 0,
    coarsePointer: mq('(pointer: coarse)'),
    hover: mq('(hover: hover)'),
    screen: {
      width: window.screen?.width ?? 0,
      height: window.screen?.height ?? 0,
      dpr: window.devicePixelRatio || 1,
      orientation: window.screen?.orientation?.type ?? (window.innerWidth > window.innerHeight ? 'landscape' : 'portrait'),
    },
    viewport: { width: window.innerWidth, height: window.innerHeight },
    prefersDark: mq('(prefers-color-scheme: dark)'),
    prefersReducedMotion: mq('(prefers-reduced-motion: reduce)'),
    prefersMoreContrast: mq('(prefers-contrast: more)'),
    online: nav.onLine,
    standalone: mq('(display-mode: standalone)') || nav.standalone === true,
    serviceWorker: 'serviceWorker' in nav,
    fullscreen: Boolean(document.fullscreenEnabled || (document as unknown as { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled),
    pictureInPicture: Boolean((document as unknown as { pictureInPictureEnabled?: boolean }).pictureInPictureEnabled),
    wakeLock: 'wakeLock' in nav,
    mediaSession: 'mediaSession' in nav,
    remotePlayback: 'remote' in video,
    presentation: 'presentation' in nav && typeof (window as unknown as { PresentationRequest?: unknown }).PresentationRequest === 'function',
    share: typeof nav.share === 'function',
    clipboard: Boolean(nav.clipboard),
    gamepad: typeof nav.getGamepads === 'function',
    mse: Boolean(MS),
    managedMse: Boolean(MMS),
    eme: typeof nav.requestMediaKeySystemAccess === 'function',
    hlsNative: video.canPlayType('application/vnd.apple.mpegurl') !== '',
    codecs,
    storage: hasStorage(),
    cookies: nav.cookieEnabled,
    topLevel: window.self === window.top,
  };
}

const KEY_SYSTEMS: { system: DrmSystem; keySystems: string[] }[] = [
  { system: 'widevine', keySystems: ['com.widevine.alpha'] },
  { system: 'playready', keySystems: ['com.microsoft.playready.recommendation', 'com.microsoft.playready'] },
  { system: 'fairplay', keySystems: ['com.apple.fps', 'com.apple.fps.1_0'] },
  { system: 'clearkey', keySystems: ['org.w3.clearkey'] },
];

const WIDEVINE_ROBUSTNESS = ['HW_SECURE_ALL', 'HW_SECURE_DECODE', 'HW_SECURE_CRYPTO', 'SW_SECURE_DECODE', 'SW_SECURE_CRYPTO', ''];

async function probe(keySystem: string, robustness?: string): Promise<boolean> {
  const cfg: MediaKeySystemConfiguration = {
    initDataTypes: ['cenc'],
    videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"', ...(robustness !== undefined ? { robustness } : {}) }],
    audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"' }],
  };
  const access = await navigator.requestMediaKeySystemAccess(keySystem, [cfg]);
  return Boolean(access);
}

/**
 * Ask the browser which DRM systems it can use. Requires a secure context
 * (https) and may be slow on some devices, so callers should cache the result.
 */
export async function detectDrm(): Promise<DrmResult[]> {
  if (typeof navigator.requestMediaKeySystemAccess !== 'function') {
    return KEY_SYSTEMS.map(({ system, keySystems }) => ({
      system,
      keySystem: keySystems[0] ?? '',
      supported: false,
      error: 'EME not available',
    }));
  }
  const results: DrmResult[] = [];
  for (const { system, keySystems } of KEY_SYSTEMS) {
    let found: DrmResult | null = null;
    for (const ks of keySystems) {
      try {
        if (system === 'widevine') {
          for (const r of WIDEVINE_ROBUSTNESS) {
            try {
              if (await probe(ks, r)) {
                found = { system, keySystem: ks, supported: true, robustness: r || 'default' };
                break;
              }
            } catch {
              /* try a lower robustness */
            }
          }
        } else if (await probe(ks)) {
          found = { system, keySystem: ks, supported: true };
        }
      } catch (e) {
        found = found ?? { system, keySystem: ks, supported: false, error: (e as Error).message };
      }
      if (found?.supported) break;
    }
    results.push(found ?? { system, keySystem: keySystems[0] ?? '', supported: false });
  }
  return results;
}

const DRM_CACHE_KEY = 'xm_drm_cache_v1';

let drmPromise: Promise<DrmResult[]> | null = null;

/** Cached DRM detection (per session, and per browser build in localStorage). */
export function getDrmSupport(): Promise<DrmResult[]> {
  if (drmPromise) return drmPromise;
  drmPromise = (async () => {
    try {
      const cached = JSON.parse(localStorage.getItem(DRM_CACHE_KEY) || 'null') as { ua: string; at: number; r: DrmResult[] } | null;
      if (cached && cached.ua === navigator.userAgent && Date.now() - cached.at < 7 * 24 * 3600 * 1000) return cached.r;
    } catch {
      /* ignore */
    }
    const r = await detectDrm();
    try {
      localStorage.setItem(DRM_CACHE_KEY, JSON.stringify({ ua: navigator.userAgent, at: Date.now(), r }));
    } catch {
      /* ignore */
    }
    return r;
  })();
  return drmPromise;
}

export function resetDrmCache(): void {
  drmPromise = null;
  try {
    localStorage.removeItem(DRM_CACHE_KEY);
  } catch {
    /* ignore */
  }
}

export async function hasWidevine(): Promise<boolean> {
  const r = await getDrmSupport();
  return r.some((d) => d.system === 'widevine' && d.supported);
}

/** Widevine L1 is only reported through hardware robustness levels. */
export function widevineLevel(r: DrmResult[]): 'L1' | 'L3' | 'none' {
  const w = r.find((d) => d.system === 'widevine');
  if (!w?.supported) return 'none';
  return w.robustness?.startsWith('HW_') ? 'L1' : 'L3';
}
