import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { houseChecks } from '../../core/house';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

const yard = (name: string, type: Line['type'], app: [string, number, number]): Line => ({ ...mkLine(name, type, 20, [app]), zone: 'Улица', out: true });
const sockets = yard('Розетки: двор', 'socket', ['Газонокосилка', 1600, 1]);
const light = yard('Свет двора', 'light', ['Прожектор', 100, 1]);
const pump = yard('Насос', 'power', ['Насос дренажный', 800, 1]);
const cfg = { ...defaultCfg(), obj: 'house' as const };

describe('УЗО уличных групп', () => {
  it('розетки вне помещений защищает УЗО 10 мА (СН 4.04.01-2019, п. 16.3.13)', () => {
    expect(calcAll([sockets], cfg).rows[0].r.ma).toBe(10);
    expect(calcAll([sockets], { ...cfg, prot: 'rcbo' }).rows[0].r.ma).toBe(10);
  });

  it('свет и насос на улице остаются на своём УЗО 30 мА', () => {
    const a = calcAll([light, sockets, pump], cfg);
    expect(a.rows.map(x => x.r.ma)).toEqual([30, 10, 30]);
    expect(a.uzos.map(u => [u.zone, u.ma, u.groups])).toEqual([['Улица', 30, [0, 2]], ['Улица (10 мА)', 10, [1]]]);
    expect(houseChecks(a).map(x => x.t).join(' ')).toContain('защищены УЗО 10 и 30 мА');
  });

  it('объект, сданный раньше, печатается с тем УЗО, которое в нём стоит', () => {
    expect(calcAll([sockets], cfg, { at: Date.UTC(2026, 11, 20) }).rows[0].r.ma).toBe(30);
  });
});
