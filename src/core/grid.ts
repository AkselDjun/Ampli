import type { Calc, Project } from './types';
import { isHeat } from './norms';
import { appW } from './calc';
import { GEN_NAME } from './gensock';
import { protocolRows } from './protocol';
import type { Grid, GridStep } from './svcdata';
import { allRows } from './boards';

export type { Grid, GridStep, GridText } from './svcdata';
export { GRID_CATS, GRID_CAT_DEF, GRID_TEXT_MAX, gridSetStep, gridSetText, normGrid } from './svcdata';

export interface GridStepDef {
  id: GridStep;
  title: string;
  hint: string;
}

export const GRID_STEPS: GridStepDef[] = [
  { id: 'ask', title: 'Обращение в РЭС', hint: 'Место дома, одна или три фазы и расчётная нагрузка. Печатается здесь из расчёта.' },
  { id: 'tu', title: 'Технические условия получены', hint: 'Впишите номер, дату и разрешённую мощность в «Данные для документов»: они попадут в комплект.' },
  { id: 'proj', title: 'Проект электроснабжения', hint: 'Ampli даёт расчёт, схему А3 и перечень приёмников. Если ТУ требуют проект проектной организации, заказывайте его по этим данным.' },
  { id: 'mount', title: 'Монтаж', hint: 'Отмечается сам на этапе «Монтаж».' },
  { id: 'meas', title: 'Электроизмерения', hint: 'Отмечается сам, когда измерены все группы. Протокол печатается в «Приёмке».' },
  { id: 'bal', title: 'Акт разграничения балансовой принадлежности', hint: 'Оформляет РЭС после монтажа ввода.' },
  { id: 'gegn', title: 'Акт осмотра (допуска) в Госэнергогазнадзоре', hint: 'Заявление и комплект документов: расчётная схема, перечень приёмников, заземление, протокол.' },
  { id: 'deal', title: 'Договор электроснабжения и подключение', hint: 'Заключается с энергоснабжающей организацией после допуска.' }
];

export interface GridStepState extends GridStepDef {
  done: boolean;
  auto: boolean;
}

export function gridSteps(p: Project, a: Calc): GridStepState[] {
  const rows = protocolRows(a);
  const measured = rows.length > 0 && rows.every(r => r.verdict !== 'none');
  const auto: Partial<Record<GridStep, boolean>> = {
    tu: !!(p.grid?.tuNo && p.grid.tuDate),
    mount: (p.stage ?? 0) >= 2,
    meas: measured
  };
  return GRID_STEPS.map(s => {
    const a1 = !!auto[s.id];
    return { ...s, auto: a1, done: a1 || !!p.grid?.done?.[s.id] };
  });
}

export const COOK_RX = /плит|(?<![а-яё])варочн|духов|жарочн/i;

export interface Receiver {
  name: string;
  n: number;
  kw: number;
}

export interface GridLoad {
  P: number;
  inst: number;
  heat: number;
  cook: number;
  ask: number;
  phases: 1 | 3;
  receivers: Receiver[];
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

export function gridLoad(a: Calc): GridLoad {
  const map = new Map<string, Receiver>();
  let heat = 0;
  let cook = 0;
  const add = (name: string, n: number, w: number): void => {
    const key = name.toLowerCase();
    const cur = map.get(key) ?? { name, n: 0, kw: 0 };
    cur.n += n;
    cur.kw += w / 1000;
    map.set(key, cur);
  };
  allRows(a).forEach(({ l, r }) => {
    if (l.feed) return;
    const sockW = r.pInst - l.apps.reduce((s, app) => s + appW(app), 0);
    if (sockW > 0) add(GEN_NAME, r.sockets, sockW);
    l.apps.forEach(app => {
      const w = appW(app);
      if (w <= 0) return;
      const name = app.name.trim() || 'Прибор';
      add(name, Math.max(1, Math.round(Number(app.n) || 1)), w);
      if (isHeat(name)) heat += w / 1000;
      else if (COOK_RX.test(name)) cook += w / 1000;
    });
  });
  const all = [...map.values()].reduce((s, r) => s + r.kw, 0);
  const share = all > 0 ? Math.min(1, a.P / 1000 / all) : 0;
  const P = round1(a.P / 1000);
  const heatPart = Math.min(P, round1(heat * share));
  const receivers = [...map.values()].map(r => ({ ...r, kw: Math.round(r.kw * 1000) / 1000 })).sort((p, q) => q.kw - p.kw);
  return {
    P,
    inst: round1(a.sumInst / 1000),
    heat: heatPart,
    cook: Math.min(round1(P - heatPart), round1(cook * share)),
    ask: Math.ceil(P),
    phases: a.c.supply,
    receivers
  };
}

export const gridStarted = (g: Grid | undefined): boolean => !!g && Object.keys(g).length > 0;
