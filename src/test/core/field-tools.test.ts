import { describe, expect, it } from 'vitest';
import { MOD_MM, stickerRows, tapeLabels, tapePx } from '../../core/stickers';
import { CALC_PAGES, cableCalc, cableProject, currentOf, dropCalc, isCalcId, leakCalc, loopCalc, powerOf } from '../../core/calcs';
import { OBS_PRESETS, normObs, obsCounts, normOld, oldStarted, oldVerdict } from '../../core/oldwire';
import { calcAll } from '../../core/calc';
import { buildSpec, haveList } from '../../core/spec';
import { autoQty } from '../../core/labor';
import { findGroups, panelMap } from '../../core/passfind';
import { actPhotos, groupPhotos, photoCaption } from '../../core/photos';
import { normProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line, Photo } from '../../core/types';
import { sampleProject } from '../demo';

describe('labels for tape printers', () => {
  const a = calcAll(sampleProject().lines, sampleProject().cfg);
  const rows = stickerRows(a);

  it('lays out every device by panel rows', () => {
    expect(rows.flat()).toHaveLength(a.devs.length);
    expect(rows.flat()[0]).toMatchObject({ k: 'in', no: 'Ввод', nm: 'Вся квартира' });
    expect(rows.flat().some(c => /^Г\d+$/.test(c.no))).toBe(true);
  });

  it('cuts one strip per row or one label per device sized to the modules', () => {
    const byRow = tapeLabels(rows, 'row');
    expect(byRow).toHaveLength(rows.filter(r => r.length).length);
    expect(byRow[0].mm).toBe(rows[0].reduce((s, c) => s + c.mod, 0) * MOD_MM);
    const byDev = tapeLabels(rows, 'dev');
    expect(byDev).toHaveLength(a.devs.length);
    expect(new Set(byDev.map(l => l.file)).size).toBe(byDev.length);
    expect(byDev.every(l => /^[0-9a-zа-яё.-]+$/i.test(l.file))).toBe(true);
    expect(tapePx(12)).toBe(96);
  });
});

describe('calculators by Belarus norms', () => {
  it('lists six pages with norm references', () => {
    expect(CALC_PAGES.map(p => p.id)).toEqual(['cable', 'drop', 'loop', 'power', 'leak', 'wire']);
    expect(CALC_PAGES.every(p => p.norm.length > 10)).toBe(true);
    expect(isCalcId('loop')).toBe(true);
    expect(isCalcId('x')).toBe(false);
  });

  it('picks the breaker and cable the same way as the project', () => {
    const r = cableCalc({ kw: 3.5, len: 20, kind: 'socket', three: false, method: 'wall', cos: 1 });
    expect(r.In).toBe(16);
    expect(r.S).toBe(2.5);
    const big = cableCalc({ kw: 9, len: 15, kind: 'power', three: true, method: 'wall', cos: 1 });
    expect(big.three).toBe(true);
    expect(big.I).toBeCloseTo(9000 / (Math.sqrt(3) * 400), 1);
  });

  it('turns the calculation into a one-group project', () => {
    const p = cableProject({ kw: 2, len: 12, kind: 'light', three: false, method: 'open', cos: 1 });
    expect(p.lines).toHaveLength(1);
    expect(p.cfg.method).toBe('open');
    expect(calcAll(p.lines, p.cfg).rows[0].r.In).toBe(cableCalc({ kw: 2, len: 12, kind: 'light', three: false, method: 'open', cos: 1 }).In);
  });

  it('converts power and current both ways', () => {
    expect(currentOf(2.3, false, 1)).toBeCloseTo(10, 5);
    expect(powerOf(10, false, 1)).toBeCloseTo(2.3, 5);
    expect(powerOf(currentOf(15, true, 0.8), true, 0.8)).toBeCloseTo(15, 5);
    expect(currentOf(-5, false, 1)).toBe(0);
  });

  it('checks voltage drop against 3 % and 5 %', () => {
    const d = dropCalc({ kw: 3.5, len: 30, S: 2.5, three: false, cos: 1, light: false });
    expect(d.du).toBeCloseTo(2 * 0.0225 * 30 * (3500 / 230) / (2.5 * 230) * 100, 5);
    expect(d.ok).toBe(true);
    const far = dropCalc({ kw: 3.5, len: 120, S: 1.5, three: false, cos: 1, light: true });
    expect(far.ok).toBe(false);
    expect(far.limit).toBeCloseTo(3.1, 5);
    expect(far.minS).toBeGreaterThan(1.5);
  });

  it('checks the fault loop and the longest line', () => {
    const r = loopCalc({ zs: 0.3, len: 25, S: 2.5, In: 16, curve: 'C' });
    expect(r.need).toBe(160);
    expect(r.ok).toBe(r.ik >= 160);
    expect(r.maxLen).not.toBeNull();
    expect(loopCalc({ zs: 0.3, len: (r.maxLen as number) + 1, S: 2.5, In: 16, curve: 'C' }).ok).toBe(false);
    expect(loopCalc({ zs: 2, len: 1, S: 2.5, In: 32, curve: 'D' }).maxLen).toBeNull();
  });

  it('estimates leakage against a third of the RCD setting', () => {
    expect(leakCalc({ len: 100, amps: 10, ma: 30 })).toEqual({ est: 5, limit: 10, ok: true });
    expect(leakCalc({ len: 100, amps: 10, ma: 10 }).ok).toBe(false);
  });
});

describe('old wiring observations', () => {
  it('normalises the list and counts levels', () => {
    const obs = normObs([{ text: '  Скрутка  ', lvl: 'now', where: 'Кухня' }, { text: '' }, { text: 'x', lvl: 'boom' }, 5]);
    expect(obs.map(o => [o.text, o.lvl])).toEqual([['  Скрутка  ', 'now'], ['x', 'fix']]);
    expect(obsCounts(obs)).toEqual({ now: 1, fix: 1, adv: 0, check: 0 });
    expect(OBS_PRESETS.length).toBeGreaterThan(8);
  });

  it('counts as a started survey and turns the verdict red for dangerous items', () => {
    const o = normOld({ obs: [{ text: 'Оплавление', lvl: 'now' }] });
    expect(oldStarted(o)).toBe(true);
    const a = calcAll(sampleProject().lines, sampleProject().cfg);
    const v = oldVerdict(o, a);
    expect(v.status).toBe('bad');
    expect(v.findings.find(f => f.id === 'obs')?.title).toContain('опасно сейчас 1');
    const soft = oldVerdict(normOld({ pe: 'yes', ins: '5', obs: [{ text: 'Нет маркировки', lvl: 'adv' }] }), a);
    expect(soft.findings.find(f => f.id === 'obs')?.k).toBe('warn');
  });
});

describe('what is already installed', () => {
  const lines = (): Line[] => [mkLine('Розетки', 'socket', 20, [['Чайник', 2000, 1]]), mkLine('Свет', 'light', 15, [['Люстра', 200, 1]])];

  it('leaves kept parts out of materials and works', () => {
    const l = lines();
    const before = buildSpec(calcAll(l, defaultCfg()));
    const kept = l.map((x, i) => (i === 0 ? { ...x, have: ['dev', 'cab'] as Line['have'] } : x));
    const a = calcAll(kept, { ...defaultCfg(), haveBox: 'on', haveIn: 'on' });
    const after = buildSpec(a);
    expect(after.some(i => i.name.startsWith('Щиток на'))).toBe(false);
    expect(after.some(i => i.name.startsWith('Вводной автомат'))).toBe(false);
    expect(before.some(i => i.name.startsWith('Щиток на'))).toBe(true);
    expect(after.find(i => i.note.includes('Г1') && i.unit === 'м')).toBeUndefined();
    expect(haveList(a)).toEqual(['корпус щитка', 'вводной автомат', 'аппарат Г1', 'кабель Г1']);
    const q = autoQty(a);
    expect(q.panel).toBe(0);
    expect(q.cable).toBe(15);
  });

  it('keeps the flags through normalisation', () => {
    const p = normProject({ ...sampleProject(), cfg: { ...sampleProject().cfg, haveBox: 'on' }, lines: [{ ...lines()[0], have: ['cab', 'x', 'cab'] }] });
    expect(p?.lines[0].have).toEqual(['cab']);
    expect(p?.cfg.haveBox).toBe('on');
  });
});

describe('passport search', () => {
  const p = sampleProject();
  const a = calcAll(p.lines, p.cfg);

  it('finds groups by room, appliance and number', () => {
    const app = p.lines.flatMap(l => l.apps).find(x => x.name.trim())?.name as string;
    const byApp = findGroups(a, app.toUpperCase());
    expect(byApp.length).toBeGreaterThan(0);
    expect(byApp[0].apps.join(' ').toLowerCase()).toContain(app.toLowerCase());
    expect(findGroups(a, '1')).toHaveLength(1);
    expect(findGroups(a, 'г01')[0].no).toBe('01');
    expect(findGroups(a, '   ')).toEqual([]);
    expect(findGroups(a, 'абракадабра')).toEqual([]);
  });

  it('maps devices to panel rows with group numbers', () => {
    const m = panelMap(a);
    expect(m.flat()).toHaveLength(a.devs.length);
    const hit = findGroups(a, '1')[0];
    expect(m.flat().find(c => c.lid === hit.lid)?.label).toBe('01');
  });
});

describe('photos for the hidden works act', () => {
  it('puts wall photos first, then before photos by room and time', () => {
    const l = [{ ...mkLine('Розетки', 'socket', 10, []), id: 'a', zone: 'Кухня' }, { ...mkLine('Свет', 'light', 10, []), id: 'b', zone: 'Ванная' }];
    const ph: Photo[] = [
      { id: '1', tag: 'before', line: 'a', note: '', at: 3 },
      { id: '2', tag: 'wall', line: 'a', note: '', at: 2 },
      { id: '3', tag: 'before', line: 'b', note: '', at: 1 },
      { id: '4', tag: 'plate', line: 'a', note: '', at: 1 },
      { id: '5', tag: 'old', line: 'o1', note: 'щиток', at: 1 }
    ];
    expect(actPhotos(ph, l).map(x => x.ph.id)).toEqual(['2', '3', '1']);
    expect(actPhotos(ph, l)[0].group).toBe('Г1 Розетки');
    expect(groupPhotos(ph).map(x => x.id)).toEqual(['1', '2', '3', '4']);
    expect(photoCaption(ph[4], l)).toBe('Осмотр · щиток');
  });
});
