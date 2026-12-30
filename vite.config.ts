import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import babel from '@rolldown/plugin-babel';
import { VitePWA } from 'vite-plugin-pwa';
import { PWA_ENABLED } from './src/core/flags';
import pkg from './package.json' with { type: 'json' };

const preset = reactCompilerPreset();
const compiler = { ...preset, rolldown: { ...preset.rolldown, applyToEnvironmentHook: undefined } };

const STATS_ID = process.env.VITE_STATS_ID ?? '';
if (STATS_ID && !/^G-[A-Z0-9]+$/.test(STATS_ID)) throw new Error('VITE_STATS_ID must look like G-XXXXXXXXXX');

const SITE_URL = (process.env.VITE_SITE_URL ?? '').trim().replace(/\/+$/, '');
if (SITE_URL && !/^https:\/\/[^/\s]+(\/[^\s]*)?$/.test(SITE_URL)) throw new Error('VITE_SITE_URL must look like https://example.com');
process.env.VITE_SITE_URL = SITE_URL;

const AUTH_KEY = (process.env.VITE_FIREBASE_API_KEY ?? '').trim();
const AUTH_DOMAIN = (process.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim();
if (!AUTH_KEY !== !AUTH_DOMAIN) throw new Error('Set both VITE_FIREBASE_API_KEY and VITE_FIREBASE_AUTH_DOMAIN or neither');
if (AUTH_KEY && !/^[\w-]+$/.test(AUTH_KEY)) throw new Error('VITE_FIREBASE_API_KEY has unexpected characters');
if (AUTH_DOMAIN && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(AUTH_DOMAIN)) throw new Error('VITE_FIREBASE_AUTH_DOMAIN must look like project.firebaseapp.com');
process.env.VITE_FIREBASE_API_KEY = AUTH_KEY;
process.env.VITE_FIREBASE_AUTH_DOMAIN = AUTH_DOMAIN;

const canonical = (): Plugin => ({
  name: 'ampli-canonical',
  transformIndexHtml: { order: 'pre', handler: html => (SITE_URL ? html : html.replace(/<link rel="canonical"[^>]*>\n?/, '')) }
});

const sha = (s: string): string => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'";

const csp = (): Plugin => ({
  name: 'ampli-csp',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      const google = ctx.path.endsWith('/stats.html');
      const account = ctx.path.endsWith('/account.html');
      const cloud = ctx.path.endsWith('/sync.html');
      const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => sha(m[1]));
      const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => sha(m[1]));
      const policy = [
        "default-src 'self'",
        ["script-src 'self'", ...scripts, ...(google ? ['https://www.googletagmanager.com'] : []), ...(account ? ['https://apis.google.com'] : [])].join(' '),
        ["style-src 'self'", ...styles].join(' '),
        "img-src 'self' data: blob:" + (google ? ' https://www.googletagmanager.com https://*.google-analytics.com' : ''),
        "font-src 'self'",
        "connect-src 'self'" + (google ? ' https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com' : '') + (account || cloud ? ' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com' : ''),
        ...(account ? ['frame-src https://' + AUTH_DOMAIN] : []),
        "worker-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'"
      ].join('; ');
      return html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="' + policy + '">');
    }
  }
});

const need = createRequire(import.meta.url);
const pkgDir = (name: string): string => dirname(need.resolve(name + '/package.json'));
const ORT = join(process.cwd(), 'node_modules/onnxruntime-web/dist');
const PLAN_NET = join(process.cwd(), 'assets/plan.onnx');
const PANEL_NETS = process.env.VITE_PANEL_READ === '1' ? ['panel-find.onnx', 'panel-read.onnx'] : [];
const VOICE_DIR = join(process.cwd(), '.voice-net');
const VOICE_NETS = process.env.VITE_VOICE === '1' ? ['voice-sound.onnx', 'voice-past.onnx', 'voice-next.onnx', 'voice-signs.txt'] : [];
const PACKED: Record<string, string> = { 'ort.wasm.gz': join(ORT, 'ort-wasm-simd-threaded.wasm'), 'plan.onnx.gz': PLAN_NET, ...Object.fromEntries(PANEL_NETS.map(f => [f + '.gz', join(process.cwd(), 'assets', f)])), ...Object.fromEntries(VOICE_NETS.map(f => [f + '.gz', join(VOICE_DIR, f)])) };
const gz = new Map<string, Buffer>();
const packed = (file: string): Buffer => {
  const got = gz.get(file) ?? gzipSync(readFileSync(file), { level: 9 });
  gz.set(file, got);
  return got;
};

const OCR: Record<string, string> = {
  'worker.min.js': join(pkgDir('tesseract.js'), 'dist/worker.min.js'),
  ...Object.fromEntries(['', 'simd-', 'relaxedsimd-'].map(v => ['tesseract-core-' + v + 'lstm.wasm.js', join(pkgDir('tesseract.js-core'), 'tesseract-core-' + v + 'lstm.wasm.js')])),
  'pdf.min.mjs': join(pkgDir('pdfjs-dist'), 'legacy/build/pdf.min.mjs'),
  'pdf.worker.min.mjs': join(pkgDir('pdfjs-dist'), 'legacy/build/pdf.worker.min.mjs'),
  ...Object.fromEntries(['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm'].map(f => [f, join(pkgDir('pdfjs-dist'), 'wasm', f)])),
  ...Object.fromEntries(['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs'].map(f => [f, join(ORT, f)])),
  'rus.traineddata.gz': join(pkgDir('@tesseract.js-data/rus'), '4.0.0_best_int/rus.traineddata.gz')
};

const OCR_VERSION = ['tesseract.js', 'pdfjs-dist', 'onnxruntime-web'].map(n => (JSON.parse(readFileSync(join(process.cwd(), 'node_modules', n, 'package.json'), 'utf8')) as { version: string }).version).join('-');
const nets = [PLAN_NET, ...PANEL_NETS.map(f => join(process.cwd(), 'assets', f)), ...VOICE_NETS.map(f => join(VOICE_DIR, f))];
const OCR_CACHE = 'workbox-ocr-' + OCR_VERSION + '-' + nets.reduce((sum, f) => sum.update(readFileSync(f)), createHash('sha256')).digest('hex').slice(0, 8);

const ocrAssets = (): Plugin => {
  const serve = (server: { middlewares: { use: (fn: (req: { url?: string }, res: { setHeader: (k: string, v: string) => void }, next: () => void) => void) => void } }) => {
    server.middlewares.use((req, res, next) => {
      const m = (req.url ?? '').split('?')[0].match(/\/ocr\/([^/]+)$/);
      if (m && PACKED[m[1]]) {
        res.setHeader('Content-Type', 'application/octet-stream');
        (res as unknown as { end: (b: Buffer) => void }).end(packed(PACKED[m[1]]));
        return;
      }
      const file = m ? OCR[m[1]] : undefined;
      if (!file) return next();
      res.setHeader('Content-Type', /\.m?js$/.test(file) ? 'text/javascript' : file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
      createReadStream(file).pipe(res as unknown as NodeJS.WritableStream);
    });
  };
  return {
    name: 'ampli-ocr-assets',
    configureServer: serve,
    configurePreviewServer: serve,
    generateBundle() {
      for (const [name, file] of Object.entries(OCR)) this.emitFile({ type: 'asset', fileName: 'ocr/' + name, source: readFileSync(file) });
      for (const [name, file] of Object.entries(PACKED)) this.emitFile({ type: 'asset', fileName: 'ocr/' + name, source: packed(file) });
    }
  };
};

const up = (path: string): string => '../'.repeat(path.split('/').filter(Boolean).length - 1) || './';

const nestedManifest = (): Plugin => ({
  name: 'ampli-nested-manifest',
  enforce: 'post',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html, ctx) => html.replace('href="./manifest.webmanifest"', 'href="' + up(ctx.path) + 'manifest.webmanifest"') }
});

const preloadFont = (match: RegExp): Plugin => ({
  name: 'ampli-preload-font',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      const font = Object.keys(ctx.bundle ?? {}).find(f => match.test(f));
      if (!font || /\/(stats|sync)\.html$/.test(ctx.path)) return html;
      return html.replace('</title>', '</title>\n<link rel="preload" href="' + up(ctx.path) + font + '" as="font" type="font/woff2" crossorigin>');
    }
  }
});

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __OCR_CACHE__: JSON.stringify(OCR_CACHE) },
  css: { transformer: 'lightningcss', lightningcss: { drafts: { customMedia: true } } },
  build: {
    rolldownOptions: {
      input: {
        main: 'index.html',
        ...(STATS_ID ? { stats: 'stats.html' } : {}),
        ...(AUTH_KEY ? { account: 'account.html', privacy: 'privacy.html', sync: 'sync.html' } : {}),
        ...Object.fromEntries(['index', 'cable', 'drop', 'loop', 'power', 'leak', 'wire'].map(n => ['calc-' + n, 'calc/' + n + '.html']))
      },
      output: {
        codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }, { name: 'base', test: /src[\\/](ui[\\/]account|core[\\/](zonelist|norms|format|ids|weak|floor|protection|templates|oldwire|limits|traces|stage|project|crypto|market|links))\.ts$/ }] }
      }
    }
  },
  plugins: [
    canonical(),
    csp(),
    ocrAssets(),
    react(),
    preloadFont(/ampli-sans-wght-[^/]*\.woff2$/),
    preloadFont(/ampli-mono-400-[^/]*\.woff2$/),
    preloadFont(/ampli-mono-600-[^/]*\.woff2$/),
    babel({ presets: [compiler] }),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      selfDestroying: !PWA_ENABLED,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: PWA_ENABLED && {
        id: './',
        name: 'Ampli: расчёт электрощитка квартиры',
        short_name: 'Ampli',
        description: 'Нагрузки, автоматы, кабели и щиток квартиры по нормам Беларуси. Работает без интернета.',
        lang: 'ru',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#EDF0F3',
        theme_color: '#FFFFFF',
        categories: ['utilities', 'productivity'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,ttf}'],
        globIgnores: ['ocr/**'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/calc\//, /\/__\//, /\/(account|privacy|sync)(\.html)?$/],
        runtimeCaching: [{
          urlPattern: /\/ocr\/[^/]+$/,
          handler: 'CacheFirst',
          options: { cacheName: OCR_CACHE, cacheableResponse: { statuses: [200] } }
        }, {
          urlPattern: /\/prices\/shops\.json$/,
          handler: 'NetworkFirst',
          options: { cacheName: 'shop-prices', networkTimeoutSeconds: 5, cacheableResponse: { statuses: [200] } }
        }],
        cleanupOutdatedCaches: true
      }
    }),
    nestedManifest()
  ],
  test: {
    environment: 'happy-dom',
    projects: [
      { extends: true, test: { name: 'shared', include: ['src/**/*.test.{ts,tsx}'], exclude: ['src/test/isolated/**'], isolate: false } },
      { extends: true, test: { name: 'isolated', include: ['src/test/isolated/**/*.test.{ts,tsx}'] } }
    ],
    pool: 'threads',
    setupFiles: ['./src/test/setup.ts'],
    css: { include: [/\.css\?raw/] },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/vite-env.d.ts'],
      reporter: ['text', 'text-summary', 'html'],
      thresholds: { statements: 85, branches: 85, functions: 85, lines: 85 }
    }
  }
});
