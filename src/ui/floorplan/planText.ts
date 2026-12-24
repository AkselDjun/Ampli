import type { Line } from '../../core/types';
import type { PlanMark, SitePlan } from '../../core/planpoints';
import type { RouteGap, RouteResult } from '../../core/floorplan';
import { isRoute } from '../../core/floorplan';
import { NB, fmt, pn } from '../../core/format';
import type { Tool } from './PlanCanvas';

const OF_MARK: Record<PlanMark, string> = { s: 'розетки', w: 'выключателя', l: 'светильника', o: 'вывода кабеля' };

export const isMark = (t: Tool): t is PlanMark => t === 's' || t === 'w' || t === 'l' || t === 'o';

export const metresText = (m: number): string => fmt(m, 1) + NB + 'м';

export function hintText(tool: Tool, ends: number, no: string, panel: string): string {
  if (tool === 'scale') return ends === 0 ? 'Нажмите на начало отрезка, длину которого вы знаете: стены или проёма' : ends === 1 ? 'Теперь нажмите на конец отрезка' : 'Впишите длину отрезка в метрах';
  if (tool === 'panel') return 'Нажмите на место, где стоит ' + panel;
  if (tool === 'riser') return 'Нажмите на место стояка. Он нужен на каждом этаже';
  if (isMark(tool)) return no ? 'Нажмите на место ' + OF_MARK[tool] + ' группы ' + no : 'Добавьте группу, чтобы ставить её точки';
  return 'Нажмите на точку, чтобы изменить её. Приближайте план колесом или двумя пальцами';
}

export function wallHint(tool: Tool, image: boolean, rooms: boolean, join: string, ends = 0): string {
  if (tool === 'room') {
    if (join) return (image ? 'Нажмите рядом с помещением или протяните' : 'Протяните рядом') + ' прямоугольник: он присоединится к «' + join + '»';
    return image ? 'Нажмите внутрь помещения: стены найдутся по снимку. Не нашлись, протяните прямоугольник' : 'Протяните прямоугольник от угла до угла помещения';
  }
  if (tool === 'path') return ends < 1 ? 'Нажмите на первый угол комнаты, затем на остальные по порядку' : ends < 3 ? 'Нажмите на следующий угол комнаты' : 'Нажмите на следующий угол. Чтобы закончить, нажмите на первый';
  if (tool === 'door' || tool === 'win') return rooms ? 'Нажмите на стену, где ' + (tool === 'door' ? 'дверь' : 'окно') : 'Сначала обведите помещение, потом ставьте двери и окна';
  return 'Нажмите на помещение, чтобы изменить его. Углы и проёмы можно перетащить';
}

export const wallPlace = (tool: 'room' | 'path' | 'door' | 'win', image: boolean): string =>
  tool === 'path' ? 'Поставить угол в центре' : tool === 'room' ? (image ? 'Найти стены вокруг центра' : 'Добавить помещение 3 × 3 м в центре') : tool === 'door' ? 'Поставить дверь у центра' : 'Поставить окно у центра';

const GAP: Record<RouteGap, string> = { points: 'нет точек', scale: 'нет масштаба', panel: 'нет щитка', riser: 'нет стояка' };

export function gapText(r: RouteResult | undefined, plan: SitePlan): string {
  if (!r || isRoute(r)) return '';
  const lv = r.lv === undefined || plan.levels.length < 2 ? '' : ': ' + plan.levels[r.lv].name;
  return GAP[r.gap] + lv;
}

export const isManual = (l: Line, r: RouteResult | undefined): boolean => !l.byPlan && isRoute(r);

export const cableOf = (l: Line): number => pn(l.len, 0) + (l.byPlan?.br ?? []).reduce((s, m) => s + m, 0);
