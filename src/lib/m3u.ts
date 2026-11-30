// M3U / M3U8 playlist parser.
// Handles extended M3U (#EXTM3U header attributes, #EXTINF attributes such as
// tvg-id, tvg-name, tvg-logo, group-title), #EXTGRP, #EXTVLCOPT (user agent,
// referrer) and #KODIPROP lines. Channels that share a tvg-id (or the same
// normalised name) are merged into one channel with several sources so the
// player can fail over from one stream to the next.

export interface StreamSource {
  url: string;
  /** Values from #EXTVLCOPT. Browsers do not let a page set User-Agent, so these are informational only. */
  userAgent?: string;
  referrer?: string;
  /** Raw label of the entry this source came from. */
  label?: string;
}

export interface PlaylistEntry {
  name: string;
  tvgId?: string;
  tvgName?: string;
  logo?: string;
  group?: string;
  duration: number;
  attrs: Record<string, string>;
  source: StreamSource;
}

export interface Channel {
  /** Stable key: tvg-id when present, otherwise the normalised name. */
  key: string;
  name: string;
  logo?: string;
  group: string;
  tvgId?: string;
  sources: StreamSource[];
}

export interface ParsedPlaylist {
  headerAttrs: Record<string, string>;
  /** EPG URL(s) announced by url-tvg / x-tvg-url in the header. */
  epgUrls: string[];
  entries: PlaylistEntry[];
  channels: Channel[];
  groups: string[];
  warnings: string[];
}

export const DEFAULT_GROUP = 'Other';

const ATTR_RE = /([A-Za-z0-9_-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s,]+))/g;

/** Parse key="value" pairs. Quoted and unquoted values are accepted. */
export function parseAttributes(input: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  let match: RegExpExecArray | null;
  ATTR_RE.lastIndex = 0;
  while ((match = ATTR_RE.exec(input)) !== null) {
    const value = match[3] ?? match[4] ?? match[5] ?? '';
    attrs[(match[1] ?? '').toLowerCase()] = value.trim();
  }
  return attrs;
}

/**
 * Split an #EXTINF payload into duration, attribute part and title.
 * The title starts after the first comma that is not inside quotes.
 */
export function splitExtinf(payload: string): { duration: number; attrText: string; title: string } {
  let inQuote: string | null = null;
  let commaAt = -1;
  for (let i = 0; i < payload.length; i++) {
    const c = payload[i];
    if (inQuote) {
      if (c === inQuote) inQuote = null;
    } else if (c === '"' || c === "'") {
      inQuote = c;
    } else if (c === ',') {
      commaAt = i;
      break;
    }
  }
  const head = commaAt >= 0 ? payload.slice(0, commaAt) : payload;
  const title = commaAt >= 0 ? payload.slice(commaAt + 1).trim() : '';
  const durMatch = head.trim().match(/^(-?\d+(?:\.\d+)?)/);
  const duration = durMatch ? Number(durMatch[1]) : -1;
  const attrText = durMatch ? head.trim().slice(durMatch[0].length) : head;
  return { duration, attrText, title };
}

export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // drop quality / backup suffixes so "TF1 HD" and "TF1 (backup)" merge
    .replace(/[([{][^)\]}]*[)\]}]/g, ' ')
    .replace(/\b(fhd|uhd|hd|sd|4k|hevc|h265|backup|alt|\d{3,4}p)\b/g, ' ')
    .replace(/[^a-z0-9\u4e00-\u9fff\u0590-\u05ff\u0600-\u06ff]+/g, ' ')
    .trim();
}

function isUrlLine(line: string): boolean {
  return /^(https?|rtmp|rtsp|udp|rtp|mms|ftp):\/\//i.test(line) || line.startsWith('//') || line.startsWith('/');
}

export function isLikelyHls(url: string): boolean {
  return /\.m3u8(\?|#|$)/i.test(url) || /[?&](type|format|output)=(m3u8|hls)\b/i.test(url);
}

export function parseM3U(text: string, baseUrl?: string): ParsedPlaylist {
  const warnings: string[] = [];
  const entries: PlaylistEntry[] = [];
  let headerAttrs: Record<string, string> = {};

  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  let pending: Omit<PlaylistEntry, 'source'> | null = null;
  let pendingGroup: string | undefined;
  let vlc: { userAgent?: string; referrer?: string } = {};
  let sawHeader = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXTM3U')) {
      sawHeader = true;
      headerAttrs = { ...headerAttrs, ...parseAttributes(line.slice(7)) };
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      if (pending) warnings.push(`Entry "${pending.name}" has no URL`);
      const { duration, attrText, title } = splitExtinf(line.slice(8));
      const attrs = parseAttributes(attrText);
      const name = title || attrs['tvg-name'] || 'Untitled';
      pending = {
        name,
        duration,
        attrs,
        tvgId: attrs['tvg-id'] || undefined,
        tvgName: attrs['tvg-name'] || undefined,
        logo: attrs['tvg-logo'] || attrs['logo'] || undefined,
        // iptv-org style "Animation;Kids": keep the first category as the group
        group: attrs['group-title']?.split(';')[0]?.trim() || undefined,
      };
      continue;
    }
    if (line.startsWith('#EXTGRP:')) {
      pendingGroup = line.slice(8).trim() || undefined;
      continue;
    }
    if (line.startsWith('#EXTVLCOPT:')) {
      const opt = line.slice(11);
      const eq = opt.indexOf('=');
      if (eq > 0) {
        const k = opt.slice(0, eq).trim().toLowerCase();
        const v = opt.slice(eq + 1).trim();
        if (k === 'http-user-agent') vlc.userAgent = v;
        if (k === 'http-referrer' || k === 'http-referer') vlc.referrer = v;
      }
      continue;
    }
    if (line.startsWith('#')) continue; // #KODIPROP, #EXT-X-*, comments

    if (!isUrlLine(line) && !/^[a-z][a-z0-9+.-]*:/i.test(line) && !baseUrl) {
      warnings.push(`Skipped non-URL line: ${line.slice(0, 60)}`);
      pending = null;
      continue;
    }

    let url = line;
    if (baseUrl && !/^[a-z][a-z0-9+.-]*:/i.test(line)) {
      try {
        url = new URL(line, baseUrl).toString();
      } catch {
        warnings.push(`Invalid relative URL: ${line.slice(0, 60)}`);
        pending = null;
        continue;
      }
    }

    const meta = pending ?? { name: url.split('/').pop() || url, duration: -1, attrs: {} };
    entries.push({
      ...meta,
      group: meta.group || pendingGroup,
      source: {
        url,
        label: meta.name,
        userAgent: vlc.userAgent ?? (meta.attrs['http-user-agent'] || undefined),
        referrer: vlc.referrer ?? (meta.attrs['http-referrer'] || meta.attrs['http-referer'] || undefined),
      },
    });
    pending = null;
    pendingGroup = undefined;
    vlc = {};
  }
  if (pending) warnings.push(`Entry "${pending.name}" has no URL`);
  if (!sawHeader && entries.length) warnings.push('Missing #EXTM3U header');

  const channels = groupEntries(entries);
  const groups = Array.from(new Set(channels.map((c) => c.group))).sort((a, b) =>
    a === DEFAULT_GROUP ? 1 : b === DEFAULT_GROUP ? -1 : a.localeCompare(b),
  );
  const epgUrls = [headerAttrs['url-tvg'], headerAttrs['x-tvg-url']]
    .filter((v): v is string => Boolean(v))
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);

  return { headerAttrs, epgUrls, entries, channels, groups, warnings };
}

/** Merge entries that describe the same channel into multi-source channels. */
export function groupEntries(entries: PlaylistEntry[]): Channel[] {
  const byKey = new Map<string, Channel>();
  for (const e of entries) {
    // "6ter.fr@SD" and "6ter.fr@HD" are feeds of one channel: merge them as sources
    const key = e.tvgId ? `id:${e.tvgId.toLowerCase().replace(/@.*$/, '')}` : `n:${normaliseName(e.tvgName || e.name) || e.source.url}`;
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.sources.some((s) => s.url === e.source.url)) existing.sources.push(e.source);
      if (!existing.logo && e.logo) existing.logo = e.logo;
      if (existing.group === DEFAULT_GROUP && e.group) existing.group = e.group;
    } else {
      byKey.set(key, {
        key,
        name: e.name,
        logo: e.logo,
        group: e.group || DEFAULT_GROUP,
        tvgId: e.tvgId,
        sources: [e.source],
      });
    }
  }
  return Array.from(byKey.values());
}

/** Build a minimal M3U document (used for export). */
export function toM3U(channels: Channel[]): string {
  const out = ['#EXTM3U'];
  for (const c of channels) {
    for (const s of c.sources) {
      const attrs = [
        c.tvgId ? `tvg-id="${c.tvgId}"` : '',
        c.logo ? `tvg-logo="${c.logo}"` : '',
        `group-title="${c.group}"`,
      ]
        .filter(Boolean)
        .join(' ');
      out.push(`#EXTINF:-1 ${attrs},${c.name}`);
      if (s.userAgent) out.push(`#EXTVLCOPT:http-user-agent=${s.userAgent}`);
      if (s.referrer) out.push(`#EXTVLCOPT:http-referrer=${s.referrer}`);
      out.push(s.url);
    }
  }
  return out.join('\n') + '\n';
}

/** Rough check that a text body is an M3U playlist rather than an HTML error page. */
export function looksLikeM3U(text: string): boolean {
  const head = text.replace(/^\uFEFF/, '').trimStart().slice(0, 2000);
  return head.startsWith('#EXTM3U') || head.includes('#EXTINF');
}
