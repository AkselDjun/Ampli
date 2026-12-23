import type { Calc, Project } from './types';
import type { Profile } from './profile';
import { execTitle } from './profile';
import { CALL_SYM_TEXT } from './callout';
import { localDay, warrantyText } from './acts';
import { dfmt, plural } from './format';
import { unitQty } from './labor';
import { normProject } from './project';
import { protocolRows } from './protocol';
import { newerGuard, packJson, passNewer, slimProject, unpackJson } from './share';
import { emailErr } from './limits';
import { liveMark } from './live';
import { LOG_MAX, LOG_TEXT_MAX } from './worklog';

export { readPassHash } from './links';
export { passUrl } from './live';

export const PASS_MAX = 300_000;
export const CALL_NOTE_MAX = 300;

export interface HistoryItem {
  date: string;
  title: string;
  text?: string;
  own?: string;
}

export interface Master {
  name: string;
  phone: string;
  email: string;
}

export interface PassPage {
  p: Project;
  log: HistoryItem[];
  master: Master;
  at: number;
}

const TITLE_MAX = LOG_TEXT_MAX;
const TEXT_LONG = 1000;
const NAME_MAX = 120;
const CONTACT_MAX = 80;
const HISTORY_MAX = LOG_MAX * 2;
const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

const measured = (a: Calc): string => {
  const rows = protocolRows(a);
  const n = rows.filter(r => r.verdict !== 'none').length;
  const bad = rows.filter(r => r.verdict === 'bad').length;
  if (!n) return '';
  const head = plural(n, ['Измерена ', 'Измерено ', 'Измерено ']) + n + ' ' + plural(n, ['группа', 'группы', 'групп']) + ' из ' + rows.length;
  return head + (bad ? ', не соответствует нормам: ' + bad : plural(n, [', соответствует нормам', ', соответствуют нормам', ', соответствуют нормам']));
};

const item = (date: string, title: string, text = ''): HistoryItem => ({ date, title, ...(text ? { text } : {}) });

export function workHistory(p: Project, a: Calc): HistoryItem[] {
  const out: HistoryItem[] = (p.log ?? []).map(e => ({ date: e.date, title: e.text, own: e.id }));
  if (p.call?.date) out.push(item(p.call.date, 'Вызов: ' + low(CALL_SYM_TEXT[p.call.sym]), p.call.done?.trim()));
  if (p.acts?.end) out.push(item(p.acts.end, 'Монтаж закончен', p.acts.warranty ? 'Гарантия ' + warrantyText(p.acts.warranty) : ''));
  if (p.proto?.date && measured(a)) out.push(item(p.proto.date, 'Замеры в щитке', measured(a)));
  for (const o of p.orders ?? []) out.push(item(localDay(o.at), 'Изменения № ' + o.n, [...o.lines, ...o.extras.filter(e => e.name.trim()).map(e => e.name.trim() + ', ' + unitQty(e.qty, e.unit))].join('. ').slice(0, TEXT_LONG)));
  return out.map((x, i) => ({ x, i })).sort((q, w) => w.x.date.localeCompare(q.x.date) || q.i - w.i).map(({ x }) => x);
}

export const masterOf = (b: Profile): Master => ({ name: execTitle(b), phone: b.phone.trim(), email: b.email.trim() });

const passProject = (p: Project): Project => ({
  ...p,
  client: '',
  checks: undefined,
  work: undefined,
  old: undefined,
  opt: undefined,
  market: undefined,
  signs: undefined,
  proto: { date: p.proto?.date ?? '', device: '', by: '' }
});

export const passPage = (p: Project, a: Calc, b: Profile, at: number): PassPage => ({ p: passProject(p), log: workHistory(p, a).map(({ own, ...x }) => { void own; return x; }), master: masterOf(b), at });

export const packPass = (x: PassPage): string => packJson({ k: 'pass', p: slimProject(x.p), log: x.log, master: x.master, at: x.at });

export const passMark = (p: Project, a: Calc, b: Profile): string => liveMark(packPass(passPage({ ...p, updated: 1 }, a, b, 1)));

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function readHistory(v: unknown): HistoryItem[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, HISTORY_MAX).flatMap((x: Partial<Record<keyof HistoryItem, unknown>> | null) => {
    const title = text(x?.title, TITLE_MAX);
    return typeof x?.date === 'string' && DATE_RX.test(x.date) && title ? [item(x.date, title, text(x.text, TEXT_LONG))] : [];
  });
}

export function unpackPass(data: string): PassPage | null {
  try {
    const o = unpackJson(data) as Partial<Record<'k' | keyof PassPage, unknown>> | null;
    const p = o?.k === 'pass' ? normProject(newerGuard(o.p)) : null;
    if (!o || !p) return null;
    const m = (o.master && typeof o.master === 'object' ? o.master : {}) as Partial<Record<keyof Master, unknown>>;
    return {
      p: passProject(p),
      log: readHistory(o.log),
      master: { name: text(m.name, NAME_MAX), phone: text(m.phone, CONTACT_MAX), email: text(m.email, CONTACT_MAX) },
      at: typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0
    };
  } catch (e) {
    return passNewer(e);
  }
}

export type CallReason = 'trip' | 'dead' | 'check' | 'add' | 'other';

export const CALL_REASONS: { id: CallReason; label: string; text: string }[] = [
  { id: 'trip', label: 'Выключается автомат', text: 'выключается автомат или УЗО' },
  { id: 'dead', label: 'Нет света или розеток', text: 'нет света или не работают розетки' },
  { id: 'check', label: 'Плановая проверка', text: 'плановая проверка щитка' },
  { id: 'add', label: 'Добавить линию', text: 'нужно добавить линию или розетку' },
  { id: 'other', label: 'Другое', text: 'вопрос по щитку' }
];

const dot = (s: string): string => (/[.!?]$/.test(s) ? s : s + '.');

export function callText(x: PassPage, reason: CallReason, group: string, note: string): string {
  const why = CALL_REASONS.find(r => r.id === reason) ?? CALL_REASONS[0];
  const where = x.p.address.trim() ? 'Адрес: ' + x.p.address.trim() : 'Объект: ' + x.p.name;
  return [
    'Здравствуйте! Нужен электрик: ' + why.text + '.',
    group ? dot('Группа: ' + group) : '',
    note.trim() ? dot(note.trim().slice(0, CALL_NOTE_MAX)) : '',
    dot(where),
    x.at ? 'Паспорт щитка от ' + dfmt(x.at) + '.' : ''
  ].filter(Boolean).join(' ');
}

function dial(phone: string): string {
  if (/[^\d\s()+-]/.test(phone)) return '';
  const d = phone.replace(/[^\d+]/g, '');
  const by = /^(?:\+?375|80)?(\d{9})$/.exec(d);
  if (by) return '+375' + by[1];
  return /^\+\d{10,15}$/.test(d) ? d : '';
}

const link = (phone: string, make: (n: string) => string): string => {
  const n = dial(phone);
  return n && make(n);
};

export const telUrl = (phone: string): string => link(phone, n => 'tel:' + n);
export const smsUrl = (phone: string, msg: string): string => link(phone, n => 'sms:' + n + '?&body=' + encodeURIComponent(msg));
export const viberChat = (phone: string): string => link(phone, n => 'viber://chat?number=' + encodeURIComponent(n));
export const telegramChat = (phone: string, msg: string): string => link(phone, n => 'https://t.me/' + n + '?text=' + encodeURIComponent(msg));
export const mailUrl = (email: string, msg: string, subject = 'Вызов электрика'): string => (email.trim() && !emailErr(email) ? 'mailto:' + encodeURIComponent(email.trim()).replace('%40', '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(msg) : '');
