import type { Project } from './types';
import type { IcsEvent } from './ics';
import { ruDate } from './acts';
import { dayOf, icsFile } from './ics';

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

export function recheckEvent(p: Pick<Project, 'id' | 'name' | 'address' | 'author' | 'acts' | 'proto'>): IcsEvent | null {
  const day = recheckDate(p);
  if (!day) return null;
  const where = p.address || p.name || '';
  return {
    uid: p.id + '-recheck',
    day,
    title: 'Проверка электрощита' + (where ? ': ' + where : ''),
    where,
    note: 'Повторная проверка щитка и замеры: петля фаза-нуль, изоляция, время отключения УЗО. Нажмите кнопку «Т» на УЗО и дифавтоматах.' + (p.author ? ' Исполнитель: ' + p.author + '.' : ''),
    alarm: '-P14D',
    alarmText: 'Через две недели проверка электрощита'
  };
}

export function recheckIcs(p: Pick<Project, 'id' | 'name' | 'address' | 'author' | 'acts' | 'proto'>, now: number): string | null {
  const e = recheckEvent(p);
  return e && icsFile([e], now);
}

export function recheckMessage(p: Pick<Project, 'name' | 'address' | 'client' | 'author' | 'acts' | 'proto'>): string {
  const d = ruDate(recheckDate(p));
  const where = p.address || p.name || 'вашего объекта';
  return (p.client ? 'Здравствуйте, ' + p.client + '! ' : 'Здравствуйте! ') + 'Напоминаю о плановой проверке электрощита по адресу ' + where + (d ? ' (срок ' + d + ')' : '') + ': проверим УЗО и дифавтоматы, затяжку клемм и замерим изоляцию и петлю фаза-нуль. Когда вам удобно?' + (p.author ? ' ' + p.author : '');
}
