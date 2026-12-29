import { TYPES } from './norms';
import type { Part } from './partdata';
import { devOf, inputOf, isTouched, lenOf, lineName, pointsOf } from './partcheck';
import { draftPoints } from './partedit';
import { isDone, partSteps, stepLeft } from './partsteps';

export type NextK = 'confirm' | 'acts' | 'line' | 'panel' | 'len' | 'apps' | 'plan' | 'steps' | 'report';

export interface PartNext {
  k: NextK;
  label: string;
  id?: string;
  zone?: string;
}

const workNext = (p: Part): PartNext => {
  const steps = partSteps(p);
  const left = stepLeft(p, steps).length;
  return left ? { k: 'steps', label: left === steps.length ? 'Начать работы' : 'Продолжить: осталось ' + left } : { k: 'report', label: 'Открыть отчёт' };
};

export function nextOf(p: Part): PartNext | null {
  if (p.scen === 'fault' && !p.fault?.fix && !isDone(p, 'find')) return { k: 'steps', label: 'Искать неисправность' };
  if (p.scen === 'fault' && !p.lines.some(l => isTouched(p, l)) && !p.devs.some(d => d.act !== 'keep')) return workNext(p);
  if (p.scen === 'panel' && p.devs.length < 2) return { k: 'panel', label: 'Вписать автоматы щитка' };
  const [draft] = draftPoints(p);
  if (draft) return { k: 'confirm', zone: draft.zone, label: 'Подтвердить точки' };
  if (p.scen !== 'panel' && p.scen !== 'fault' && p.lines.length > 0 && !p.lines.some(l => isTouched(p, l)) && !p.devs.some(d => d.act !== 'keep')) return { k: 'acts', label: 'Выбрать, что меняем' };
  const old = p.lines.find(l => l.act === 'keep' && l.sure === 'no' && isTouched(p, l));
  if (old) return { k: 'line', id: old.id, label: 'Осмотреть линию «' + lineName(old) + '»' };
  if (inputOf(p) === undefined || p.lines.some(l => l.act !== 'new' && !devOf(p, l) && (p.scen === 'panel' || isTouched(p, l)))) return { k: 'panel', label: inputOf(p) === undefined ? 'Вписать вводной автомат' : 'Вписать автоматы линий' };
  const fresh = p.lines.filter(l => l.act === 'new' || l.act === 'swap');
  const bare = fresh.find(l => !l.apps.length && l.type !== 'socket');
  if (bare) return { k: 'apps', id: bare.id, label: 'Вписать приборы: ' + (bare.name.trim() || TYPES[bare.type].label) };
  const short = fresh.find(l => !lenOf(l));
  if (short) return { k: 'len', id: short.id, label: 'Вписать длину: ' + lineName(short) };
  const ext = p.lines.find(l => l.act === 'keep' && l.sure !== 'no' && pointsOf(p, l).some(q => (q.act === 'move' || q.act === 'new') && q.m === undefined));
  if (ext) return { k: 'len', id: ext.id, label: 'Вписать метры: ' + lineName(ext) };
  if (p.tier) return workNext(p);
  return p.lines.length || p.panel.swap ? { k: 'plan', label: 'Сравнить варианты' } : null;
}
