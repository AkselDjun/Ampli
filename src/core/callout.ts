import type { Calc, Line } from './types';
import { INS_MIN_MOHM } from './norms';
import { fmt, fs, pn } from './format';
import { fieldErr } from './limits';
import { CAUSE_SYMS } from './svcdata';
import type { Call, CallMark, CallSym } from './svcdata';
import { numbered } from './boards';

export type { Call, CallLine, CallMark, CallSym } from './svcdata';
export { callSetCause, callSetLine, callSetSym, normCall } from './svcdata';


export const CALL_SYMS: [CallSym, string][] = [
  ['rcd', 'Выбивает УЗО'],
  ['mcb', 'Выбивает автомат'],
  ['off', 'Нет питания']
];

export const CALL_SYM_TEXT: Record<CallSym, string> = {
  rcd: 'Отключается УЗО или дифавтомат',
  mcb: 'Отключается автомат группы',
  off: 'Нет питания в группе или во всей квартире'
};

export const CALL_STEPS: Record<CallSym, string[]> = {
  rcd: [
    'Выключите все автоматы под этим УЗО и включите УЗО. Если оно отключается без нагрузки, неисправно само УЗО или после него соединены N и PE либо нули разных УЗО.',
    'Включайте автоматы групп по одному и отметьте ниже, после какой группы УЗО отключилось.',
    'В этой группе выньте вилки и выключите приборы. Если УЗО держит, включайте приборы по одному: отключение укажет прибор.',
    'Если УЗО отключается без приборов, отсоедините группу в щитке и замерьте изоляцию L–PE и N–PE мегаомметром 1000 В, отключив электронику.',
    'Если группы держат по одной, а вместе нет, замерьте ток утечки каждой группы токовыми клещами (L и N вместе): сумма больше трети уставки даёт ложные отключения.'
  ],
  mcb: [
    'Узнайте, когда отключается: сразу при включении это короткое замыкание, через минуты под нагрузкой это перегрузка.',
    'Выньте вилки и выключите свет в группе, включите автомат. Отключение сразу без приборов значит замыкание в проводке: замерьте изоляцию между жилами.',
    'Если автомат держит, включайте приборы по одному: найдётся прибор с замыканием или сумма мощностей больше номинала автомата.',
    'Проверьте затяжку винтов автомата и нагрев корпуса: подгоревший контакт тоже даёт отключения.'
  ],
  off: [
    'Проверьте вводной автомат, УЗО и автомат группы, затем индикатором напряжение на выходе автомата.',
    'В розетке без питания замерьте напряжение L–N и L–PE: если L–PE есть, а L–N нет, оборван нуль.',
    'Идите по цепочке от последней работающей розетки или коробки: обрыв или подгоревший контакт обычно там.'
  ]
};

export interface CallCause {
  id: string;
  text: string;
  sym: CallSym[];
}

const CAUSE_TEXT: { id: string; text: string }[] = [
  { id: 'app', text: 'Неисправный прибор: пробой на корпус или утечка' },
  { id: 'heat', text: 'Водонагреватель, ТЭН или тёплый пол с утечкой' },
  { id: 'wet', text: 'Влага в коробке, уличной розетке или светильнике' },
  { id: 'ext', text: 'Удлинитель или переноска с повреждённой изоляцией' },
  { id: 'npe', text: 'N и PE соединены после УЗО' },
  { id: 'nmix', text: 'Нули групп разных УЗО соединены' },
  { id: 'ins', text: 'Повреждена изоляция кабеля: гвоздь, саморез, штроба' },
  { id: 'rcd', text: 'Неисправно само УЗО' },
  { id: 'over', text: 'Перегрузка: приборов больше, чем выдерживает автомат' },
  { id: 'short', text: 'Короткое замыкание в проводке или приборе' },
  { id: 'screw', text: 'Ослаб винт или подгорел контакт в щитке или коробке' },
  { id: 'nbreak', text: 'Обрыв нуля' },
  { id: 'feed', text: 'Нет напряжения на вводе: вопрос к энергоснабжающей организации' }
];

export const CALL_CAUSES: CallCause[] = CAUSE_TEXT.map(x => ({ ...x, sym: CAUSE_SYMS[x.id] }));

export const CALL_MARKS: Record<CallSym, [CallMark, string][]> = {
  rcd: [['hold', 'Держит'], ['trip', 'Отключает без приборов'], ['app', 'Отключает с прибором']],
  mcb: [['hold', 'Держит'], ['trip', 'Отключает без приборов'], ['app', 'Отключает с прибором']],
  off: [['hold', 'Питание есть'], ['trip', 'Нет питания']]
};

export const markLabel = (sym: CallSym, m: CallMark | undefined): string => CALL_MARKS[sym].find(x => x[0] === m)?.[1] ?? 'не проверена';

export interface CallFinding {
  id: string;
  k: 'ok' | 'warn' | 'bad';
  title: string;
  text: string;
  ref: string;
  line?: string;
}

export interface CallVerdict {
  status: 'none' | 'found' | 'clear';
  label: string;
  checked: number;
  total: number;
  findings: CallFinding[];
}

const nameOf = (l: Line, no: string): string => no + ' ' + (l.name.trim() || 'Группа') + ((l.zone ?? '').trim() ? ' · ' + (l.zone ?? '').trim() : '');

const measNum = (key: 'ins' | 'leak', v: string | undefined): number | null => {
  if (!v || fieldErr(key, v)) return null;
  const n = pn(v, NaN);
  return Number.isFinite(n) ? n : null;
};

export function callVerdict(c: Call | undefined, a: Calc): CallVerdict {
  const all = numbered(a);
  const lines = all.map(q => q.x.l);
  const total = lines.length;
  if (!c) return { status: 'none', label: 'Нет данных вызова', checked: 0, total, findings: [] };
  const out: CallFinding[] = [];
  let checked = 0;
  lines.forEach((l, i) => {
    const g = c.lines?.[l.id];
    if (!g) return;
    if (g.m) checked++;
    const nm = nameOf(l, all[i].doc);
    const ins = measNum('ins', g.ins);
    if (g.m === 'trip') out.push({ id: 'trip-' + l.id, k: 'bad', line: l.id, title: nm, text: c.sym === 'off' ? 'Нет питания: ищите обрыв или подгоревший контакт по цепочке от щитка.' : 'Отключает без приборов: неисправность в проводке группы' + (ins === null ? ', нужен замер изоляции.' : '.'), ref: '' });
    if (g.m === 'app') out.push({ id: 'app-' + l.id, k: 'warn', line: l.id, title: nm, text: 'Отключает с прибором' + (g.app ? ' «' + g.app.trim() + '»' : '') + ': проверьте прибор и его шнур, без него группа исправна.', ref: '' });
    if (ins !== null) {
      if (ins < INS_MIN_MOHM) out.push({ id: 'ins-' + l.id, k: 'bad', line: l.id, title: nm, text: 'Сопротивление изоляции ' + fs(ins) + ' МОм меньше ' + fs(INS_MIN_MOHM) + ' МОм: найдите и замените повреждённый участок.', ref: 'ТКП 339-2022, п. 4.4.26.1, табл. 4.4.46' });
      else out.push({ id: 'ins-' + l.id, k: 'ok', line: l.id, title: nm, text: 'Сопротивление изоляции ' + fs(ins) + ' МОм, не меньше ' + fs(INS_MIN_MOHM) + ' МОм.', ref: 'ТКП 339-2022, п. 4.4.26.1, табл. 4.4.46' });
    }
    const leak = measNum('leak', g.leak);
    const r = all[i].x.r;
    if (leak !== null && r.rcd && r.leakLim > 0) {
      out.push(leak > r.leakLim
        ? { id: 'leak-' + l.id, k: 'warn', line: l.id, title: nm, text: 'Ток утечки ' + fs(leak) + ' мА больше трети уставки УЗО (' + fmt(r.leakLim, 1) + ' мА): возможны ложные отключения.', ref: 'СН 4.04.01-2019, п. 16.3.7' }
        : { id: 'leak-' + l.id, k: 'ok', line: l.id, title: nm, text: 'Ток утечки ' + fs(leak) + ' мА, не больше трети уставки УЗО (' + fmt(r.leakLim, 1) + ' мА).', ref: 'СН 4.04.01-2019, п. 16.3.7' });
    }
  });
  const marked = lines.filter(l => c.lines?.[l.id]?.m);
  if (c.sym === 'rcd' && total > 0 && marked.length === total && marked.every(l => c.lines?.[l.id]?.m === 'hold')) {
    out.push({ id: 'sum', k: 'warn', title: 'Все группы держат по одной', text: 'Отключение идёт от суммы утечек или от связи нулей между группами: замерьте утечку каждой группы и проверьте, что N групп разных УЗО не соединены.', ref: 'СН 4.04.01-2019, п. 16.3.7' });
  }
  const causes = CALL_CAUSES.filter(x => c.causes?.includes(x.id));
  causes.forEach(x => out.push({ id: 'cause-' + x.id, k: 'bad', title: 'Причина', text: x.text + '.', ref: '' }));
  const bad = out.some(f => f.k !== 'ok');
  const status = causes.length || bad ? 'found' : (checked || out.length ? 'clear' : 'none');
  const label = status === 'none' ? 'Отметьте группы' : causes.length ? 'Причина найдена' : bad ? 'Есть подозрения' : 'Неисправность не найдена';
  return { status, label, checked, total, findings: out.sort((p, q) => rank(p.k) - rank(q.k)) };
}

const rank = (k: CallFinding['k']): number => (k === 'bad' ? 0 : k === 'warn' ? 1 : 2);

export const callStarted = (c: Call | undefined): boolean => !!c && (!!c.lines || !!c.causes || !!c.done || !!c.date);
