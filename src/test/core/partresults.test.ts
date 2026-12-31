import { expect, it } from 'vitest';
import { normPart } from '../../core/partdata';
import type { Part } from '../../core/partdata';
import { checkLine, fitIn } from '../../core/partcheck';
import { expandPart, patchLine } from '../../core/partedit';
import { applyTier, compareTiers, isStale, untier } from '../../core/partoptions';
import { partMiss, partSpec, slotName } from '../../core/partcost';
import { panelSlots } from '../../core/partpanel';
import { newProject } from '../../core/project';
import { calcAll } from '../../core/calc';
import { buildSpec } from '../../core/spec';
const base = (line: object, extra: object = {}): Part => normPart({ scen: 'room', rooms: [{ id: 'r', name: 'Кухня', on: true }], net: { supply: 1, sure: 'yes', metal: 'cu', sec: 6 }, panel: { sure: 'yes', box: 24, type: 'mod' }, points: [], lines: [{ id: 'l', name: 'Розетки', type: 'socket', zone: 'Кухня', sure: 'yes', act: 'keep', cable: { metal: 'cu', sec: 2.5, pe: 'yes', len: 10 }, apps: [{ name: 'Чайник', w: 2000, n: 1, was: true }], ...line }], devs: [{ id: 'i', kind: 'in', In: 25, sure: 'yes', act: 'keep', mod: 2 }, { id: 'd', kind: 'mcb', In: 16, curve: 'C', sure: 'yes', act: 'keep', mod: 1, line: 'l' }], ...extra }) as Part;

it('обычный автомат после расширения не становится дифавтоматом «уже стоит»', () => {
  const pr = newProject(expandPart(base({})), 'x');
  const a = calcAll(pr.lines, pr.cfg);
  const names = buildSpec(a).map(x => x.name).join('\n');
  expect(a.rows[0].r.rcbo).toBe(false);
  expect(names).toMatch(/УЗО/);
  expect(names).not.toMatch(/Автомат 1P/);
});

it('выбранный вариант не устаревает от перезагрузки', () => {
  const t = applyTier(base({ cable: { metal: 'al', sec: 2.5, pe: 'no', len: 10 }, len: 12 }), 'opt');
  expect(isStale(t)).toBe(false);
  expect(isStale(normPart(JSON.parse(JSON.stringify(t))) as Part)).toBe(false);
});

it('в смете нет аппарата без номинала', () => {
  const p = base({ act: 'new', type: 'power', len: 10, apps: [{ name: 'Электрокотёл', w: 24000, n: 1 }] });
  expect(partSpec(p).map(x => x.name).join()).not.toMatch(/null|Дифавтомат|C16/);
  expect(partMiss(p)).toContain('Щиток: номинал нового аппарата');
  const slot = panelSlots(p, 'now').find(s => s.line);
  expect(slot && slotName(p, slot)).toBe('Дифавтомат, номинал не подобран');
});

it('алюминий 10 мм² на трёх фазах не даёт Infinity', () => {
  const p = base({ type: 'power', three: true, cable: { metal: 'al', sec: 10 } }, { net: { supply: 3 } });
  expect(checkLine(p, p.lines[0]).rows.map(r => r.text).join()).not.toMatch(/Infinity/);
});

it('состав варианта не зависит от того, какой вариант нажимали раньше', () => {
  const p = base({ cable: { metal: 'al', sec: 2.5, pe: 'no', len: 10 }, len: 12, apps: [{ name: 'Чайник', w: 2000, n: 1, was: true }, { name: 'Духовой шкаф', w: 3000, n: 1 }] });
  const names = (q: Part) => q.lines.map(l => l.act + ' ' + l.name + ' ' + l.apps.map(a => a.name)).join('; ') + ' | ' + q.devs.map(d => d.kind + d.act).join();
  const direct = names(applyTier(p, 'opt'));
  expect(names(applyTier(applyTier(p, 'min'), 'opt'))).toBe(direct);
  expect(compareTiers(applyTier(p, 'min'), () => 0).map(v => v.fresh.join()).join('/')).toBe(compareTiers(p, () => 0).map(v => v.fresh.join()).join('/'));
});

const heater = (): Part => base({ apps: [{ name: 'Чайник', w: 2000, n: 1, was: true }, { name: 'Водонагреватель', w: 2000, n: 1 }] }, { points: [{ id: 'q', zone: 'Кухня', k: 'o', act: 'swap', sure: 'yes', n: 1, name: 'Водонагреватель', line: 'l', m: 4 }] });

it('своя линия, которую добавил вариант, убирается вместе с ним', () => {
  const p = heater();
  const t = applyTier(p, 'min');
  expect(t.lines).toHaveLength(2);
  expect(t.points[0]).toMatchObject({ act: 'new', line: t.lines[1].id });
  const { tier: _t, ...back } = untier(t);
  void _t;
  expect(back).toEqual(p);
  const saved = normPart(JSON.parse(JSON.stringify(t))) as Part;
  expect(saved).toEqual(t);
  expect(untier(saved)).toEqual(p);
});

it('линия варианта, которую дополнил электрик, остаётся и не просит пересчёта', () => {
  const t = applyTier(heater(), 'min');
  const own = patchLine(t, t.lines[1].id, { len: 14 });
  expect(isStale(own)).toBe(false);
  expect(untier(own).lines[1]).toMatchObject({ act: 'new', len: 14, name: 'Водонагреватель' });
  expect(applyTier(own, 'max').lines.filter(l => l.name === 'Водонагреватель')).toHaveLength(1);
  expect(applyTier(own, 'max').lines[1].len).toBe(14);
});

it('повторный выбор варианта не меняет номера линий, поэтому отметки шагов остаются', () => {
  const t = applyTier(heater(), 'min');
  expect(applyTier(t, 'min').lines.map(l => l.id)).toEqual(t.lines.map(l => l.id));
});

it('изменённые данные по-прежнему просят пересчитать вариант', () => {
  const t = applyTier(base({ cable: { metal: 'al', sec: 2.5, pe: 'no', len: 10 }, len: 12 }), 'opt');
  expect(isStale({ ...t, lines: [...t.lines, { ...t.lines[0], id: 'z', act: 'keep', auto: undefined }] })).toBe(true);
});

it('дифавтомат, который уже стоит, после расширения остаётся дифавтоматом', () => {
  const p = base({}, { devs: [{ id: 'i', kind: 'in', In: 25, sure: 'yes', act: 'keep', mod: 2 }, { id: 'd', kind: 'rcbo', In: 16, ma: 30, curve: 'C', sure: 'yes', act: 'keep', mod: 2, line: 'l' }] });
  const pr = newProject(expandPart(p), 'x');
  const a = calcAll(pr.lines, pr.cfg);
  expect(a.rows[0].r.rcbo).toBe(true);
  expect(buildSpec(a).map(x => x.name).join()).not.toMatch(/Дифавтомат|УЗО/);
});

it('ток кабеля, которого нет в таблице, назван неизвестным и не ведёт к замене', () => {
  const p = base({ type: 'power', three: true, cable: { metal: 'al', sec: 10, pe: 'yes', len: 10 } }, { net: { supply: 3 } });
  const row = checkLine(p, p.lines[0]).rows.find(r => r.id === 'amp');
  expect(row).toMatchObject({ k: 'check', need: 'допустимый ток кабеля' });
  expect(fitIn(p.lines[0])).toBeUndefined();
});
