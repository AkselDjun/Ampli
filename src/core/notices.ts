import type { Calc, Project } from './types';
import type { Visit } from './visits';
import type { Profile } from './profile';
import { calcAll } from './calc';
import { allRows, numbered } from './boards';
import { todoList } from './todo';
import { changedIds, removedSince } from './sent';
import { baseTotal, changeList, ordersAfter, sumMoved } from './changes';
import { protocolRows } from './protocol';
import { nextCheck, progress } from './checklist';
import { docsGaps } from './ready';
import { oldStarted } from './oldwire';
import { liveOpen } from './live';
import { partHints } from './parthints';
import { isTouched, lineName } from './partcheck';
import { partSteps, stepLeft } from './partsteps';
import { dayWord, placeOf, projName, visitTitle } from './schedule';
import { dayOf } from './ics';
import { localDay, ruDate } from './acts';
import { STAGES, deliveredAt, stageOf } from './stage';
import { isArchived } from './projlist';
import { fmt, plural } from './format';

export const NOTICE_TYPES = ['danger', 'date', 'mine', 'ready', 'stale', 'old'] as const;
export type NoticeType = typeof NOTICE_TYPES[number];

export type PartPlace = 'work' | 'panel' | 'plan' | 'steps' | 'report';

export type Place =
  | { k: 'group'; id: string }
  | { k: 'net' }
  | { k: 'old' }
  | { k: 'changes' }
  | { k: 'link' }
  | { k: 'shop' }
  | { k: 'walk' }
  | { k: 'build' }
  | { k: 'check'; id: string }
  | { k: 'docs'; at?: 'dates' | 'signs' }
  | { k: 'meas'; id?: string; focus?: 'pDate' | 'pDev' }
  | { k: 'room'; zone: string }
  | { k: 'date'; id: string }
  | { k: 'part'; tab: PartPlace; line?: string; zone?: string };

export interface NoticeItem {
  id: string;
  title: string;
  text: string;
  place: Place;
}

export interface Notice {
  key: string;
  type: NoticeType;
  level: 'crit' | 'high';
  project: string;
  name: string;
  title: string;
  text: string;
  parts: string[];
  items: NoticeItem[];
  place: Place;
  act: string;
  day?: string;
  at?: number;
  late?: true;
  visit?: Visit;
  quiet?: true;
  after?: number;
}

export interface NoticeCtx {
  brand: Profile;
  pack: readonly string[];
  total?: (p: Project, a: Calc) => number;
  linkSame?: (p: Project) => boolean;
}

export const STALE_WAIT_MS = 600_000;

const DAY = 86_400_000;
const DONE = STAGES.length - 1;
const WORK = 2;
const ACCEPT = 3;
const BAD_W: [string, string, string] = ['нарушение', 'нарушения', 'нарушений'];
const GROUPS_OF: [string, string, string] = ['группы', 'групп', 'групп'];

const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const shape = (s: string): string => s.replace(/[\d.,]+/g, '#').slice(0, 48);

type Base = Pick<Notice, 'project' | 'name'>;
const baseOf = (p: Project): Base => ({ project: p.id, name: projName(p) });

const calcOf = (p: Project, now: number): Calc => calcAll(p.lines, p.cfg, { weak: p.weak, floor: p.floor, at: deliveredAt(p, now) });

const boardPlace = (a: Calc, title: string): Place => {
  const sub = a.subs?.find(s => title.includes('«' + s.a.c.sub?.name + '»'));
  return sub ? { k: 'group', id: sub.l.id } : { k: 'net' };
};

function dangerItems(p: Project, a: Calc): NoticeItem[] {
  if (p.part) {
    return partHints(p.part).filter(h => h.k === 'bad').map(h => ({
      id: h.id, title: h.where, text: h.title + (h.text ? '. ' + h.text : ''),
      place: h.line ? { k: 'part', tab: 'work', line: h.line } : { k: 'part', tab: 'panel' }
    }));
  }
  return todoList(a).filter(x => x.k === 'bad').map(x => {
    const id = x.groups[0];
    return { id: (id ?? 'net') + ':' + shape(x.text), title: id ? 'Группа ' + x.title : x.title, text: x.text, place: id ? { k: 'group', id } : boardPlace(a, x.title) };
  });
}

const OPEN: Partial<Record<Place['k'], string>> = {
  group: 'Открыть группу', net: 'Параметры сети', old: 'Обследовать', changes: 'Открыть изменения', link: 'Обновить ссылку', shop: 'Где купить', walk: 'Черновой обход', build: 'Сборка щитка', check: 'Открыть чек-лист', docs: 'Открыть документы', meas: 'Открыть замеры', room: 'Открыть помещение', date: 'Открыть дату'
};
const PART_OPEN: Record<PartPlace, string> = { work: 'Открыть работы', panel: 'Открыть щиток', plan: 'Открыть материалы', steps: 'Порядок работ', report: 'Открыть отчёт' };

const actOf = (x: Place): string => (x.k === 'part' ? (x.line ? 'Открыть линию' : x.zone ? 'Открыть помещение' : PART_OPEN[x.tab]) : OPEN[x.k] ?? 'Открыть');

function danger(p: Project, a: Calc): Notice[] {
  const items = dangerItems(p, a);
  if (!items.length) return [];
  const [first] = items;
  return [{
    ...baseOf(p), key: 'danger:' + p.id, type: 'danger', level: 'crit',
    title: items.length === 1 ? 'Нарушение' : items.length + ' ' + plural(items.length, BAD_W),
    text: first.title + ': ' + low(first.text), parts: [...new Set(items.map(x => x.id))].sort(), items, place: first.place, act: actOf(first.place),
    ...(stageOf(p) === 0 ? { quiet: true as const } : {})
  }];
}

function visitPlace(p: Project, v: Visit): Place {
  const own: Place = { k: 'date', id: v.id };
  if (p.part) {
    if (v.kind === 'own') {
      if (v.line && p.part.lines.some(l => l.id === v.line)) return { k: 'part', tab: 'work', line: v.line };
      const zone = v.zone?.toLowerCase();
      return zone && p.part.rooms.some(r => r.name.toLowerCase() === zone) ? { k: 'part', tab: 'work', zone: v.zone } : own;
    }
    const tab: Record<Exclude<Visit['kind'], 'own'>, PartPlace> = { measure: 'work', buy: 'plan', rough: 'steps', panel: 'panel', handover: 'report' };
    return { k: 'part', tab: tab[v.kind] };
  }
  switch (v.kind) {
    case 'buy': return { k: 'shop' };
    case 'rough': return { k: 'walk' };
    case 'panel': return { k: 'build' };
    case 'handover': return { k: 'docs' };
    case 'measure': return stageOf(p) >= WORK ? { k: 'meas' } : own;
    default: {
      if (v.line && p.lines.some(l => l.id === v.line)) return { k: 'group', id: v.line };
      const zone = v.zone?.trim().toLowerCase();
      return zone && p.lines.some(l => (l.zone ?? '').trim().toLowerCase() === zone) ? { k: 'room', zone: v.zone as string } : own;
    }
  }
}

const startOf = (v: Visit): number | undefined => (v.time ? new Date(Number(v.day.slice(0, 4)), Number(v.day.slice(5, 7)) - 1, Number(v.day.slice(8, 10)), Number(v.time.slice(0, 2)), Number(v.time.slice(3))).getTime() : undefined);

const isNear = (v: Visit, now: number): boolean => !v.done && dayOf(v.day) - dayOf(localDay(now)) <= DAY;

function dates(p: Project, now: number): Notice[] {
  if (stageOf(p) >= DONE) return [];
  const today = localDay(now);
  return (p.visits ?? []).filter(v => isNear(v, now)).sort((x, y) => x.day.localeCompare(y.day) || (x.time ?? '').localeCompare(y.time ?? '')).map(v => {
    const late = v.day < today;
    const name = visitTitle(v);
    const when = dayWord(v.day, now) + (v.time ? ' в ' + v.time : '');
    const place = visitPlace(p, v);
    const own = v.kind === 'own';
    const at = startOf(v);
    const extra = [placeOf(p, v), v.note ?? ''].filter(Boolean).join('. ');
    return {
      ...baseOf(p), key: (own ? 'mine:' : 'date:') + p.id + ':' + v.id + ':' + v.day, type: own ? 'mine' : 'date', level: 'high',
      title: own ? name : late ? 'Просрочено: ' + low(name) + ', ' + ruDate(v.day) : when + ' ' + low(name),
      text: own ? [late ? 'Просрочено, ' + ruDate(v.day) : when, extra].filter(Boolean).join(', ') : [v.note, p.address].filter(Boolean).join('. '),
      parts: [v.day + (v.time ?? '')], items: [], place, act: actOf(place), day: v.day, visit: v,
      ...(at !== undefined ? { at } : {}), ...(late ? { late: true as const } : {})
    };
  });
}

const money = (n: number): string => fmt(n, Number.isInteger(n) ? 0 : 2) + ' BYN';

function stale(p: Project, a: Calc, ctx: NoticeCtx, now: number): Notice[] {
  const stage = stageOf(p);
  if (p.part || !p.sent || stage < 1 || stage >= DONE) return [];
  const rows = allRows(a);
  const groups = [...changedIds(p.sent, rows)];
  const gone = removedSince(p.sent, rows);
  const all = changeList(p.sent, rows, { c: a.c, work: p.work });
  const extras = p.extras?.length ?? 0;
  const base = baseTotal(p);
  const total = ctx.total?.(p, a);
  const sum = total !== undefined && sumMoved(base, total);
  const live = liveOpen(p.live, now) ? p.live : undefined;
  const same = live && ctx.linkSame ? ctx.linkSame(p) : undefined;
  const changed = all.length > 0 || extras > 0 || sum;
  if (same === true) return [];
  const late = !changed && live && same === false && ordersAfter(p.deal, p.orders ?? []).some(o => o.at > live.at);
  if (!changed && !late) return [];
  const n = groups.length + gone.length;
  const text = [
    n ? (n === 1 ? 'Изменилась 1 группа.' : 'Изменились ' + n + ' ' + plural(n, ['группа', 'группы', 'групп']) + '.') : '',
    !n && all.length ? 'Изменились настройки щитка или количество работ.' : '',
    extras ? 'Дополнительные работы не записаны.' : '',
    sum && base !== null ? 'Сумма была ' + money(base) + ', стала ' + money(total) + '.' : '',
    same === false ? 'Заказчик по ссылке видит прежнюю смету.' : ''
  ].filter(Boolean).join(' ');
  const place: Place = late ? { k: 'link' } : { k: 'changes' };
  return [{
    ...baseOf(p), key: 'stale:' + p.id, type: 'stale', level: 'high', title: late ? 'Ссылка на смету устарела' : 'Смета устарела', text,
    parts: [late ? 'link' : 'changes'], items: [], place, act: actOf(place), after: p.updated + STALE_WAIT_MS
  }];
}

function readyItems(p: Project, a: Calc, ctx: NoticeCtx, now: number): NoticeItem[] {
  const it = (id: string, title: string, place: Place): NoticeItem => ({ id, title, text: '', place });
  if (p.part) {
    const left = stepLeft(p.part, partSteps(p.part)).length;
    return left ? [it('steps', left + ' ' + plural(left, ['шаг', 'шага', 'шагов']) + ' работ', { k: 'part', tab: 'steps' })] : [];
  }
  if (!p.lines.length) return [];
  const out: NoticeItem[] = [];
  const blank = protocolRows(a).filter(r => r.verdict === 'none');
  if (blank.length) out.push(it('meas', 'замеры ' + blank.length + ' ' + plural(blank.length, GROUPS_OF), { k: 'meas', id: numbered(a).find(n => n.doc === blank[0].no)?.x.l.id }));
  const pr = progress(p.checks, p.cfg.supply === 3);
  const left = pr.total - pr.done;
  const next = nextCheck(p.checks, p.cfg.supply === 3);
  if (left && next) out.push(it('check', left + ' ' + plural(left, ['пункт', 'пункта', 'пунктов']) + ' чек-листа', { k: 'check', id: next.id }));
  const gaps = new Set(docsGaps(p, a, ctx.brand, ctx.pack, now).map(g => g.id));
  if (gaps.has('pdate') || gaps.has('pdbad')) out.push(it('pdate', 'дата замеров', { k: 'meas', focus: 'pDate' }));
  if (gaps.has('pdev') || gaps.has('pver')) out.push(it('pdev', gaps.has('pver') ? 'поверка прибора' : 'прибор в протоколе', { k: 'meas', focus: 'pDev' }));
  if (gaps.has('dates') || gaps.has('dbad')) out.push(it('dates', 'даты работ', { k: 'docs', at: 'dates' }));
  if (gaps.has('sclient')) out.push(it('sclient', 'подпись заказчика', { k: 'docs', at: 'signs' }));
  if (gaps.has('smaster')) out.push(it('smaster', 'ваша подпись', { k: 'docs', at: 'signs' }));
  return out;
}

function ready(p: Project, a: Calc, ctx: NoticeCtx, now: number): Notice[] {
  const stage = stageOf(p);
  if (stage >= DONE) return [];
  const visit = (p.visits ?? []).filter(v => v.kind === 'handover' && isNear(v, now)).sort((x, y) => x.day.localeCompare(y.day))[0];
  if (stage !== ACCEPT && !visit) return [];
  const items = readyItems(p, a, ctx, now);
  if (!items.length) return [];
  const late = !!visit && visit.day < localDay(now);
  const at = visit && startOf(visit);
  return [{
    ...baseOf(p), key: 'ready:' + p.id, type: 'ready', level: 'high',
    title: !visit ? 'Не готово к сдаче' : late ? 'Сдача просрочена: ' + ruDate(visit.day) : 'Сдача ' + low(dayWord(visit.day, now)) + (visit.time ? ' в ' + visit.time : ''),
    text: 'Осталось: ' + items.map(x => x.title).join(', ') + '.', parts: items.map(x => x.id),
    items: items.map(x => ({ ...x, title: cap(x.title) })), place: items[0].place, act: actOf(items[0].place),
    ...(visit ? { visit, day: visit.day } : {}), ...(at !== undefined ? { at } : {}), ...(late ? { late: true as const } : {})
  }];
}

function old(p: Project, a: Calc): Notice[] {
  const stage = stageOf(p);
  if (stage >= DONE) return [];
  const { part } = p;
  const items: NoticeItem[] = part
    ? stage < WORK && !Object.keys(part.done ?? {}).length ? [] : part.lines.filter(l => l.act === 'keep' && l.sure === 'no' && isTouched(part, l)).map(l => ({ id: l.id, title: lineName(l), text: 'Линия не осмотрена', place: { k: 'part', tab: 'work', line: l.id } }))
    : stage < WORK || oldStarted(p.old) ? [] : numbered(a).filter(n => !n.x.r.empty && n.x.l.have?.includes('cab')).map(n => ({ id: n.x.l.id, title: 'Группа ' + n.no + ' · ' + (n.x.l.name.trim() || 'Без названия'), text: 'Кабель уже проложен', place: { k: 'old' } }));
  if (!items.length) return [];
  const n = items.length;
  return [{
    ...baseOf(p), key: 'old:' + p.id, type: 'old', level: 'high', title: 'Старая проводка не проверена',
    text: part ? 'Подключаемся к ' + n + ' ' + plural(n, ['линии', 'линиям', 'линиям']) + ' без осмотра.' : 'Старый кабель ' + n + ' ' + plural(n, GROUPS_OF) + '.',
    parts: items.map(x => x.id).sort(), items: part ? items : [], place: items[0].place, act: actOf(items[0].place)
  }];
}

interface Made { day: string; ctx: NoticeCtx; open: boolean; list: Notice[] }
const MADE = new WeakMap<Project, Made>();

function made(p: Project, ctx: NoticeCtx, now: number): Notice[] {
  const day = localDay(now);
  const open = liveOpen(p.live, now);
  const hit = MADE.get(p);
  if (hit && hit.day === day && hit.ctx === ctx && hit.open === open) return hit.list;
  const a = calcOf(p, now);
  const list = [...danger(p, a), ...dates(p, now), ...ready(p, a, ctx, now), ...stale(p, a, ctx, now), ...old(p, a)];
  MADE.set(p, { day, ctx, open, list });
  return list;
}

export const canMute = (t: NoticeType): boolean => t !== 'danger';

function pick(p: Project, ctx: NoticeCtx, now: number, off: readonly NoticeType[]): Notice[] {
  const mine = made(p, ctx, now).filter(n => !canMute(n.type) || !off.includes(n.type));
  const twin = mine.find(n => n.type === 'ready')?.visit?.id;
  return twin ? mine.filter(n => n.type !== 'date' || n.visit?.id !== twin) : mine;
}

export const demoNotices = (p: Project, ctx: NoticeCtx, now: number, off: readonly NoticeType[] = []): Notice[] => (p.demo && !isArchived(p) ? pick(p, ctx, now, off) : []);

export function noticesOf(list: readonly Project[], ctx: NoticeCtx, now: number, off: readonly NoticeType[] = []): Notice[] {
  return list.filter(p => !p.sample && !isArchived(p)).flatMap(p => pick(p, ctx, now, off));
}
