import { describe, expect, it } from 'vitest';
import { calcAll, calcLine, cfgN } from '../../core/calc';
import { lineReserve, reserveLenText, reserveWText } from '../../core/reserve';
import { contentFor, defaultCfg, mkLine } from '../../core/templates';
import type { Cfg, Line } from '../../core/types';

const res = (l: Line, cfg: Partial<Cfg> = {}) => {
  const a = calcAll([l], { ...defaultCfg(), ...cfg });
  return lineReserve(a.rows[0].l, a.rows[0].r, a.c, a.house?.sip.drop ?? 0);
};
const sock = (len: number, w = 2000): Line => mkLine('Розетки', 'socket', len, [['Чайник', w, 1]]);
const S = (l: Line) => calcLine(l, cfgN(defaultCfg()));

describe('запас линии по длине', () => {
  it('на найденной длине сечение прежнее и норма соблюдена, на метр дальше уже нет', () => {
    const l = sock(18);
    const m = res(l)?.len as number;
    expect(m).toBeGreaterThan(18);
    expect(S({ ...l, len: m }).S).toBe(S(l).S);
    expect(S({ ...l, len: m }).status).not.toBe('bad');
    const next = S({ ...l, len: m + 1 });
    expect(next.S !== S(l).S || next.status === 'bad').toBe(true);
  });

  it('называет причину предела: ток КЗ или потерю напряжения', () => {
    expect(res(sock(18))?.by).toBe('kz');
    expect(res(mkLine('Свет', 'light', 10, [['Люстра', 1900, 1]]))?.by).toBe('drop');
  });

  it('отвод до дальней точки входит в расчёт, а запас назван для длины до коробки', () => {
    const l = sock(18);
    const far = { ...l, apps: [{ ...l.apps[0], br: 6 }] };
    expect(res(far)?.len).toBe((res(l)?.len as number) - 6);
  });

  it('в частном доме учтена потеря напряжения на вводе от опоры', () => {
    const l = mkLine('Свет', 'light', 10, [['Люстра', 1900, 1]]);
    const a = calcAll([l], defaultCfg());
    const free = lineReserve(l, a.rows[0].r, a.c, 0)?.len as number;
    const fed = lineReserve(l, a.rows[0].r, a.c, 1.5)?.len as number;
    expect(fed).toBeLessThan(free);
    expect(lineReserve(l, a.rows[0].r, a.c, 3)).toBeNull();
  });

  it('на пределе отмечает край, когда ни метра в запасе нет', () => {
    const m = res(sock(18))?.len as number;
    expect(res(sock(18))?.edge).toBe(false);
    expect(res(sock(m))).toMatchObject({ len: m, edge: true });
  });

  it('без приборов, без длины и при нарушении запаса нет', () => {
    expect(res(mkLine('Пусто', 'socket', 10, []))).toBeNull();
    expect(res(sock(0))).toBeNull();
    expect(res(sock(18), { zs: 3 })).toBeNull();
  });

  it('замер петли не завышает длину: предел считается от параметров сети', () => {
    expect(res({ ...sock(18), meas: { zs: '0,2' } })?.len).toBe(res(sock(18))?.len);
  });
});

describe('запас по мощности', () => {
  it('с добавленной мощностью автомат и сечение прежние, загрузка не выше 90 %', () => {
    const l = sock(18);
    const w = res(l)?.w as number;
    expect(w).toBeGreaterThan(0);
    expect(w % 100).toBe(0);
    const r = S({ ...l, apps: [...l.apps, { ...l.apps[0], id: 'x', w }] });
    expect(r.In).toBe(S(l).In);
    expect(r.S).toBe(S(l).S);
    expect(r.load).toBeLessThanOrEqual(0.9);
  });

  it('загруженная группа запаса по мощности не имеет', () => {
    expect(res(sock(18, 3500))?.w).toBe(0);
  });
});

it('во всех шаблонах запас не меньше текущей длины', () => {
  for (const k of ['k1', 'k2', 'k3', 'house'] as const) {
    const t = contentFor(k, true);
    const a = calcAll(t.lines, t.cfg);
    a.rows.filter(x => !x.r.empty && x.r.status === 'ok').forEach(x => {
      expect(lineReserve(x.l, x.r, a.c, a.house?.sip.drop ?? 0)?.len).toBeGreaterThanOrEqual(Number(x.l.len));
    });
  }
});

describe('тексты запаса', () => {
  it('называют сечение, длину и причину', () => {
    const a = calcAll([sock(18)], defaultCfg());
    const r = a.rows[0].r;
    expect(reserveLenText(r, { len: 53, by: 'kz', w: 0 })).toBe('Кабеля 2,5 мм² хватит до 53 м. Дальше ток КЗ станет мал для C16.');
    expect(reserveLenText(r, { len: 53, by: 'drop', w: 0 })).toBe('Кабеля 2,5 мм² хватит до 53 м. Дальше потеря напряжения превысит 5 %.');
    expect(reserveLenText(r, { len: 18, by: 'kz', w: 0, edge: true })).toBe('Кабель 2,5 мм² на пределе по длине. Дальше ток КЗ станет мал для C16.');
  });

  it('без известного предела текста о длине нет, без запаса нет текста о мощности', () => {
    const r = calcAll([sock(18)], defaultCfg()).rows[0].r;
    expect(reserveLenText(r, { len: 300, by: null, w: 0 })).toBe('');
    expect(reserveWText({ len: 53, by: 'kz', w: 0 })).toBe('');
    expect(reserveWText({ len: 53, by: 'kz', w: 1300 })).toBe('Запас группы 1,3 кВт: автомат и кабель останутся прежними.');
  });
});
