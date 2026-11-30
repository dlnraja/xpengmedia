// Stream playback with automatic failover.
//
// For every source of a channel the player tries, in order:
//   1. hls.js over Media Source Extensions (HLS, most Chromium car browsers)
//   2. native HLS (Safari, some Android WebViews)
//   3. a plain <video src> (MP4, MP3, AAC, WebM...)
// A source fails on a fatal error, a start timeout or a long stall. Each
// source gets a bounded number of retries with backoff, failing sources are
// remembered for a while ("dead"), and when everything fails the UI offers
// external player links.

import type Hls from 'hls.js';
import type { Channel, StreamSource } from './m3u';
import { isLikelyHls } from './m3u';

export type PlayMethod = 'hlsjs' | 'native' | 'direct';

export type FailReason = 'network' | 'cors' | 'mixed-content' | 'media' | 'timeout' | 'stall' | 'unsupported' | 'aborted';

export interface PlayerStatus {
  state: 'loading' | 'playing' | 'retrying' | 'failover' | 'failed' | 'idle';
  sourceIndex: number;
  sourceCount: number;
  method?: PlayMethod;
  attempt?: number;
  reason?: FailReason;
  detail?: string;
}

export interface StreamPlayerOptions {
  startTimeoutMs?: number;
  stallTimeoutMs?: number;
  retriesPerSource?: number;
  backoffMs?: number[];
  /** Optional relay you run yourself, e.g. "https://relay.example/?url={url}". Empty by default. */
  relayTemplate?: string;
  onStatus?: (s: PlayerStatus) => void;
}

const DEAD_KEY = 'xm_dead_streams_v1';
const DEAD_TTL_MS = 30 * 60 * 1000;

function readDead(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(DEAD_KEY) || '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

export function isDead(url: string, now = Date.now()): boolean {
  const t = readDead()[url];
  return t !== undefined && now - t < DEAD_TTL_MS;
}

export function markDead(url: string): void {
  const d = readDead();
  const now = Date.now();
  for (const [k, v] of Object.entries(d)) if (now - v > DEAD_TTL_MS) delete d[k];
  d[url] = now;
  try {
    localStorage.setItem(DEAD_KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

export function clearDead(url?: string): void {
  if (!url) {
    localStorage.removeItem(DEAD_KEY);
    return;
  }
  const d = readDead();
  delete d[url];
  localStorage.setItem(DEAD_KEY, JSON.stringify(d));
}

/** Sources ordered for playback: live ones first, dead ones kept as a last resort. */
export function orderSources(sources: StreamSource[], now = Date.now()): StreamSource[] {
  const alive = sources.filter((s) => !isDead(s.url, now));
  const dead = sources.filter((s) => isDead(s.url, now));
  return [...alive, ...dead];
}

export function isMixedContent(url: string, pageProtocol = typeof location !== 'undefined' ? location.protocol : 'https:'): boolean {
  return pageProtocol === 'https:' && /^http:\/\//i.test(url);
}

export function applyRelay(url: string, template?: string): string {
  if (!template || !template.includes('{url}')) return url;
  return template.replace('{url}', encodeURIComponent(url));
}

/** Methods worth trying for a URL in this browser, in order. */
export function methodsFor(url: string, caps: { hlsJs: boolean; hlsNative: boolean }): PlayMethod[] {
  const hls = isLikelyHls(url);
  const out: PlayMethod[] = [];
  if (hls || !/\.(mp4|webm|mp3|aac|m4a|ogg|opus)(\?|$)/i.test(url)) {
    if (caps.hlsJs) out.push('hlsjs');
    if (caps.hlsNative) out.push('native');
  }
  out.push('direct');
  return out;
}

/** Links to open a stream in an installed player app when the browser cannot play it. */
export function externalPlayerLinks(url: string): { id: string; label: string; href: string }[] {
  const noScheme = url.replace(/^[a-z]+:\/\//i, '');
  const scheme = (url.match(/^([a-z]+):/i)?.[1] ?? 'https').toLowerCase();
  return [
    { id: 'vlc-android', label: 'VLC (Android)', href: `intent://${noScheme}#Intent;scheme=${scheme};package=org.videolan.vlc;type=video/*;end` },
    { id: 'vlc', label: 'VLC', href: `vlc://${url}` },
    { id: 'android-chooser', label: 'Android player', href: `intent://${noScheme}#Intent;scheme=${scheme};type=video/*;end` },
    { id: 'direct', label: 'Direct link', href: url },
  ];
}

let hlsModule: Promise<typeof import('hls.js')> | null = null;
function loadHls() {
  hlsModule = hlsModule ?? import('hls.js');
  return hlsModule;
}

export async function hlsJsSupported(): Promise<boolean> {
  try {
    const mod = await loadHls();
    return mod.default.isSupported();
  } catch {
    return false;
  }
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('aborted', 'AbortError'));
    });
  });

class AttemptError extends Error {
  constructor(public reason: FailReason, detail?: string) {
    super(detail || reason);
  }
}

export class StreamPlayer {
  private hls: Hls | null = null;
  private controller: AbortController | null = null;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  private opts: Required<Omit<StreamPlayerOptions, 'relayTemplate' | 'onStatus'>> & Pick<StreamPlayerOptions, 'relayTemplate' | 'onStatus'>;
  private current: { channel: Channel; order: StreamSource[]; index: number } | null = null;

  constructor(private video: HTMLVideoElement, options: StreamPlayerOptions = {}) {
    this.opts = {
      startTimeoutMs: options.startTimeoutMs ?? 15000,
      stallTimeoutMs: options.stallTimeoutMs ?? 12000,
      retriesPerSource: options.retriesPerSource ?? 1,
      backoffMs: options.backoffMs ?? [1500, 4000],
      relayTemplate: options.relayTemplate,
      onStatus: options.onStatus,
    };
  }

  setRelay(template?: string) {
    this.opts.relayTemplate = template;
  }

  private status(s: PlayerStatus) {
    this.opts.onStatus?.(s);
  }

  /** Play a channel, trying every source and method until one works. */
  async play(channel: Channel, startIndex = 0): Promise<boolean> {
    this.stop();
    const controller = new AbortController();
    this.controller = controller;
    const order = orderSources(channel.sources);
    this.current = { channel, order, index: startIndex };
    const hlsJs = await hlsJsSupported();
    const hlsNative = this.video.canPlayType('application/vnd.apple.mpegurl') !== '';

    for (let i = startIndex; i < order.length; i++) {
      const src = order[i];
      if (!src) continue;
      this.current.index = i;
      if (controller.signal.aborted) return false;
      const url = applyRelay(src.url, this.opts.relayTemplate);
      if (isMixedContent(url)) {
        this.status({ state: 'failover', sourceIndex: i, sourceCount: order.length, reason: 'mixed-content', detail: src.url });
        continue;
      }
      for (let attempt = 0; attempt <= this.opts.retriesPerSource; attempt++) {
        let lastReason: FailReason = 'unsupported';
        for (const method of methodsFor(url, { hlsJs, hlsNative })) {
          if (controller.signal.aborted) return false;
          this.status({ state: 'loading', sourceIndex: i, sourceCount: order.length, method, attempt });
          try {
            await this.attempt(url, method, controller.signal);
            this.status({ state: 'playing', sourceIndex: i, sourceCount: order.length, method, attempt });
            this.watchStalls(controller);
            return true;
          } catch (e) {
            if (controller.signal.aborted) return false;
            lastReason = e instanceof AttemptError ? e.reason : 'media';
            this.teardownMedia();
            // a CORS failure will not be fixed by another in-page method
            if (lastReason === 'cors') break;
          }
        }
        if (attempt < this.opts.retriesPerSource && lastReason !== 'cors' && lastReason !== 'unsupported') {
          const delay = this.opts.backoffMs[Math.min(attempt, this.opts.backoffMs.length - 1)] ?? 2000;
          this.status({ state: 'retrying', sourceIndex: i, sourceCount: order.length, attempt: attempt + 1, reason: lastReason });
          try {
            await sleep(delay, controller.signal);
          } catch {
            return false;
          }
        } else {
          markDead(src.url);
          this.status({ state: 'failover', sourceIndex: i, sourceCount: order.length, reason: lastReason });
          break;
        }
      }
    }
    this.status({ state: 'failed', sourceIndex: order.length - 1, sourceCount: order.length });
    return false;
  }

  /** Skip to the next source of the current channel (manual failover). */
  next(): Promise<boolean> | null {
    if (!this.current) return null;
    const { channel, index } = this.current;
    return this.play(channel, index + 1);
  }

  private attempt(url: string, method: PlayMethod, signal: AbortSignal): Promise<void> {
    const video = this.video;
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('error', onError);
        signal.removeEventListener('abort', onAbort);
      };
      const ok = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const fail = (reason: FailReason, detail?: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new AttemptError(reason, detail));
      };
      const onPlaying = () => ok();
      const onError = () => {
        const code = video.error?.code;
        fail(code === 2 ? 'network' : code === 4 ? 'unsupported' : 'media', video.error?.message);
      };
      const onAbort = () => fail('aborted');
      const timer = setTimeout(() => fail('timeout'), this.opts.startTimeoutMs);
      video.addEventListener('playing', onPlaying);
      video.addEventListener('error', onError);
      signal.addEventListener('abort', onAbort);

      const tryPlay = () => {
        video.play().catch((e: DOMException) => {
          // Autoplay with sound refused: retry muted so the stream can start.
          if (e?.name === 'NotAllowedError' && !video.muted) {
            video.muted = true;
            video.play().catch(() => fail('media', e.message));
          } else if (e?.name !== 'AbortError') {
            fail('media', e?.message);
          }
        });
      };

      if (method === 'hlsjs') {
        loadHls()
          .then(({ default: HlsCtor }) => {
            if (settled) return;
            const hls = new HlsCtor({ enableWorker: true, lowLatencyMode: false, backBufferLength: 30, maxBufferLength: 30, manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 2, fragLoadingMaxRetry: 2 });
            this.hls = hls;
            hls.on(HlsCtor.Events.ERROR, (_evt, data) => {
              if (!data.fatal) return;
              const httpCode = (data.response as { code?: number } | undefined)?.code;
              if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR) {
                fail(httpCode === 0 ? 'cors' : 'network', `${data.details}${httpCode ? ` (HTTP ${httpCode})` : ''}`);
              } else if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR) {
                fail('media', data.details);
              } else {
                fail('media', data.details);
              }
            });
            hls.on(HlsCtor.Events.MANIFEST_PARSED, tryPlay);
            hls.loadSource(url);
            hls.attachMedia(video);
          })
          .catch(() => fail('unsupported'));
      } else {
        video.src = url;
        video.load();
        tryPlay();
      }
    });
  }

  private watchStalls(controller: AbortController) {
    const video = this.video;
    let lastTime = video.currentTime;
    const tick = () => {
      if (controller.signal.aborted) return;
      if (!video.paused && video.currentTime === lastTime && video.readyState < 3) {
        // stalled for a whole period: fail over to the next source
        const cur = this.current;
        if (cur) {
          const src = cur.order[cur.index];
          if (src) markDead(src.url);
          this.status({ state: 'failover', sourceIndex: cur.index, sourceCount: cur.order.length, reason: 'stall' });
          void this.play(cur.channel, cur.index + 1);
        }
        return;
      }
      lastTime = video.currentTime;
      this.stallTimer = setTimeout(tick, this.opts.stallTimeoutMs);
    };
    this.stallTimer = setTimeout(tick, this.opts.stallTimeoutMs);
  }

  private teardownMedia() {
    if (this.hls) {
      this.hls.destroy();
      this.hls = null;
    }
    this.video.removeAttribute('src');
    try {
      this.video.load();
    } catch {
      /* ignore */
    }
  }

  stop() {
    this.controller?.abort();
    this.controller = null;
    if (this.stallTimer) clearTimeout(this.stallTimer);
    this.stallTimer = null;
    this.teardownMedia();
  }

  destroy() {
    this.stop();
    this.current = null;
  }
}
