import type { Calc } from './types';
import { apart, fmt, fs, groupNo, plural } from './format';
import { ALL_STEPS, STD, STD_IN } from './norms';
import { houseChecks } from './house';
import { allocAmps } from './powerfit';

export type CheckFix = 'phase3' | 'phase1' | 'net';

export interface Check {
  k: 'ok' | 'warn' | 'bad' | 'info';
  t: string;
  groups?: string[];
  fix?: CheckFix;
  power?: boolean;
}

export function checksOf(a: Calc): Check[] {
  const c = a.c;
  const out: Check[] = [];
  const three = a.rows.filter(x => !x.r.empty && x.r.three);
  if (c.sub) out.push(...feedChecks(a));
  else if (a.hint3) out.push({ k: 'warn', t: 'Расчётная нагрузка ' + apart(a.P / 1000, 12)[0] + ' кВт больше 12 кВт. ' + (c.house ? 'Для дома' : 'Для квартиры') + ' нужен трёхфазный ввод (СН 4.04.01-2019, п. 9.12).', fix: 'phase3' });
  else if (c.supply === 3 && a.P > 0 && a.P <= 12000 && three.length) out.push({ k: 'ok', t: 'Трёхфазный ввод нужен для трёхфазных приборов: ' + three.map(x => groupNo(a.rows.indexOf(x))).join(', ') + '.' });
  else if (c.supply === 3 && a.P > 0 && a.P <= 12000) out.push({ k: 'warn', t: 'Расчётная нагрузка ' + fmt(a.P / 1000, 1) + ' кВт не больше 12 кВт: по СН 4.04.01-2019, п. 9.12 достаточно однофазного ввода.', fix: 'phase1' });
  else if (a.P > 0) out.push({ k: 'ok', t: 'Тип ввода соответствует нагрузке (до 12 кВт однофазный, больше трёхфазный, СН п. 9.12).' });
  if (!c.sub && a.Itot > 0 && !a.inIn) out.push({ k: 'bad', t: 'Вводной автомат не подобран: расчётный ток ввода ' + apart(a.Itot, 100, 0)[0] + ' А больше 100 А. Уменьшите нагрузку или Ко' + (c.supply === 1 ? ', либо перейдите на трёхфазный ввод' : '') + '.', fix: c.supply === 1 ? 'phase3' : 'net' });
  if (!c.sub && a.P > 0 && a.P > c.alloc * 1000) out.push({ k: 'bad', t: 'Расчётная мощность ' + apart(a.P / 1000, c.alloc).join(' кВт больше выделенной ') + ' кВт. Варианты в «Параметрах сети»: реле приоритета нагрузки, три фазы или увеличение мощности.', fix: 'net', power: true });
  const pr = a.rows.filter(x => !x.r.empty && x.l.prio);
  if (pr.length && !a.prio) out.push({ k: 'warn', t: 'Реле приоритета не работает: отметьте и приоритетную группу, и хотя бы одну отключаемую (карточка группы, «Линия и аппарат», «Автомат»).', groups: pr.map(x => x.l.id) });
  if (a.prio) out.push({ k: 'ok', t: 'Реле приоритета нагрузки: ' + a.prio.s.map(i => groupNo(i)).join(', ') + ' отключаются при работе ' + a.prio.p.map(i => groupNo(i)).join(', ') + ', в расчётной мощности учитывается большая из этих нагрузок (допущение по практике).' });
  const allocA = allocAmps(a);
  if (!c.sub && a.inIn && a.inIn > allocA * 1.05 && a.P <= c.alloc * 1000) {
    const sel = inputBySelectivity(a);
    if (sel) {
      const big = sel.groups.map(x => x.l.id);
      const names = sel.groups.map(x => groupNo(a.rows.indexOf(x))).join(', ');
      const pow = sel.groups.some(x => x.l.type === 'power' && !x.r.three);
      out.push({ k: 'warn', t: 'Вводной автомат C' + a.inIn + ' задан селективностью с ' + names + ' (C' + sel.top + ') и больше тока выделенной мощности ' + fmt(c.alloc, 1) + ' кВт (' + fmt(allocA, 0) + ' А). Варианты: разделите ' + names + ' на две группы' + (sel.groups.some(x => /плит|варочн|духов/i.test(x.l.name + ' ' + x.l.apps.map(ap => ap.name).join(' '))) ? ', например варочную панель и духовой шкаф отдельно' : '') + (pow && c.supply === 1 ? ', или питайте прибор от трёх фаз' : '') + '; тогда хватит ввода ' + (sel.next ? 'C' + sel.next : 'меньшего номинала') + '. Либо согласуйте номинал ввода в технических условиях.', groups: big, fix: pow && c.supply === 1 ? 'phase3' : 'net' });
    } else {
      out.push({ k: 'warn', t: 'Вводной автомат C' + a.inIn + ' больше тока выделенной мощности ' + fmt(c.alloc, 1) + ' кВт (' + fmt(allocA, 0) + ' А). Номинал ввода задают технические условия: согласуйте его или уменьшите нагрузку.', fix: 'net' });
    }
  }
  if (a.inIn && a.inStep >= 2) out.push({ k: 'ok', t: 'Селективность: вводной автомат C' + a.inIn + ' на ' + a.inStep + ' ступ. выше наибольшего группового (СН 4.04.01-2019, п. 10.5).' });
  else if (a.inIn && a.inStep === 1) out.push({ k: 'warn', t: 'Селективность: вводной автомат C' + a.inIn + ' выше группового только на одну ступень. Это допускается лишь в обоснованных случаях (СН 4.04.01-2019, п. 10.5).', fix: 'net' });
  else if (a.inIn && a.inStep < 1) out.push({ k: 'bad', t: 'Селективность не обеспечена: вводной автомат C' + a.inIn + ' не выше группового (СН 4.04.01-2019, п. 10.5).', fix: 'net' });
  const act = a.rows.filter(x => !x.r.empty && x.r.In);
  const kzBad = act.filter(x => x.r.len > 0 && x.r.ik < x.r.ikNeed);
  const kzNo = act.filter(x => x.r.len === 0);
  if (kzBad.length) out.push({ k: 'bad', t: 'Короткое замыкание: автомат может не отключить ' + kzBad.map(x => groupNo(a.rows.indexOf(x))).join(', ') + ' за 0,4 с. Сократите линию.', groups: kzBad.map(x => x.l.id) });
  else if (act.length && !kzNo.length) out.push({ k: 'ok', t: 'Короткое замыкание в конце каждой линии отключается за 0,4 с (ТКП 339-2022, п. 4.3.5.4). ' + (c.sub ? 'Петля до подщитка ' : 'Петля питающей сети ') + fmt(c.zs, 2) + ' Ом' + (c.sub ? ': это петля сети и линия питания, уточните её замером в подщитке.' : ': если её не замеряли, замерьте на вводе или уточните у энергоснабжающей организации.') });
  else if (kzNo.length) out.push({ k: 'warn', t: 'Короткое замыкание не проверено для ' + kzNo.map(x => groupNo(a.rows.indexOf(x))).join(', ') + ': не задана длина.', groups: kzNo.map(x => x.l.id) });
  if (a.devs.length && !a.fits && !c.haveBox) out.push({ k: 'info', t: 'Место в щитке: аппараты с запасом 20 % не помещаются в один корпус на ' + a.size + ' мод. Нужен второй корпус, в спецификации он уже учтён.' });
  else if (a.devs.length && c.haveBox) out.push({ k: 'info', t: 'Место в щитке: аппаратам с запасом 20 % нужен корпус не меньше ' + a.size + ' мод. Проверьте, что уже стоящий не меньше.' });
  out.push(...houseChecks(a));
  const gr = a.rows.filter(x => !x.r.empty && x.r.status !== 'ok' && !kzBad.includes(x));
  if (gr.length) out.push({ k: gr.some(x => x.r.status === 'bad') ? 'bad' : 'warn', t: 'Замечания в ' + plural(gr.length, ['группе', 'группах', 'группах']) + ' ' + gr.map(x => groupNo(a.rows.indexOf(x))).join(', ') + '. Подробности в карточке группы.', groups: gr.map(x => x.l.id) });
  const adv = adviceTopics(a);
  if (adv.length) out.push({ k: 'info', t: 'Советы: ' + adv.map(x => x.topic + (x.room ? '' : ' (' + x.groups.map(id => groupNo(a.rows.findIndex(r => r.l.id === id))).join(', ') + ')')).join('; ') + '. Это не нарушения норм.', groups: [...new Set(adv.flatMap(x => x.groups))] });
  return out;
}

function feedChecks(a: Calc): Check[] {
  const s = a.c.sub;
  if (!s || a.P <= 0) return [];
  if (!s.In || !s.S) return [{ k: 'bad', t: 'Питание подщитка не подобрано: ток ' + fmt(a.Itot, 0) + ' А больше ' + STD[STD.length - 1] + ' А. Уменьшите нагрузку или Ко подщитка' + (a.c.supply === 1 ? ', либо питайте его тремя фазами' : '') + '.' }];
  const out: Check[] = [{ k: 'ok', t: 'Питание от главного щитка: автомат C' + s.In + ', кабель ' + fs(s.S) + ' мм², потеря напряжения ' + fmt(s.drop, 1) + ' %.' }];
  if (a.inIn && a.inIn > s.In) out.push({ k: 'warn', t: 'Вводной автомат подщитка C' + a.inIn + ' больше автомата питания C' + s.In + ': при перегрузке подщиток отключится целиком из главного щитка. Разделите самую мощную группу' + (a.c.supply === 1 ? ' или питайте подщиток тремя фазами' : '') + '.' });
  else out.push({ k: 'info', t: 'Автомат питания в главном щитке и вводной подщитка одного номинала стоят в одной цепи: при КЗ может отключиться любой, другие группы дома это не затронет.' });
  if (s.away) out.push({ k: 'info', t: 'Отдельная постройка: ведите к ней кабель с отдельной жилой PE, на вводе в постройку поставьте УЗИП и сделайте повторное заземление PE. Это совет по практике, место и способ заземления уточните в проекте.' });
  return out;
}

export const netChecks = (a: Calc): Check[] => checksOf(a).filter(x => (x.k === 'bad' || x.k === 'warn') && !x.groups);

export function netState(a: Calc): 'ok' | 'warn' | 'bad' {
  const list = netChecks(a);
  return list.some(x => x.k === 'bad') ? 'bad' : list.length ? 'warn' : 'ok';
}

export function inputBySelectivity(a: Calc): { top: number; next: number | null; groups: Calc['rows'] } | null {
  if (!a.inIn) return null;
  const live = a.rows.filter(x => !x.r.empty && x.r.In);
  const top = live.reduce((m, x) => Math.max(m, x.r.In as number), 0);
  const gi = ALL_STEPS.indexOf(top);
  if (gi < 1) return null;
  const selIn = ALL_STEPS[gi + 2];
  if (!selIn || a.Itot >= selIn || STD_IN.find(x => x >= a.Itot) === a.inIn) return null;
  const need = Math.max(a.Itot, ALL_STEPS[gi + 1]);
  const next = STD_IN.find(x => x >= need) ?? null;
  return { top, next: next !== null && next < a.inIn ? next : null, groups: live.filter(x => x.r.In === top) };
}

export function checksState(list: Check[]): { k: 'ok' | 'warn' | 'bad'; n: number; text: string } {
  const n = list.filter(x => x.k === 'warn' || x.k === 'bad').length;
  const k = list.some(x => x.k === 'bad') ? 'bad' : (n ? 'warn' : 'ok');
  return { k, n, text: n ? n + ' ' + plural(n, ['замечание', 'замечания', 'замечаний']) : 'Всё в норме' };
}


export interface AdviceTopic {
  topic: string;
  groups: string[];
  room?: boolean;
}

const TOPICS: [RegExp, string][] = [
  [/^(Петля по замеру|Одинаковая петля)/, 'Замер петли расходится с расчётом'],
  [/^Автомат загружен/, 'Загрузка автомата выше 90 %'],
  [/^Клеммы/, 'Жила и клеммы'],
  [/^УЗО типа A/, 'УЗО типа A для электроники'],
  [/^Автомат не меньше/, 'Автомат не меньше 16 А'],
  [/^Линия электроплиты/, 'Линия электроплиты меньше 32 А'],
  [/^Оценка утечки линии/, 'Утечка в группе'],
  [/^Запас по автомату/, 'Запас по автомату'],
  [/^Автомат .*заданный вами/, 'Автомат, заданный вами'],
  [/^С \d.*неразъёмно/, 'Неразъёмное подключение'],
  [/^cos φ/, 'cos φ прибора'],
  [/[Зз]арядк/, 'Зарядка электромобиля'],
  [/^На улице/, 'Улица'],
  [/^Котёл/, 'Котёл'],
  [/^УЗДП/, 'УЗДП']
];

export const tipTopic = (t: string): string => TOPICS.find(([rx]) => rx.test(t))?.[1] ?? 'Другие советы';

export function adviceTopics(a: Calc): AdviceTopic[] {
  const map = new Map<string, string[]>();
  const rooms = new Set<string>();
  const add = (topic: string, id: string) => {
    const g = map.get(topic) ?? [];
    if (!g.includes(id)) g.push(id);
    map.set(topic, g);
  };
  a.uzos.forEach(u => {
    if (!u.tips.length) return;
    const topic = 'Утечка на УЗО «' + u.zone + '»';
    rooms.add(topic);
    u.groups.forEach(i => add(topic, a.rows[i].l.id));
  });
  a.rows.forEach(x => {
    if (x.r.empty || x.r.status !== 'ok') return;
    x.r.tips.forEach(t => add(tipTopic(t), x.l.id));
  });
  return [...map].map(([topic, groups]) => (rooms.has(topic) ? { topic, groups, room: true } : { topic, groups }));
}
