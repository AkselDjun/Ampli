import type { Acts } from './types';
import { overKw, plural } from './format';

export interface StageAct {
  label: string;
  sheet: 'estimate' | 'work' | 'panel' | 'network' | 'group' | 'nudge';
  tab?: string;
  group?: string;
}

export interface Stage {
  name: string;
  sub: string;
  next: string;
  act?: StageAct;
}

export const STAGES: readonly Stage[] = [
  {
    name: 'Расчёт',
    sub: 'Группы, щиток, проверки',
    next: 'Отправьте смету заказчику',
    act: { label: 'Открыть смету', sheet: 'estimate' }
  },
  {
    name: 'Смета отправлена',
    sub: 'Ждём ответа заказчика',
    next: 'Когда заказчик согласует смету, распечатайте лист сборки и начинайте монтаж',
    act: { label: 'Лист сборки', sheet: 'panel', tab: 'assembly' }
  },
  {
    name: 'Монтаж',
    sub: 'Сборка щитка и прокладка',
    next: 'Пройдите чек-лист и внесите замеры по каждой группе',
    act: { label: 'Открыть замеры', sheet: 'panel', tab: 'meas' }
  },
  {
    name: 'Приёмка',
    sub: 'Замеры, акты, паспорт',
    next: 'Подпишите акты с заказчиком и передайте паспорт щитка',
    act: { label: 'Документы', sheet: 'work', tab: 'docs' }
  },
  {
    name: 'Сдан',
    sub: 'Документы у владельца',
    next: 'Объект сдан. Протокол, акты и паспорт лежат в «Приёмке»'
  }
];

export const SENT_STAGE = 1;
export const HANDOVER_STAGE = 3;

export function normStage(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  const n = Math.min(STAGES.length - 1, Math.floor(v));
  return n > 0 ? n : undefined;
}

export const stageOf = (p: { stage?: number }): number => normStage(p.stage) ?? 0;

const MINSK_DAY_END = 'T23:59:59+03:00';

export function deliveredAt(p: { stage?: number; acts?: Partial<Acts> }, now: number = Date.now()): number | undefined {
  if (stageOf(p) !== STAGES.length - 1) return undefined;
  const at = Date.parse((p.acts?.end ?? '') + MINSK_DAY_END);
  return at <= now ? at : undefined;
}

export const showsStage = (p: { sample: boolean; stage?: number }): boolean => !p.sample || normStage(p.stage) !== undefined;

export interface StageCtx {
  live: number;
  bad: number;
  first?: { group?: { id: string; no: string }; over?: number };
  lens?: number;
  wait?: string;
}

const BAD_W: [string, string, string] = ['нарушение', 'нарушения', 'нарушений'];

function badNext(ctx: StageCtx, till = 'до отправки сметы'): { next: string; act: StageAct } {
  const g = ctx.first?.group;
  if (g) {
    return {
      next: ctx.bad > 1 ? 'Исправьте ' + ctx.bad + ' ' + plural(ctx.bad, BAD_W) + ' ' + till + ', первое в группе ' + g.no : 'Исправьте нарушение в группе ' + g.no + ' ' + till,
      act: { label: 'Открыть группу ' + g.no, sheet: 'group', group: g.id }
    };
  }
  const over = ctx.first?.over;
  const what = over ? 'Мощность больше выделенной на ' + overKw(over) + '. Исправьте' : 'Исправьте ' + (ctx.bad > 1 ? ctx.bad + ' ' : '') + plural(ctx.bad, BAD_W) + ' щитка';
  return { next: what + ' ' + till, act: { label: 'Параметры сети', sheet: 'network' } };
}

export function stageNext(n: number, ctx: StageCtx): { next: string; act?: StageAct } {
  const st = STAGES[n] ?? STAGES[0];
  if (n === SENT_STAGE && ctx.wait) return { next: ctx.wait + '. Напомните заказчику', act: { label: 'Напомнить', sheet: 'nudge' } };
  if (n === HANDOVER_STAGE && ctx.bad) return badNext(ctx, 'до сдачи объекта');
  if (st !== STAGES[0]) return { next: st.next, act: st.act };
  if (!ctx.live) return { next: 'Впишите приборы в группы' };
  if (ctx.bad) return badNext(ctx);
  if (ctx.lens) return { next: 'Нарушений нет. До отправки сметы уточните длину: ' + ctx.lens + ' ' + plural(ctx.lens, ['группа', 'группы', 'групп']), act: st.act };
  return { next: 'Нарушений нет: отправьте смету заказчику', act: st.act };
}
