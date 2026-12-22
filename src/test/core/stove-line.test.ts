import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { adviceTopics } from '../../core/checks';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Cfg, Line } from '../../core/types';

const run = (name: string, w: number, cfg: Partial<Cfg> = {}, line: Partial<Line> = {}) =>
  calcAll([{ ...mkLine('Кухня', 'power', 7, [[name, w, 1]]), ...line }], { ...defaultCfg(), ...cfg });
const tip = (a: ReturnType<typeof run>) => a.rows[0].r.tips.find(t => t.includes('п. 11.19'));

describe('линия электроплиты в квартире, СН 4.04.01-2019, п. 11.19', () => {
  it('автомат меньше 32 А получает совет с пунктом, а расчёт и статус не меняются', () => {
    const a = run('Электроплита', 5000);
    expect(a.rows[0].r.In).toBe(25);
    expect(a.rows[0].r.status).toBe('ok');
    expect(tip(a)).toContain('не меньше 32 А');
    expect(tip(a)).toContain('сейчас 25 А');
    expect(adviceTopics(a).map(x => x.topic)).toContain('Линия электроплиты меньше 32 А');
  });

  it('узнаёт варочную панель и плиту, но не газовую', () => {
    expect(tip(run('Варочная панель', 4500))).toBeTruthy();
    expect(tip(run('Плита', 5000))).toBeTruthy();
    expect(tip(run('Газовая варочная панель', 100))).toBeUndefined();
    expect(tip(run('Духовой шкаф', 3500))).toBeUndefined();
  });

  it('автомат 32 А, частный дом и плита без мощности совета не получают', () => {
    expect(run('Электроплита', 7000).rows[0].r.In).toBe(32);
    expect(tip(run('Электроплита', 7000))).toBeUndefined();
    expect(tip(run('Электроплита', 5000, { obj: 'house' }))).toBeUndefined();
    expect(tip(run('Электроплита', 0))).toBeUndefined();
  });

  it('учитывает номинал, заданный вами', () => {
    expect(tip(run('Электроплита', 5000, {}, { dev: { In: 32 } }))).toBeUndefined();
  });
});
