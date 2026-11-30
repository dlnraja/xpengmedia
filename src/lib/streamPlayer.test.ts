import { beforeEach, describe, expect, it } from 'vitest';
import { applyRelay, externalPlayerLinks, isDead, isMixedContent, markDead, methodsFor, orderSources, clearDead } from './streamPlayer';

const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = v),
  removeItem: (k: string) => void delete store[k],
  clear: () => Object.keys(store).forEach((k) => delete store[k]),
  key: () => null,
  length: 0,
};

describe('streamPlayer helpers', () => {
  beforeEach(() => clearDead());

  it('orders dead sources last', () => {
    markDead('http://a');
    const r = orderSources([{ url: 'http://a' }, { url: 'http://b' }]);
    expect(r.map((s) => s.url)).toEqual(['http://b', 'http://a']);
    expect(isDead('http://a')).toBe(true);
    expect(isDead('http://a', Date.now() + 31 * 60 * 1000)).toBe(false);
  });

  it('detects mixed content', () => {
    expect(isMixedContent('http://x/a.m3u8', 'https:')).toBe(true);
    expect(isMixedContent('https://x/a.m3u8', 'https:')).toBe(false);
    expect(isMixedContent('http://x/a.m3u8', 'http:')).toBe(false);
  });

  it('chooses methods by URL and capabilities', () => {
    expect(methodsFor('https://x/a.m3u8', { hlsJs: true, hlsNative: true })).toEqual(['hlsjs', 'native', 'direct']);
    expect(methodsFor('https://x/a.m3u8', { hlsJs: false, hlsNative: false })).toEqual(['direct']);
    expect(methodsFor('https://x/a.mp4', { hlsJs: true, hlsNative: true })).toEqual(['direct']);
  });

  it('applies a relay template only when it has a placeholder', () => {
    expect(applyRelay('https://x/a', 'https://r/?u={url}')).toBe('https://r/?u=https%3A%2F%2Fx%2Fa');
    expect(applyRelay('https://x/a', 'https://r/')).toBe('https://x/a');
    expect(applyRelay('https://x/a')).toBe('https://x/a');
  });

  it('builds external player links', () => {
    const l = externalPlayerLinks('http://x/a.m3u8');
    expect(l.find((x) => x.id === 'vlc-android')?.href).toBe('intent://x/a.m3u8#Intent;scheme=http;package=org.videolan.vlc;type=video/*;end');
    expect(l.find((x) => x.id === 'direct')?.href).toBe('http://x/a.m3u8');
  });
});
