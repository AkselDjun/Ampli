import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { stageNext } from '../../core/stage';
import { projNext } from '../../core/projlist';
import { newProject } from '../../core/project';
import { contentFor, defaultCfg, mkLine } from '../../core/templates';
import { pulse, stageCtx } from '../../core/todo';
import type { Cfg, Line } from '../../core/types';

const cfg = (o: Partial<Cfg> = {}): Cfg => ({ ...defaultCfg(), ko: 1, ...o });
const stove = (): Line[] => [mkLine('Плита', 'power', 8, [['Варочная панель', 7000, 1]])];
const next = (lines: Line[], c: Cfg) => {
  const a = calcAll(lines, c);
  return { a, ...stageNext(0, stageCtx(a)) };
};

describe('следующий шаг на этапе «Расчёт»', () => {
  it('при мощности больше выделенной называет разницу и ведёт в «Параметры сети»', () => {
    const r = next(stove(), cfg({ alloc: 5 }));
    expect(r.next).toBe('Мощность больше выделенной на 2 кВт. Исправьте до отправки сметы');
    expect(r.act).toEqual({ label: 'Параметры сети', sheet: 'network' });
  });

  it('без выделенного запаса, но без нарушений ведёт в смету', () => {
    const r = next(stove(), cfg({ alloc: 7 }));
    expect(r.next).toBe('Нарушений нет: отправьте смету заказчику');
    expect(r.act?.sheet).toBe('estimate');
  });

  it('при нарушении в группе открывает эту группу', () => {
    const lines = [mkLine('Свет', 'light', 10, [['Люстра', 60, 1]]), mkLine('Проточный нагреватель', 'power', 10, [['Проточный нагреватель', 20000, 1]])];
    const r = next(lines, cfg({ alloc: 100 }));
    expect(r.a.rows[1].r.status).toBe('bad');
    expect(r.next).toContain('Исправьте');
    expect(r.act).toEqual({ label: 'Открыть группу 02', sheet: 'group', group: lines[1].id });
  });

  it('пока есть хоть одно нарушение проекта, не пишет «Нарушений нет»', () => {
    for (const alloc of [1, 5, 9, 12, 15]) {
      for (const k of ['studio', 'k1', 'k2', 'k3', 'house'] as const) {
        const t = contentFor(k, true);
        const a = calcAll(t.lines, { ...t.cfg, alloc });
        const s = stageNext(0, stageCtx(a)).next;
        expect(s.startsWith('Нарушений нет'), k + ' ' + alloc).toBe(pulse(a).bad === 0);
      }
    }
  });

  it('просит уточнить типовые длины до отправки сметы', () => {
    const l = stove().map(x => ({ ...x, lenTyp: true as const }));
    expect(next(l, cfg()).next).toBe('Нарушений нет. До отправки сметы уточните длину: 1 группа');
  });

  it('в списке проектов тоже видно превышение мощности', () => {
    const p = newProject({ sample: false, cfg: cfg({ alloc: 5 }), lines: stove() }, 'Кв. 5');
    expect(projNext(p, Date.now())).toEqual({ text: 'Мощность больше выделенной на 2 кВт. Исправьте до отправки сметы', tone: 'bad' });
  });
});
