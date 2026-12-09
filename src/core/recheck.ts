import type { Project } from './types';
import { ruDate } from './acts';

export { RECHECK_MAX, normRecheck } from './acts';
export const RECHECK_SOON_DAYS = 60;
const DAY = 86_400_000;

export type RecheckState = 'none' | 'later' | 'soon' | 'due';

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function recheckBase(p: Pick<Project, 'acts' | 'proto'>): string {
  if (isDate(p.acts?.end)) return p.acts.end;
  if (isDate(p.proto?.date)) return p.proto.date;
  return '';
}

export function recheckDate(p: Pick<Project, 'acts' | 'proto'>): string {
  const years = p.acts?.recheck ?? 0;
  const base = recheckBase(p);
  if (!years || !base) return '';
  const y = Number(base.slice(0, 4)) + years;
  const m = Number(base.slice(5, 7));
  const d = Math.min(Number(base.slice(8, 10)), new Date(Date.UTC(y, m, 0)).getUTCDate());
  return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

const dayOf = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

const today = (now: number): number => {
  const t = new Date(now);
  return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
};

export function recheckState(p: Pick<Project, 'acts' | 'proto'>, now: number): RecheckState {
  const iso = recheckDate(p);
  if (!iso) return 'none';
  const left = Math.round((dayOf(iso) - today(now)) / DAY);
  if (left <= 0) return 'due';
  return left <= RECHECK_SOON_DAYS ? 'soon' : 'later';
}

export const recheckLabel = (p: Pick<Project, 'acts' | 'proto'>, now: number): string => {
  const st = recheckState(p, now);
  const d = ruDate(recheckDate(p));
  if (st === 'none') return '';
  if (st === 'due') return 'Пора проверить, срок ' + d;
  return (st === 'soon' ? 'Скоро проверка: ' : 'Проверка ') + d;
};

export const dueProjects = (list: Project[], now: number): Project[] => list.filter(p => !p.sample && (recheckState(p, now) === 'due' || recheckState(p, now) === 'soon'));

const icsText = (s: string): string => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1');

const fold = (line: string): string => {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 73) {
      out.push(cur);
      cur = ' ' + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
};

const ymdCompact = (ms: number): string => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

export function recheckIcs(p: Pick<Project, 'id' | 'name' | 'address' | 'author' | 'acts' | 'proto'>, now: number): string | null {
  const iso = recheckDate(p);
  if (!iso) return null;
  const start = dayOf(iso);
  const stamp = new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const where = p.address || p.name || '';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ampli//RU',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + icsText(p.id + '-recheck') + '@ampli',
    'DTSTAMP:' + stamp,
    'DTSTART;VALUE=DATE:' + ymdCompact(start),
    'DTEND;VALUE=DATE:' + ymdCompact(start + DAY),
    'SUMMARY:' + icsText('Проверка электрощита' + (where ? ': ' + where : '')),
    'DESCRIPTION:' + icsText('Повторная проверка щитка и замеры: петля фаза-нуль, изоляция, время отключения УЗО. Нажмите кнопку «Т» на УЗО и дифавтоматах.' + (p.author ? ' Исполнитель: ' + p.author + '.' : '')),
    ...(where ? ['LOCATION:' + icsText(where)] : []),
    'BEGIN:VALARM',
    'TRIGGER:-P14D',
    'ACTION:DISPLAY',
    'DESCRIPTION:' + icsText('Через две недели проверка электрощита'),
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function recheckMessage(p: Pick<Project, 'name' | 'address' | 'client' | 'author' | 'acts' | 'proto'>): string {
  const d = ruDate(recheckDate(p));
  const where = p.address || p.name || 'вашего объекта';
  return (p.client ? 'Здравствуйте, ' + p.client + '! ' : 'Здравствуйте! ') + 'Напоминаю о плановой проверке электрощита по адресу ' + where + (d ? ' (срок ' + d + ')' : '') + ': проверим УЗО и дифавтоматы, затяжку клемм и замерим изоляцию и петлю фаза-нуль. Когда вам удобно?' + (p.author ? ' ' + p.author : '');
}
