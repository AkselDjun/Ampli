import { describe, expect, test } from 'vitest';
import { newPart } from '../../core/partdata';
import type { Part } from '../../core/partdata';
import { addBreaker, addDev, addLine, bindDev, patchDev, patchLine, setActs, startPart } from '../../core/partedit';
import { devName, panelSlots } from '../../core/partpanel';
import { nextOf } from '../../core/partnext';
import { panelAfter } from '../../core/partcheck';
import { withPhotos } from '../../core/photos';

const base = (): Part => {
  let p = addDev(newPart('room'), { kind: 'in', In: 40 });
  p = addLine(p, { name: 'Свет', type: 'light', zone: 'Кухня', act: 'keep' });
  p = addLine(p, { name: 'Розетки', type: 'socket', zone: 'Кухня', act: 'keep' });
  p = addBreaker(addBreaker(p, 16), 25);
  p = bindDev(bindDev(p, p.devs[1].id, p.lines[0].id), p.devs[2].id, p.lines[1].id);
  return p;
};

describe('щиток частичных работ', () => {
  test('«Сейчас» показывает только то, что уже стоит', () => {
    const p = addDev(base(), { kind: 'rcd', In: 40, ma: 30, act: 'new' });
    expect(panelSlots(p, 'was').map(s => [s.label, s.no])).toEqual([['40', ''], ['16', '01'], ['25', '02']]);
  });

  test('«После» убирает снятое, меняет автомат и добавляет новые линии', () => {
    let p = base();
    p = setActs(p, { lines: [p.lines[0].id] }, 'off');
    p = addLine(p, { name: 'Варочная панель', type: 'power', zone: 'Кухня', act: 'new', apps: [{ name: 'Варочная панель', w: 7200, n: 1 }] });
    p = patchLine(p, p.lines[2].id, { len: 8 });
    const now = panelSlots(p, 'now');
    expect(now.map(s => [s.no, s.act])).toEqual([['', 'keep'], ['02', 'keep'], ['03', 'new']]);
    expect(Number(now[2].label.slice(1))).toBeGreaterThanOrEqual(32);
    expect(now.reduce((s, x) => s + x.mod, 0)).toBe(panelAfter(p).used);
  });

  test('места в обоих видах сходятся с расчётом', () => {
    const p = patchDev(base(), base().devs[0].id, {});
    expect(panelSlots(p, 'was').reduce((s, x) => s + x.mod, 0)).toBe(panelAfter(p).was);
  });

  test('неизвестный и неподтверждённый номинал не выдаётся за осмотр', () => {
    let p = addBreaker(base(), undefined);
    expect(panelSlots(p, 'was')[3]).toMatchObject({ label: '?', draft: false });
    p = patchDev(p, p.devs[1].id, { sure: 'no' });
    expect(panelSlots(p, 'was')[1]).toMatchObject({ label: '16', draft: true });
  });

  test('аппарат называется по виду и номиналу', () => {
    expect(devName({ id: '1', kind: 'mcb', act: 'keep', sure: 'yes', In: 16, curve: 'C', mod: 1 })).toBe('Автомат C16');
    expect(devName({ id: '1', kind: 'rcd', act: 'keep', sure: 'yes', In: 40, ma: 30, mod: 2 })).toBe('УЗО 40 А, 30 мА');
    expect(devName({ id: '1', kind: 'in', act: 'keep', sure: 'no', mod: 2 })).toBe('Вводной, номинал неизвестен');
  });
});

describe('следующий шаг', () => {
  test('ведёт от черновика к осмотру, щитку и длине', () => {
    let p = startPart({ scen: 'room', room: 'Кухня' });
    expect(nextOf(p)).toMatchObject({ k: 'confirm', zone: 'Кухня' });
    p = { ...p, points: p.points.map(q => ({ ...q, sure: 'yes' as const })) };
    expect(nextOf(p)?.k).toBe('acts');
    p = setActs(p, { lines: [p.lines[0].id] }, 'swap');
    expect(nextOf(p)?.k).toBe('panel');
    p = patchDev(p, p.devs[0].id, { In: 40 });
    p = addBreaker(p, 25);
    p = bindDev(p, p.devs[1].id, p.lines[0].id);
    expect(nextOf(p)).toMatchObject({ k: 'len', id: p.lines[0].id });
    p = patchLine(p, p.lines[0].id, { len: 10 });
    expect(nextOf(p)?.k).toBe('plan');
  });

  test('изменённая старая линия сначала осматривается', () => {
    let p = startPart({ scen: 'add', room: 'Спальня' });
    p = { ...p, points: p.points.map(q => ({ ...q, sure: 'yes' as const })) };
    expect(nextOf(p)).toMatchObject({ k: 'line', id: p.lines[0].id });
  });

  test('замена щитка начинается со щитка', () => {
    expect(nextOf(startPart({ scen: 'panel' }))?.k).toBe('panel');
  });
});

test('копия проекта переносит фото вместе с точками на них', () => {
  const p = startPart({ scen: 'room', room: 'Кухня' });
  const part = { ...p, points: [{ ...p.points[0], photo: 'a', x: 10, y: 20 }, { ...p.points[1], photo: 'b', x: 1, y: 2 }] };
  const out = withPhotos({ photos: [{ id: 'a', tag: 'before' as const, line: 'part:Кухня', note: '', at: 1 }], part }, { a: 'z' });
  expect(out.photos?.[0].id).toBe('z');
  expect(out.part.points[0]).toMatchObject({ photo: 'z', x: 10 });
  expect(out.part.points[1].photo).toBeUndefined();
  expect(out.part.points[1].x).toBeUndefined();
});
