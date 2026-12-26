import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { fixFor } from '../../core/fixes';
import type { Fix } from '../../core/fixes';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';
import type { Cfg, Line, Project } from '../../core/types';

const proj = (l: Line, cfg: Partial<Cfg> = {}): Project => newProject({ sample: false, cfg: { ...defaultCfg(), ko: 1, ...cfg }, lines: [l] }, 'Квартира');

function press(p: Project, l: Line, fix: Fix | null): Project {
  const s = init({ list: [p], cur: p.id });
  const act = fix?.act;
  if (!act) return p;
  if (act.k === 'len') return cur(reducer(s, { t: 'lineField', id: l.id, field: 'len', value: act.len }));
  if (act.k === 'curve') return cur(reducer(s, { t: 'lineDev', id: l.id, field: 'curve', value: act.curve }));
  if (act.k === 'wet') return cur(reducer(s, { t: 'lineWet', id: l.id, wet: true }));
  return cur(reducer(s, { t: 'splitLine', id: l.id, mode: act.k }));
}

const all = (p: Project) => calcAll(p.lines, p.cfg, p);

describe('быстрое исправление убирает своё замечание и не создаёт нарушения', () => {
  it('УЗО помещения меньше автомата нельзя исправить сокращением линии', () => {
    const p = proj({ ...mkLine('Плита', 'power', 15, [['Электроплита', 7000, 1]]), zone: 'Кухня' }, { uzoSet: { Кухня: { In: 25 } } });
    const a = all(p);
    expect(a.rows[0].r.notes.join(' ')).toContain('Возьмите УЗО на 32 А');
    const fix = fixFor(p.lines[0], a.rows[0].r, a.c);
    const b = all(press(p, p.lines[0], fix));
    expect(fix?.act ? b.rows[0].r.status : 'ok', fix?.text).toBe('ok');
  });

  it('малая отключающая способность не выдаётся за слишком длинную линию', () => {
    const p = proj({ ...mkLine('Плита', 'power', 15, [['Электроплита', 6000, 1], ['Вытяжка', 200, 1]]), dev: { icu: 4.5 } }, { zs: 0.05 });
    const a = all(p);
    expect(a.rows[0].r.notes).toHaveLength(1);
    expect(a.rows[0].r.notes[0]).toContain('Отключающая способность 4,5 кА');
    expect(fixFor(p.lines[0], a.rows[0].r, a.c)?.text ?? '').not.toContain('слишком длинная');
  });

  it('«Поставить кривую C» не превращает исправную группу в нарушение', () => {
    const p = proj({ ...mkLine('Сварка', 'power', 15, [['Сварочный аппарат', 5000, 1]]), dev: { curve: 'B' } }, { obj: 'house', sip: 10, zs: 1 });
    const a = all(p);
    expect(a.rows[0].r.status).not.toBe('bad');
    const fix = fixFor(p.lines[0], a.rows[0].r, a.c);
    const b = all(press(p, p.lines[0], fix));
    expect(b.rows[0].r.status, b.rows[0].r.notes.join(' ')).not.toBe('bad');
  });

  it('группа, вынесенная кнопкой «Вынести», остаётся в своём помещении', () => {
    const p = proj({ ...mkLine('Розетки', 'socket', 10, [['Чайник', 3000, 1], ['Утюг', 2200, 1]]), zone: 'Кухня' });
    const a = all(p);
    const fix = fixFor(p.lines[0], a.rows[0].r, a.c);
    expect(fix?.label).toBe('Вынести');
    const q = press(p, p.lines[0], fix);
    expect(q.lines).toHaveLength(2);
    expect(q.lines.map(l => l.zone ?? '')).toEqual(['Кухня', 'Кухня']);
    expect(all(q).uzos.map(u => u.zone)).toEqual(['Кухня']);
  });
});
