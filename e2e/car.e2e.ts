import { expect, test, type Page } from '@playwright/test';

const PLAYLIST = `#EXTM3U
#EXTINF:-1 tvg-id="demo.1" group-title="Demo",Demo One
https://example.invalid/one.m3u8
#EXTINF:-1 tvg-id="demo.1" group-title="Demo",Demo One backup
https://example.invalid/one-b.m3u8
#EXTINF:-1 group-title="Music",Radio Two
https://example.invalid/two.mp3
`;

async function noHorizontalOverflow(page: Page) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(sw, 'page should not scroll sideways').toBeLessThanOrEqual(iw + 2);
}

test.beforeEach(async ({ page }) => {
  // keep tests offline from third-party sites
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
});

test('home renders without sideways scrolling', async ({ page }, info) => {
  await page.goto('./#/');
  await expect(page.locator('#root')).not.toBeEmpty();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-home.png` });
});

test('IPTV: paste a playlist, channels are merged and listed', async ({ page }, info) => {
  await page.goto('./#/iptv');
  await page.getByRole('textbox').last().fill(PLAYLIST);
  await page.locator('button', { hasText: /^Import$/ }).click();
  await expect(page.getByText('Demo One', { exact: true })).toBeVisible();
  await expect(page.getByText(/2 sources/)).toBeVisible();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-iptv.png` });
});

test('IPTV controls are big enough for touch', async ({ page }) => {
  await page.goto('./#/iptv');
  const small = await page.evaluate(() =>
    Array.from(document.querySelectorAll('main button, main select, main input:not([type=checkbox]):not([type=file])'))
      .map((el) => ({ el: (el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 30), h: el.getBoundingClientRect().height }))
      .filter((x) => x.h > 0 && x.h < 44),
  );
  expect(small).toEqual([]);
});

test('compatibility page reports DRM and features', async ({ page }, info) => {
  await page.goto('./#/compat');
  await expect(page.getByRole('heading', { name: 'Browser compatibility' })).toBeVisible();
  await expect(page.getByText('widevine (com.widevine.alpha)')).toBeVisible();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-compat.png`, fullPage: true });
});

test('external links go through the launcher (DRM warning without Widevine)', async ({ page }) => {
  await page.goto('./#/compat');
  await page.evaluate(() => {
    const a = document.createElement('a');
    a.href = 'https://www.netflix.com/';
    a.target = '_blank';
    a.textContent = 'Netflix';
    a.id = 'probe';
    document.querySelector('main')?.prepend(a);
  });
  await page.click('#probe');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Send to my phone (QR code)')).toBeVisible();
  await dialog.getByText('Send to my phone (QR code)').click();
  await expect(dialog.locator('svg')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('arrow keys move focus (D-pad / steering wheel)', async ({ page }) => {
  await page.goto('./#/settings');
  await page.keyboard.press('ArrowDown');
  const first = await page.evaluate(() => document.activeElement?.tagName);
  expect(first).not.toBe('BODY');
  await page.keyboard.press('ArrowDown');
  const moved = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80));
  expect(moved).toBeTruthy();
});
