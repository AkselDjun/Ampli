import { defineConfig, devices } from '@playwright/test';
import { known } from './e2e/state';

const servers = {
  app: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 180000,
    env: { VITE_STATS_ID: '', VITE_FIREBASE_API_KEY: '', VITE_FIREBASE_AUTH_DOMAIN: '' }
  },
  stats: {
    command: 'npx vite build --outDir dist-stats && npx vite preview --outDir dist-stats --port 4174 --strictPort --bypass-lock',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
    timeout: 180000,
    env: { VITE_STATS_ID: 'G-TEST000000', VITE_FIREBASE_API_KEY: 'test-key', VITE_FIREBASE_AUTH_DOMAIN: 'demo-ampli.firebaseapp.com' }
  }
};

const only = process.env.E2E_SERVER as keyof typeof servers | undefined;
if (only && !servers[only]) throw new Error('E2E_SERVER must be app or stats');

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
    serviceWorkers: 'block',
    storageState: known(),
    launchOptions: { env: { ...process.env, LC_ALL: 'C.UTF-8' }, ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}) }
  },
  projects: [
    { name: 'phone', testIgnore: /(perf|stats|account)\.spec/, use: { ...devices['Pixel 7'] } },
    { name: 'desktop', testIgnore: /(perf|stats|account)\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 860 } } },
    { name: 'perf', testMatch: /perf\.spec/, fullyParallel: false, use: { ...devices['Pixel 7'] } },
    { name: 'stats', testMatch: /(stats|account)\.spec/, use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4174/' } },
    ...(process.env.CI || process.env.PW_WEBKIT ? [{
      name: 'safari',
      testMatch: /account\.spec/,
      grep: /регистрация, данные из аккаунта|на втором устройстве|короткая ссылка/,
      use: { ...devices['iPhone 15'], baseURL: 'http://localhost:4174/', launchOptions: { env: { ...process.env, LC_ALL: 'C.UTF-8' }, ...(process.env.PW_WEBKIT ? { executablePath: process.env.PW_WEBKIT } : {}) } }
    }] : [])
  ],
  webServer: only ? servers[only] : Object.values(servers)
});
