// Layout / input QA on car-sized screens. Profiles only change viewport, pixel
// ratio and touch support of the test browser (see src/lib/deviceProfiles.ts);
// the user agent is left untouched.
import { defineConfig } from '@playwright/test';
import { DEVICE_PROFILES } from './src/lib/deviceProfiles';

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.e2e\.ts$/,
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173/xpengmedia/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: DEVICE_PROFILES.map((p) => ({
    name: p.id,
    use: {
      browserName: 'chromium' as const,
      viewport: { width: Math.round(p.width / p.dpr), height: Math.round(p.height / p.dpr) },
      deviceScaleFactor: p.dpr,
      hasTouch: p.touch,
      isMobile: false,
    },
  })),
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/xpengmedia/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
