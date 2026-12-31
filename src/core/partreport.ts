import type { Photo, Project } from './types';
import { TRIP_MULT, INS_MIN_MOHM, rcdTripMs } from './norms';
import { fmt, fs, plural } from './format';
import type { Part, PartAct, PartLine } from './partdata';
import type { PartRow } from './partcheck';
import { breakerOf, checkInput, checkLine, checkPanel, hasRcd, inputDev, lenOf, lineName, needsOf, newResult } from './partcheck';
import { NO_ROOM, cableText } from './partedit';
import { devName, lineNo, panelSlots } from './partpanel';
import { slotName, partRuns } from './partcost';
import { boardWork, isDone, partSteps, pointText, small, stepLeft, workLines } from './partsteps';
import { cableName } from './protection';
import type { Extra } from './changes';

export interface Advice {
  id: string;
  title: string;
  why: string;
  where: string[];
  bad: boolean;
}

export interface MeasRow {
  no: string;
  name: string;
  ins?: number;
  zs?: number;
  ms?: number;
  ok: boolean | null;
  note: string;
}

export interface PartReport {
  ready: boolean;
  verdict: string;
  tone: 'ok' | 'warn' | 'bad';
  was: string[];
  done: string[];
  left: string[];
  fault: { sym: string; found: string; fix: string } | null;
  advice: Advice[];
  unseen: string[];
  meas: MeasRow[];
  photos: { title: string; list: Photo[] }[];
}

export const SYM: Record<string, string> = { rcd: 'Отключается УЗО', mcb: 'Отключается автомат', off: 'Нет питания', heat: 'Греется или пахнет' };

const WHY: Record<string, string> = {
  al: 'Старый алюминий ломается на изгибах, а соединения со временем ослабевают и греются. При ремонте замените эту линию на медную.',
  pe: 'Если прибор пробьёт на корпус, без защитного проводника ток пойдёт через человека. Нужен кабель с заземлением, а до замены УЗО 30 мА.',
  rcd: 'УЗО отключает линию за доли секунды, когда человек касается повреждённого прибора. Без него обычный автомат такую утечку не заметит.',
  amp: 'Автомат пропускает больше, чем держит кабель. При перегрузке кабель в стене нагреется раньше, чем отключится автомат.',
  load: 'Приборов на линии больше, чем рассчитан автомат. Он будет отключаться, а соединения греться.',
  kz: 'При коротком замыкании автомат может отключиться с задержкой, и кабель перегреется.',
  plug: 'Обычная розетка рассчитана на 16 А, а автомат пропускает больше. Мощный прибор или удлинитель может оплавить розетку.',
  own: 'Мощный прибор подключают отдельной линией от щитка: вместе с розетками он перегружает кабель.',
  drop: 'Линия длинная или тонкая, напряжение в конце снижается. Приборы работают хуже, а кабель греется.',
  ins: 'Изоляция хуже допустимой. Возможны утечка, отключения УЗО и замыкание.',
  state: 'Есть следы нагрева или повреждения. Этот участок нужно заменить в первую очередь.',
  long: 'Стиральной, сушильной и посудомоечной машине нужен запас по автомату, иначе он может отключаться во время работы.',
  type: 'В такой щиток не поставить современные автоматы и УЗО.',
  mods: 'Для новых аппаратов не хватает места, нужен щиток большего размера.',
  in: 'Если включить всё сразу, вводной автомат отключит квартиру.',
  incab: 'Вводной автомат пропускает больше, чем держит кабель от этажного щитка.',
  alloc: 'Приборы вместе берут больше, чем разрешено по договору. Нужно увеличить мощность или не включать их одновременно.',
  cut: 'Линия осталась без защиты автоматом. Её нужно подключить или снять.'
};

const SURE = { yes: 'осмотрено', maybe: 'со слов', no: 'не осмотрено' } as const;
const ACT: Record<Exclude<PartAct, 'keep'>, string> = { new: 'новые точки', swap: 'замена', move: 'перенос', off: 'демонтаж' };
const PANEL = { mod: 'Щиток с DIN-рейкой', old: 'Щиток со старыми автоматами', fuse: 'Щиток с пробками' } as const;
const quote = (l: PartLine): string => '«' + lineName(l) + '»';
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const place = (l: PartLine): string => quote(l) + (l.zone.trim() ? ', ' + l.zone : '');

function wasOf(p: Part): string[] {
  const out: string[] = [];
  const d = inputDev({ ...p, devs: p.devs.filter(x => x.act !== 'new').map(({ to: _to, ...x }) => { void _to; return { ...x, act: 'keep' as const }; }) });
  const known = [p.panel.type ? PANEL[p.panel.type] : '', p.panel.box && p.panel.sure !== 'no' ? p.panel.box + ' ' + plural(p.panel.box, ['модуль', 'модуля', 'модулей']) : '', d ? small(devName(d)) : ''].filter(Boolean);
  if (known.length) out.push(cap(known.join(', ')));
  const spare = panelSlots(p, 'was').filter(s => !s.line && s.kind !== 'in').map(s => (s.dev ? devName(s.dev) : ''));
  if (spare.length) out.push('Ещё в щитке: ' + spare.filter(Boolean).join(', '));
  for (const l of p.lines) {
    if (l.act === 'new') continue;
    const dev = p.devs.find(x => x.line === l.id && x.act !== 'new');
    const facts = l.sure === 'no' ? 'не осмотрена' : [cableText(l), SURE[l.sure]].filter(Boolean).join(', ');
    out.push('Линия ' + place(l) + ': ' + facts + (dev ? ', ' + small(devName(dev)) : ''));
  }
  return out;
}

interface Work {
  step: string;
  text: string;
  open?: string;
}

function worksOf(p: Part, extras: readonly Extra[]): Work[] {
  const out: Work[] = [];
  const runs = partRuns(p);
  for (const l of p.lines) {
    if (l.act === 'off') out.push({ step: 'off:' + l.zone.trim().toLowerCase(), text: 'Демонтаж линии ' + place(l) });
    else if (l.act !== 'keep') {
      const r = newResult(p, l);
      const len = lenOf(l);
      out.push({ step: 'route:' + l.id, text: (l.act === 'new' ? 'Новая линия ' : 'Замена линии ') + place(l) + (r.empty || !r.S ? '' : ': кабель ' + cableName(r)) + (len ? ', ' + fs(len) + ' м' : '') });
    } else {
      const ext = runs.find(r => r.ext && r.line.id === l.id);
      if (ext) out.push({ step: 'route:' + l.id, text: 'Кабель к точкам линии ' + place(l) + ': ' + ext.name + ', ' + fs(ext.m) + ' м' });
    }
  }
  const zones = [...new Map(p.points.map(q => [q.zone.trim().toLowerCase(), q.zone])).entries()];
  for (const [key, zone] of zones) for (const act of ['new', 'swap', 'move', 'off'] as const) {
    const t = pointText(p.points.filter(q => q.zone.trim().toLowerCase() === key && q.act === act && q.sure !== 'no'));
    if (t) out.push({ step: (act === 'off' ? 'off:' : 'put:') + key, text: (zone.trim() || NO_ROOM) + ', ' + ACT[act] + ': ' + t });
  }
  if (p.panel.swap) out.push({ step: 'board', text: 'Замена корпуса щитка' });
  boardWork(p).forEach(s => out.push({ step: 'board', text: 'Щиток, ' + (s.act === 'off' || s.line?.act === 'off' ? 'снят ' : s.act === 'swap' ? 'замена на ' : 'новый аппарат: ') + small(slotName(p, s)) + (s.line ? ', линия ' + quote(s.line) : '') }));
  (p.todo ?? []).forEach(t => out.push({ step: 'todo:' + t.id, text: 'Задача «' + t.text + '»: выполнена', open: 'Задача «' + t.text + '»: не выполнена' }));
  extras.filter(e => e.name.trim()).forEach(e => out.push({ step: 'on', text: e.name.trim() }));
  return out;
}

function adviceOf(p: Part): Advice[] {
  const out = new Map<string, Advice>();
  const put = (r: PartRow, where: string): void => {
    if (r.k !== 'bad' && r.k !== 'adv') return;
    const base = r.id.split(':')[0];
    if (r.k === 'adv' && !WHY[base]) return;
    const key = base + ':' + r.title;
    const x = out.get(key) ?? { id: key, title: r.title, why: WHY[base] ?? r.text, where: [], bad: r.k === 'bad' };
    if (where && !x.where.includes(where)) x.where.push(where);
    out.set(key, x);
  };
  p.lines.filter(l => l.act === 'keep').forEach(l => checkLine(p, l).rows.forEach(r => put(r, lineName(l))));
  p.lines.filter(l => l.act === 'new' || l.act === 'swap').forEach(l => checkLine(p, l).rows.filter(r => r.k === 'bad').forEach(r => put(r, lineName(l))));
  checkInput(p).forEach(r => put(r, ''));
  checkPanel(p).forEach(r => put(r, ''));
  const all = [...out.values()];
  return [...all.filter(a => a.bad), ...all.filter(a => !a.bad), ...(p.adv ?? []).map(n => ({ id: 'n:' + n.id, title: n.text, why: '', where: [], bad: false }))];
}

export function measOf(p: Part, l: PartLine): MeasRow | null {
  const m = l.meas ?? {};
  const old = l.act === 'keep' ? l.cable : {};
  const ins = m.ins ?? old.ins;
  const zs = m.zs ?? old.zs;
  const { ms } = m;
  if (ins === undefined && zs === undefined && ms === undefined) return null;
  const b = breakerOf(p, l);
  const bad: string[] = [];
  let open = false;
  if (ins !== undefined && ins < INS_MIN_MOHM) bad.push('изоляция меньше ' + fs(INS_MIN_MOHM) + ' МОм');
  if (zs !== undefined) {
    if (b.In === undefined || !b.curve) open = true;
    else if (230 / zs < TRIP_MULT[b.curve] * b.In) bad.push('ток замыкания ' + fmt(230 / zs, 0) + ' А, нужно ' + fmt(TRIP_MULT[b.curve] * b.In, 0) + ' А');
  }
  if (ms !== undefined && ms > rcdTripMs(30)) bad.push('УЗО отключилось позже ' + rcdTripMs(30) + ' мс');
  return { no: lineNo(p, l.id), name: lineName(l), ...(ins === undefined ? {} : { ins }), ...(zs === undefined ? {} : { zs }), ...(ms === undefined ? {} : { ms }), ok: bad.length ? false : open ? null : true, note: bad.length ? cap(bad.join('; ')) : open ? 'Петлю не с чем сравнить: автомат неизвестен' : 'Соответствует' };
}

function unseenOf(p: Part, photos: readonly Photo[]): string[] {
  const out: string[] = [];
  const blind = p.lines.filter(l => l.act === 'keep' && l.sure === 'no');
  if (blind.length) out.push('Не осматривались линии: ' + blind.map(lineName).join(', '));
  const told = p.lines.filter(l => l.act === 'keep' && l.sure === 'maybe');
  if (told.length) out.push('Известны только со слов линии: ' + told.map(lineName).join(', '));
  needsOf(p).forEach(n => out.push(cap(n.text) + (n.where.length ? ': ' + n.where.join(', ') : '')));
  const work = workLines(p).filter(l => l.act !== 'off');
  const lack = (ok: (l: PartLine) => boolean): string => work.filter(l => !ok(l)).map(lineName).join(', ');
  const fresh = (l: PartLine): boolean => l.act === 'new' || l.act === 'swap';
  const ins = lack(l => !fresh(l) || l.meas?.ins !== undefined);
  const zs = lack(l => !fresh(l) || l.meas?.zs !== undefined);
  const ms = lack(l => hasRcd(p, l) !== 'yes' || l.meas?.ms !== undefined);
  if (ins) out.push('Изоляция новых линий не измерена: ' + ins);
  if (zs) out.push('Петля фаза-нуль новых линий не измерена: ' + zs);
  if (ms) out.push('Время отключения УЗО не измерено: ' + ms);
  if (p.lines.some(l => l.act === 'keep') && !photos.some(x => x.tag === 'wall')) out.push('Старая проводка внутри стен не вскрывалась');
  out.push('Правила прокладки кабеля по СП 4.04.04-2023 не сверялись');
  return out;
}

export const partPhotos = (p: Project): Photo[] => (p.photos ?? []).filter(x => x.line.startsWith('part'));

export function partReport(p: Project & { part: Part }): PartReport {
  const { part } = p;
  const steps = partSteps(part);
  const left = stepLeft(part, steps);
  const works = worksOf(part, p.extras ?? []);
  const has = (id: string): boolean => (steps.some(s => s.id === id) ? isDone(part, id) : left.length === 0);
  const advice = adviceOf(part);
  const photos = partPhotos(p);
  const meas = part.lines.map(l => (l.act === 'off' ? null : measOf(part, l))).filter((x): x is MeasRow => !!x);
  const f = part.fault;
  const fault = part.scen === 'fault' || f?.found || f?.fix ? { sym: f?.sym ? SYM[f.sym] : '', found: f?.found ?? '', fix: f?.fix ?? '' } : null;
  const ready = steps.length > 0 && left.length === 0;
  const wrong = advice.filter(a => a.bad).length + meas.filter(m => m.ok === false).length;
  const verdict = !ready ? 'Работы не закончены: осталось ' + left.length + ' ' + plural(left.length, ['шаг', 'шага', 'шагов']) + ' из ' + steps.length + '.'
    : wrong ? 'Работы закончены. Остались нарушения, их нужно устранить: ' + wrong + '.'
      : advice.length ? 'Работы закончены. Нарушений по проверенным данным нет, есть рекомендации.' : 'Работы закончены. Нарушений по проверенным данным нет.';
  const unseen = unseenOf(part, photos);
  return {
    ready, verdict: verdict + (ready && unseen.length > 1 ? ' Не всё проверено, список в отчёте.' : ''), tone: wrong ? 'bad' : ready ? 'ok' : 'warn',
    was: wasOf(part), done: works.filter(w => has(w.step)).map(w => w.text), left: works.filter(w => !has(w.step)).map(w => w.open ?? w.text),
    fault, advice, unseen, meas,
    photos: ([['before', 'До'], ['wall', 'Скрытые участки'], ['after', 'После']] as const).map(([tag, title]) => ({ title, list: photos.filter(x => x.tag === tag) })).filter(g => g.list.length > 0)
  };
}
