import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json'
};
const TEXT = /^(text\/|application\/(javascript|manifest|json)|image\/svg)/;
const NEXT = 'Next';

export interface Release {
  url: string;
  release: () => void;
  block: (rx: RegExp | null) => void;
  missing: string[];
  close: () => Promise<void>;
}

interface Reply { status: number; type: string; body: Buffer }

const renamed = (text: string): string => text.replace(/([\w.-]+-[\w-]{8})\.(js|css)\b/g, `$1${NEXT}.$2`);

const nextWorker = (text: string): string => renamed(text)
  .replace(/(revision:\s*")([0-9a-f]{32})"/g, (_, a: string, h: string) => a + createHash('md5').update(h).digest('hex') + '"');

export const serveReleases = async (origin: string, nextDir?: string): Promise<Release> => {
  let next = false;
  let blocked: RegExp | null = null;
  const missing: string[] = [];
  const fromOrigin = async (path: string): Promise<Reply> => {
    const r = await fetch(new URL(path, origin));
    return { status: r.status, type: r.headers.get('content-type') ?? '', body: Buffer.from(await r.arrayBuffer()) };
  };
  const old = async (path: string): Promise<Reply> => {
    const r = await fromOrigin(path);
    const fellBack = /\.[a-z0-9]+$/i.test(path) && !path.endsWith('.html') && r.type.startsWith('text/html');
    return fellBack ? { ...r, status: 404 } : r;
  };
  const fresh = async (path: string): Promise<Reply> => {
    if (nextDir) {
      const file = join(nextDir, normalize(path.endsWith('/') ? path + 'index.html' : path));
      try {
        return { status: 200, type: TYPES[extname(file)] ?? 'application/octet-stream', body: await readFile(file) };
      } catch {
        return { status: 404, type: 'text/plain', body: Buffer.from('') };
      }
    }
    if (/^\/assets\/.+\.(js|css)$/.test(path) && !path.includes(NEXT + '.')) return { status: 404, type: 'text/plain', body: Buffer.from('') };
    const r = await old(path.replace(NEXT + '.', '.'));
    if (!TEXT.test(r.type)) return r;
    const text = r.body.toString('utf8');
    return { ...r, body: Buffer.from(path === '/sw.js' ? nextWorker(text) : renamed(text)) };
  };
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (blocked?.test(path)) {
      req.socket.destroy();
      return;
    }
    (next ? fresh(path) : old(path)).then(r => {
      if (r.status === 404) missing.push(path);
      res.writeHead(r.status, { 'content-type': r.type, 'cache-control': path.startsWith('/assets/') && r.status === 200 ? 'public, max-age=31536000, immutable' : 'no-cache' });
      res.end(r.body);
    }, () => {
      res.writeHead(502);
      res.end();
    });
  });
  await new Promise<void>(done => { server.listen(0, '127.0.0.1', done); });
  return {
    url: 'http://localhost:' + (server.address() as AddressInfo).port,
    release: () => { next = true; },
    block: rx => { blocked = rx; },
    missing,
    close: () => new Promise(done => { server.closeAllConnections(); server.close(() => done()); })
  };
};
