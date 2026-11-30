import { describe, expect, it } from 'vitest';
import { parseAttributes, parseM3U, splitExtinf, normaliseName, toM3U, looksLikeM3U, isLikelyHls } from './m3u';

const SAMPLE = `#EXTM3U url-tvg="https://epg.example/guide.xml" x-tvg-url="https://epg.example/b.xml"
#EXTINF:-1 tvg-id="news.fr" tvg-name="News" tvg-logo="https://img.example/news.png" group-title="News",News HD
#EXTVLCOPT:http-user-agent=MyPlayer/1.0
#EXTVLCOPT:http-referrer=https://news.example/
https://cdn1.example/news/index.m3u8
#EXTINF:-1 tvg-id="news.fr" group-title="News",News (backup)
https://cdn2.example/news/index.m3u8
#EXTINF:0,Music, Live
#EXTGRP:Music
http://radio.example/stream.mp3
#EXTINF:-1 tvg-name="Title, with comma" group-title='Docs',Docu 1080p
https://cdn.example/docu.m3u8?token=a,b
#EXTINF:-1,Orphan
`;

describe('parseAttributes', () => {
  it('reads double, single and unquoted values', () => {
    expect(parseAttributes(` tvg-id="a b" group-title='G' tvg-chno=5`)).toEqual({
      'tvg-id': 'a b',
      'group-title': 'G',
      'tvg-chno': '5',
    });
  });
});

describe('splitExtinf', () => {
  it('ignores commas inside quoted attributes', () => {
    const r = splitExtinf(`-1 tvg-name="A, B" group-title="X",Real Title`);
    expect(r.duration).toBe(-1);
    expect(r.title).toBe('Real Title');
    expect(parseAttributes(r.attrText)['tvg-name']).toBe('A, B');
  });
});

describe('parseM3U', () => {
  const p = parseM3U(SAMPLE);

  it('reads header EPG urls', () => {
    expect(p.epgUrls).toEqual(['https://epg.example/guide.xml', 'https://epg.example/b.xml']);
  });

  it('merges sources sharing a tvg-id', () => {
    const news = p.channels.find((c) => c.tvgId === 'news.fr')!;
    expect(news.sources.map((s) => s.url)).toEqual([
      'https://cdn1.example/news/index.m3u8',
      'https://cdn2.example/news/index.m3u8',
    ]);
    expect(news.logo).toBe('https://img.example/news.png');
    expect(news.sources[0].userAgent).toBe('MyPlayer/1.0');
    expect(news.sources[0].referrer).toBe('https://news.example/');
    expect(news.sources[1].userAgent).toBeUndefined();
  });

  it('uses #EXTGRP when group-title is missing and keeps commas in titles', () => {
    const music = p.channels.find((c) => c.name === 'Music, Live')!;
    expect(music.group).toBe('Music');
  });

  it('keeps query strings with commas in URLs', () => {
    expect(p.entries.some((e) => e.source.url.endsWith('token=a,b'))).toBe(true);
  });

  it('warns about entries without URL', () => {
    expect(p.warnings.some((w) => w.includes('Orphan'))).toBe(true);
  });

  it('lists groups', () => {
    expect(p.groups).toEqual(['Docs', 'Music', 'News']);
  });

  it('resolves relative URLs against a base', () => {
    const r = parseM3U('#EXTM3U\n#EXTINF:-1,A\nlive/a.m3u8\n', 'https://host.example/lists/x.m3u');
    expect(r.entries[0].source.url).toBe('https://host.example/lists/live/a.m3u8');
  });

  it('merges by normalised name when no tvg-id', () => {
    const r = parseM3U('#EXTM3U\n#EXTINF:-1,TF1 HD\nhttp://a/1\n#EXTINF:-1,TF1 (backup)\nhttp://b/1\n');
    expect(r.channels).toHaveLength(1);
    expect(r.channels[0].sources).toHaveLength(2);
  });

  it('merges iptv-org feeds (@SD/@HD) and keeps the first of several groups', () => {
    const r = parseM3U('#EXTM3U\n#EXTINF:-1 tvg-id="six.fr@SD" group-title="Animation;Kids",Six\nhttp://a/sd\n#EXTINF:-1 tvg-id="six.fr@HD",Six HD\nhttp://a/hd\n');
    expect(r.channels).toHaveLength(1);
    expect(r.channels[0]?.sources).toHaveLength(2);
    expect(r.channels[0]?.group).toBe('Animation');
  });

  it('handles CRLF and BOM', () => {
    const r = parseM3U('\uFEFF#EXTM3U\r\n#EXTINF:-1,A\r\nhttp://a/1\r\n');
    expect(r.channels[0].name).toBe('A');
    expect(r.warnings).toEqual([]);
  });
});

describe('helpers', () => {
  it('normaliseName strips accents and quality tags', () => {
    expect(normaliseName('Télé FHD')).toBe('tele');
  });
  it('round-trips through toM3U', () => {
    const p = parseM3U(SAMPLE);
    const again = parseM3U(toM3U(p.channels));
    expect(again.channels.length).toBe(p.channels.length);
  });
  it('detects M3U vs HTML', () => {
    expect(looksLikeM3U('#EXTM3U\n')).toBe(true);
    expect(looksLikeM3U('<html>')).toBe(false);
  });
  it('detects HLS urls', () => {
    expect(isLikelyHls('https://a/b.m3u8?x=1')).toBe(true);
    expect(isLikelyHls('https://a/b.mp4')).toBe(false);
  });
});
