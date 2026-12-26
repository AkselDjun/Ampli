import { PRESETS } from './norms';
import { pn } from './format';
import { APP_MAX } from './limits';

export interface ParsedApp {
  name: string;
  w: number;
  n: number;
  tag: string;
  m?: number;
}

export interface ParseResult {
  apps: ParsedApp[];
  skipped: string[];
}

const COUNT_RE = /(?:^|\s)(?:[xх×*]\s*(\d{1,3})(?=\s|$)|(\d{1,3})\s*(?:шт\.?|штук[и]?)(?=\s|$)|(\d{1,3})\s*[xх×*]\s*(?=\d+(?:[.,]\d+)?\s*(?:к?вт|k?w)\s*$))/i;
const NUMBER = '(?<![\\p{L}\\d.,])(\\d{1,3}(?:[ \\u00a0]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)';
const WATTS_RE = new RegExp(NUMBER + '\\s*(квт|kw|вт|w)(?:\\s*\\/\\s*м)?(?![\\p{L}\\d])', 'iu');
const PLAIN_RE = new RegExp(NUMBER + '(?!\\s*(?:["″”%°]|(?:л|литр\\S*|м|см|мм|кг|дюйм\\S*|конфор\\S*|камер\\S*|а|ма|мм²)(?![\\p{L}\\d])))(?:\\s*\\/\\s*м)?(?![\\p{L}\\d.,])', 'giu');
const VOLTS_RE = /^(?:12|24|220|230|380|400)$/;

function powerOf(part: string): RegExpMatchArray | null {
  const exact = part.match(WATTS_RE);
  if (exact) return exact;
  const plain = [...part.matchAll(PLAIN_RE)].filter(m => !(VOLTS_RE.test(m[1]) && /^\s*[вv](?![\p{L}\d])/iu.test(part.slice(m.index + m[0].length))));
  return plain.reduce<RegExpMatchArray | null>((best, m) => (best && num(best[1]) >= num(m[1]) ? best : m), null);
}

const num = (s: string): number => pn(s.replace(/[ \u00a0]/g, ''), 0);
const METER_RE = /(\d+(?:[.,]\d+)?)\s*м(?![\p{L}\d])/iu;
const STRIP_RE = /лент/i;

export function parseApps(text: string): ParseResult {
  const apps: ParsedApp[] = [];
  const skipped: string[] = [];
  text.split(/[\n;]+|,(?!\d)/).forEach(raw => {
    let part = raw.trim();
    if (!part) return;
    let n = 1;
    let m: number | undefined;
    if (STRIP_RE.test(part)) {
      const mm = part.match(METER_RE);
      if (mm) {
        m = pn(mm[1], 0);
        part = (part.slice(0, mm.index) + ' ' + part.slice((mm.index ?? 0) + mm[0].length)).replace(/\s+/g, ' ').trim();
      }
    }
    const cm = part.match(COUNT_RE);
    if (cm) {
      n = Math.max(1, Math.min(APP_MAX.n, Number(cm[1] || cm[2] || cm[3])));
      part = (part.slice(0, cm.index) + ' ' + part.slice((cm.index ?? 0) + cm[0].length)).trim();
    }
    const pm = powerOf(part);
    let w = 0;
    let name = part;
    if (pm) {
      const v = num(pm[1]);
      const u = (pm[2] || '').toLowerCase();
      w = u === 'квт' || u === 'kw' ? v * 1000 : v;
      name = (part.slice(0, pm.index) + ' ' + part.slice((pm.index ?? 0) + pm[0].length)).replace(/[—–-]\s*$/, '').replace(/^\s*[—–-]/, '').replace(/\s+/g, ' ').trim();
    }
    let tag = 's';
    if (!(w > 0)) {
      const key = part.toLowerCase().replace(/\s+/g, ' ').trim();
      const pr = PRESETS.find(p => p[0].toLowerCase() === key);
      if (pr) {
        w = pr[1];
        name = pr[0];
        tag = pr[2];
      }
    }
    if (!name || !(w > 0)) {
      skipped.push(raw.trim());
      return;
    }
    const known = PRESETS.find(p => p[0].toLowerCase() === name.toLowerCase());
    if (known) tag = known[2];
    apps.push({ name: name.charAt(0).toUpperCase() + name.slice(1), w: m !== undefined ? Math.round(w * 10) / 10 : Math.round(w), n, tag, ...(m !== undefined && m > 0 ? { m } : {}) });
  });
  return { apps, skipped };
}
