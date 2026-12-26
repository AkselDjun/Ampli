import { localDay } from '../core/acts';
import { plural } from '../core/format';
import { execTitle } from '../core/profile';
import { normLib } from './lib';
import type { Lib } from './lib';

export const MYDATA_KIND = 'mydata';

type Saved = Omit<Lib, 'usage'>;

export function libData(l: Lib): Saved {
  const { usage, ...rest } = l;
  void usage;
  return rest;
}

export function libFile(l: Lib, now = Date.now()): { name: string; text: string } {
  const data = { app: 'ampli', kind: MYDATA_KIND, version: 1, created: now, lib: libData(l) };
  return { name: 'ampli-moi-dannye-' + localDay(now) + '.json', text: JSON.stringify(data) };
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function readLibFile(o: unknown): Lib | null {
  const x = obj(o);
  if (!x || x.app !== 'ampli') return null;
  const src = x.kind === MYDATA_KIND ? obj(x.lib) : x.kind === 'backup' ? obj(x.mydata) : null;
  if (!src) return null;
  return { ...normLib(src), usage: {} };
}

export function libSummary(l: Lib): string {
  const n = (k: number, f: [string, string, string]) => (k ? k + ' ' + plural(k, f) : '');
  const parts = [
    execTitle(l.brand),
    n(Object.keys(l.prices).length, ['цена', 'цены', 'цен']),
    n(l.templates.length, ['шаблон', 'шаблона', 'шаблонов']),
    n(l.shops.length, ['магазин', 'магазина', 'магазинов'])
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'пустой профиль';
}

export const libEmpty = (l: Lib): boolean => !execTitle(l.brand) && !Object.keys(l.prices).length && !Object.keys(l.labor).length && !l.templates.length && !l.shops.length;
