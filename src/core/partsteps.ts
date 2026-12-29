import type { Part, PartLine, PartPoint } from './partdata';
import { PART_MAX } from './partdata';
import { cableName } from './protection';
import { fs, plural, plusTenth } from './format';
import { CALL_STEPS } from './callout';
import { devOf, inputDev, lenOf, lineName, newResult, panelAfter, pointsOf } from './partcheck';
import { panelSlots } from './partpanel';
import type { PanelSlot } from './partpanel';
import { NO_ROOM } from './partedit';
import { partRuns, slotName } from './partcost';
import type { PhotoTag } from './types';
import { nid } from './ids';

export type StepK = 'shoot' | 'find' | 'cut' | 'off' | 'route' | 'hide' | 'put' | 'board' | 'meas' | 'on' | 'last' | 'todo';

export interface PartStep {
  id: string;
  k: StepK;
  title: string;
  text: string;
  list: string[];
  warn?: string;
  lines: string[];
  slots: string[];
  points: string[];
  zone?: string;
  dead: 'none' | 'all' | string[];
  shot?: PhotoTag;
}

const NOUN: Record<PartPoint['k'], [string, string, string]> = { s: ['розетка', 'розетки', 'розеток'], w: ['выключатель', 'выключателя', 'выключателей'], l: ['светильник', 'светильника', 'светильников'], o: ['вывод под прибор', 'вывода под приборы', 'выводов под приборы'] };
const VERB = { off: 'Снять', swap: 'Заменить', move: 'Перенести', new: 'Поставить', keep: '' } as const;
const LIVE_TOP = 'Верхние зажимы вводного автомата и кабель до него остаются под напряжением.';
const NO_INPUT = 'Вводной автомат меняют, только когда напряжение снято до него: договоритесь об отключении с энергоснабжающей организацией.';
const PROVE = ['Повесьте табличку «Не включать! Работают люди»', 'Проверьте указатель там, где напряжение точно есть', 'Проверьте каждую точку: фаза и ноль, фаза и PE, ноль и PE, не меньше 5 секунд'];
const HEAT_STEPS = ['Отключите линию и проверьте указателем, что напряжения нет.', 'Откройте розетки, выключатели и коробки, где пахнет или виден нагрев.', 'Осмотрите жилы и винты: потемневший участок отрежьте, соединение сделайте заново.', 'Сравните нагрузку линии с автоматом и сечением жилы.'];

export const small = (t: string): string => (/^[А-ЯЁ]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
const live = (q: PartPoint): boolean => q.sure !== 'no';
const quote = (l: PartLine): string => '«' + lineName(l) + '»';
export const pointText = (pts: readonly PartPoint[], whom = false): string => (['s', 'w', 'l', 'o'] as const).flatMap(k => {
  const n = pts.filter(q => q.k === k).reduce((s, q) => s + q.n, 0);
  return n === 0 ? [] : n === 1 ? [whom && k === 's' ? 'розетку' : NOUN[k][0]] : [n + ' ' + plural(n, whom && k === 's' ? ['розетку', 'розетки', 'розеток'] : NOUN[k])];
}).join(', ');

const zonesOf = (p: Part): string[] => {
  const out: string[] = [];
  const add = (z: string): void => { if (!out.some(x => x.trim().toLowerCase() === z.trim().toLowerCase())) out.push(z); };
  p.rooms.forEach(r => add(r.name));
  p.points.forEach(q => add(q.zone));
  p.lines.forEach(l => add(l.zone));
  return out;
};
const inZone = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

const pulled = (q: PartPoint): boolean => live(q) && (q.act === 'off' || q.act === 'swap' || q.act === 'move');
const placed = (q: PartPoint): boolean => live(q) && (q.act === 'new' || q.act === 'swap' || q.act === 'move');

export const workLines = (p: Part): PartLine[] => p.lines.filter(l => l.act !== 'keep' || pointsOf(p, l).some(q => q.act !== 'keep' && live(q)) || (devOf(p, l) && devOf(p, l)?.act !== 'keep'));
const opened = (p: Part): PartLine[] => p.lines.filter(l => l.act === 'off' || l.act === 'swap' || (l.act === 'keep' && pointsOf(p, l).some(q => q.act !== 'keep' && live(q))));
export const boardWork = (p: Part): PanelSlot[] => [...panelSlots(p, 'now').filter(s => s.act !== 'keep'), ...panelSlots(p, 'was').filter(s => s.act === 'off' || (s.line?.act === 'off'))].filter((s, i, a) => a.findIndex(x => x.key === s.key) === i);

const cutLabel = (s: PanelSlot): string => 'Отключить ' + (/^\d/.test(s.label) ? 'автомат ' + s.label + ' А' : /^\D\d/.test(s.label) ? s.label : 'автомат') + (s.line ? ' ' + quote(s.line) : '');

export function partSteps(p: Part): PartStep[] {
  const out: PartStep[] = [];
  const add = (s: Partial<PartStep> & Pick<PartStep, 'id' | 'k' | 'title'>): void => { out.push({ text: '', list: [], lines: [], slots: [], points: [], dead: 'none', ...s }); };
  const old = opened(p);
  const board = boardWork(p);
  const boardOn = board.length > 0 || !!p.panel.swap;
  const zones = zonesOf(p);
  const loose = p.points.some(q => pulled(q) && !old.some(l => l.id === q.line));
  const was = panelSlots(p, 'was');
  const known = old.every(l => { const d = devOf(p, l); return !!d && d.sure !== 'no' && d.act !== 'new'; });
  const any = old.length > 0 || loose;
  const all = any && (loose || !known);
  const newIn = p.panel.swap || p.devs.some(d => d.kind === 'in' && d.act !== 'keep');
  const cutLines = was.filter(s => s.line && old.some(l => l.id === s.line?.id));
  let dead = 'none' as PartStep['dead'];
  if (any || boardOn || p.lines.length) add({ id: 'shoot', k: 'shoot', title: 'Сфотографировать, как было', text: 'Щиток и места работ до начала. Фото попадут в отчёт.', shot: 'before' });
  if (p.scen === 'fault') {
    const sym = p.fault?.sym;
    add({ id: 'find', k: 'find', title: 'Найти неисправность', text: sym ? '' : 'Выберите, что происходит. Ampli покажет порядок поиска.', list: sym === 'heat' ? HEAT_STEPS : sym ? CALL_STEPS[sym] : [], ...(sym === 'mcb' || sym === 'rcd' ? { warn: 'Замеры мегаомметром делайте на отключённой линии, без электроники.' } : {}) });
  }
  const cutAll = (id: string, why: string): void => {
    dead = 'all';
    const d = inputDev(p);
    add({ id, k: 'cut', title: 'Отключить ввод', text: why, list: ['Отключить вводной автомат' + (d?.In ? ' ' + d.In + ' А' : ''), ...PROVE], warn: newIn ? LIVE_TOP + ' ' + NO_INPUT : LIVE_TOP, slots: was.filter(s => s.kind === 'in').map(s => s.key), dead });
  };
  if (all) cutAll('cut', loose || old.some(l => !devOf(p, l)) ? 'Неизвестно, какой автомат питает эти точки, поэтому отключаем всё.' : 'Автомат линии не подтверждён, поэтому отключаем всё.');
  else if (any) {
    dead = cutLines.map(s => s.key);
    add({ id: 'cut', k: 'cut', title: 'Обесточить линии', text: 'Остальная квартира остаётся с электричеством.', list: [...cutLines.map(cutLabel), ...PROVE], warn: 'В коробках могут идти и другие линии: проверяйте каждую жилу.', lines: old.map(l => l.id), slots: cutLines.map(s => s.key), dead });
  }
  for (const z of zones) {
    const pts = p.points.filter(q => inZone(q.zone, z) && pulled(q));
    const lines = p.lines.filter(l => inZone(l.zone, z) && (l.act === 'off' || l.act === 'swap'));
    if (!pts.length && !lines.length) continue;
    add({ id: 'off:' + z.trim().toLowerCase(), k: 'off', zone: z, title: 'Демонтаж: ' + (z || NO_ROOM), text: 'Концы старых жил изолируйте или отсоедините в щитке.', list: [...(pts.length ? ['Снять ' + pointText(pts, true)] : []), ...lines.map(l => 'Отсоединить старую линию ' + quote(l))], lines: lines.map(l => l.id), points: pts.map(q => q.id), dead });
  }
  const runs = partRuns(p);
  const wall = p.net.method === 'wall';
  for (const l of p.lines) {
    const fresh = l.act === 'new' || l.act === 'swap';
    const ext = !fresh && l.act === 'keep' && pointsOf(p, l).some(q => live(q) && (q.act === 'new' || q.act === 'move'));
    if (!fresh && !ext) continue;
    const run = runs.find(r => r.line.id === l.id);
    const r = fresh ? newResult(p, l) : null;
    const name = run?.name ?? (r && !r.empty && r.S ? cableName(r) : 'сечение не подобрано');
    const m = run?.m ?? lenOf(l);
    add({
      id: 'route:' + l.id, k: 'route', zone: l.zone, title: (fresh ? 'Проложить линию ' : 'Провести кабель к точкам линии ') + quote(l),
      text: fresh ? 'От щитка до точек, концы подпишите.' : 'От ближайшей коробки или точки старой линии.',
      list: ['Кабель ' + name + (m ? ', ' + fs(m) + ' м, с запасом ' + fs(plusTenth(m)) + ' м' : ', длина не вписана'), ...(!fresh && l.cable.metal === 'al' && l.sure !== 'no' ? ['Медь с алюминием соединить через клемму с пастой'] : []), ...(l.cable.pe === 'jumper' && !fresh ? ['Убрать перемычку N и PE в розетках'] : [])],
      ...(wall ? { warn: 'Перед штроблением проверьте стену детектором: другие линии под напряжением.' } : {}),
      lines: [l.id], points: pointsOf(p, l).filter(placed).map(q => q.id), dead
    });
  }
  if (runs.length || out.some(s => s.k === 'route')) add({ id: 'hide', k: 'hide', title: wall ? 'Снять трассы до заделки' : 'Снять трассы', text: wall ? 'Фото с рулеткой или меткой: потом по ним найдут кабель в стене.' : 'Фото пригодится при следующем ремонте.', list: ['Проверить изоляцию нового кабеля до подключения'], lines: out.filter(s => s.k === 'route').flatMap(s => s.lines), dead, shot: 'wall' });
  for (const z of zones) {
    const pts = p.points.filter(q => inZone(q.zone, z) && placed(q));
    if (!pts.length) continue;
    add({ id: 'put:' + z.trim().toLowerCase(), k: 'put', zone: z, title: 'Установить точки: ' + (z || NO_ROOM), list: (['new', 'swap', 'move'] as const).flatMap(a => { const x = pointText(pts.filter(q => q.act === a), true); return x ? [VERB[a] + ' ' + x] : []; }), lines: [...new Set(pts.map(q => q.line).filter((x): x is string => !!x))], points: pts.map(q => q.id), dead });
  }
  if (boardOn) {
    if (dead !== 'all') cutAll('cutin', 'Перед работой в щитке отключаем всю квартиру.');
    const after = panelAfter(p);
    add({
      id: 'board', k: 'board', title: p.panel.swap ? 'Заменить щиток' : 'Поставить аппараты в щиток', text: 'Подпишите линии сразу: через год это сэкономит время.',
      list: [...(p.panel.swap ? ['Новый корпус' + (after.box ? ' на ' + after.box + ' модулей' : '')] : []), ...board.map(s => (s.act === 'off' || s.line?.act === 'off' ? 'Снять ' + small(slotName(p, s)) : s.act === 'swap' ? 'Заменить на ' + small(slotName(p, s)) : 'Поставить ' + small(slotName(p, s))) + (s.line ? ', линия ' + quote(s.line) : '')), 'Протянуть винты клемм'],
      ...(newIn ? { warn: NO_INPUT } : {}), slots: board.map(s => s.key), lines: board.flatMap(s => (s.line ? [s.line.id] : [])), dead: 'all'
    });
  }
  const checked = workLines(p).filter(l => l.act !== 'off');
  if (checked.length) add({ id: 'meas', k: 'meas', title: 'Измерить линии', text: 'Изоляция до включения, петля и УЗО после. Без замера пункт попадёт в отчёт как непроверенный.', lines: checked.map(l => l.id), dead });
  if (p.lines.length || boardOn || p.points.length || p.scen === 'fault') {
    add({ id: 'on', k: 'on', title: 'Включить и проверить', text: 'Включайте по одному автомату.', list: ['Проверить напряжение и полярность в новых точках', 'Нажать «Тест» на каждом УЗО и дифавтомате', 'Включить приборы и проверить, не греются ли соединения'], lines: checked.map(l => l.id) });
    add({ id: 'last', k: 'last', title: 'Сфотографировать результат', text: 'Щиток с закрытой крышкой и готовые точки.', shot: 'after' });
  }
  (p.todo ?? []).forEach(t => add({ id: 'todo:' + t.id, k: 'todo', title: t.text }));
  return out;
}

export const isDone = (p: Part, id: string): boolean => p.done?.[id] !== undefined;
export const stepLeft = (p: Part, steps = partSteps(p)): PartStep[] => steps.filter(s => !isDone(p, s.id));

export function markStep(p: Part, id: string, on: boolean, at = Date.now()): Part {
  const rest = Object.fromEntries(Object.entries(p.done ?? {}).filter(([k]) => k !== id));
  const done = on ? { ...rest, [id]: at } : rest;
  const { done: _was, ...q } = p;
  void _was;
  return Object.keys(done).length ? { ...q, done } : q;
}

type NoteKey = 'todo' | 'adv';

export function addNote(p: Part, at: NoteKey, text: string): Part {
  const t = text.trim().slice(0, PART_MAX.text);
  return !t || (p[at]?.length ?? 0) >= PART_MAX.notes ? p : { ...p, [at]: [...(p[at] ?? []), { id: nid(), text: t }] };
}

export const delNote = (p: Part, at: NoteKey, id: string): Part => ({ ...(at === 'todo' ? markStep(p, 'todo:' + id, false) : p), [at]: (p[at] ?? []).filter(x => x.id !== id) });

export const deadSlots = (slots: readonly PanelSlot[], s: PartStep | undefined): Set<string> => new Set(!s || s.dead === 'none' ? [] : s.dead === 'all' ? slots.map(x => x.key) : s.dead);
