import { describe, expect, it } from 'vitest';
import { buildLaunchPlan, findService, buildIntentUrl } from './services';

const opts = { parentHost: 'dlnraja.github.io' };

describe('services', () => {
  it('finds services by host, with or without www', () => {
    expect(findService('https://www.netflix.com/browse')?.id).toBe('netflix');
    expect(findService('https://m.youtube.com/watch?v=abc')?.id).toBe('youtube');
    expect(findService('https://example.org')).toBeUndefined();
    expect(findService('not a url')).toBeUndefined();
  });

  it('uses the official YouTube embed for a video', () => {
    const p = buildLaunchPlan('https://www.youtube.com/watch?v=dQw4w9WgXcQ', opts);
    expect(p.steps[0]).toEqual({ method: 'embed', url: expect.stringContaining('youtube-nocookie.com/embed/dQw4w9WgXcQ') });
  });

  it('does not embed the YouTube home page', () => {
    const p = buildLaunchPlan('https://www.youtube.com/', opts);
    expect(p.steps.map((s) => s.method)).toEqual(['top', 'tab', 'mobile', 'qr']);
  });

  it('passes the parent host to Twitch', () => {
    const p = buildLaunchPlan('https://www.twitch.tv/somechannel', opts);
    expect(p.steps[0]?.url).toBe('https://player.twitch.tv/?channel=somechannel&parent=dlnraja.github.io');
  });

  it('never embeds DRM services and ends with QR hand-off', () => {
    const p = buildLaunchPlan('https://www.netflix.com/title/123', { ...opts, allowAppLinks: true });
    expect(p.service?.drm).toBe('widevine');
    expect(p.steps.map((s) => s.method)).toEqual(['top', 'tab', 'app', 'qr']);
  });

  it('honours the new-tab preference', () => {
    const p = buildLaunchPlan('https://www.disneyplus.com', { ...opts, preferNewTab: true });
    expect(p.steps.map((s) => s.method).slice(0, 2)).toEqual(['tab', 'top']);
  });

  it('builds Android intent links with a browser fallback', () => {
    const i = buildIntentUrl('https://www.netflix.com/title/1', 'com.netflix.mediaclient');
    expect(i).toBe(
      'intent://www.netflix.com/title/1#Intent;scheme=https;package=com.netflix.mediaclient;S.browser_fallback_url=https%3A%2F%2Fwww.netflix.com%2Ftitle%2F1;end',
    );
  });

  it('embeds Spotify, Deezer, Vimeo and Dailymotion content', () => {
    expect(buildLaunchPlan('https://open.spotify.com/playlist/37i9dQ', opts).steps[0]?.url).toBe('https://open.spotify.com/embed/playlist/37i9dQ');
    expect(buildLaunchPlan('https://www.deezer.com/fr/album/302127', opts).steps[0]?.url).toBe('https://widget.deezer.com/widget/dark/album/302127');
    expect(buildLaunchPlan('https://vimeo.com/76979871', opts).steps[0]?.url).toContain('player.vimeo.com/video/76979871');
    expect(buildLaunchPlan('https://www.dailymotion.com/video/x8abc', opts).steps[0]?.url).toContain('/embed/video/x8abc');
  });
});
