import { describe, expect, it } from 'vitest';
import { calcAll, cfgN } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import { GEN_SOCKETS, GEN_SOCKET_W, GEN_NAME, generalSockets, hasSocketLoad } from '../../core/gensock';
import { assumptions } from '../../core/assumptions';
import { TYPES } from '../../core/norms';
import type { Cfg, Line } from '../../core/types';

const row = (l: Line, cfg: Partial<Cfg> = {}) => calcAll([l], { ...defaultCfg(), ...cfg }).rows[0].r;

describe('General purpose socket group', () => {
  it('is a socket group with a socket count and a load per socket', () => {
    const l = generalSockets();
    expect(l.type).toBe('socket');
    expect(l.name).toBe(GEN_NAME);
    expect(l.sockets).toBe(GEN_SOCKETS);
    expect(l.perSocket).toBe(GEN_SOCKET_W);
    expect(l.apps).toEqual([]);
    expect(l.len).toBeGreaterThan(0);
  });

  it('takes the room into the group', () => {
    const l = generalSockets('Спальня');
    expect(l.zone).toBe('Спальня');
    expect(generalSockets('  ').zone).toBeUndefined();
  });

  it('gets C16, 2,5 mm² and a 30 mA RCD by ТКП 339-2022', () => {
    const r = row(generalSockets());
    expect(r.pd).toBe(GEN_SOCKETS * GEN_SOCKET_W);
    expect(r.sockets).toBe(GEN_SOCKETS);
    expect(r.In).toBe(TYPES.socket.minIn);
    expect(r.curve).toBe('C');
    expect(r.S).toBe(TYPES.socket.minS);
    expect(r.rcd).toBe(true);
    expect(r.ma).toBe(30);
    expect(r.load).toBeLessThan(0.9);
  });

  it('gets 10 mA when the room is wet', () => {
    expect(row({ ...generalSockets('Ванная'), wet: true }).ma).toBe(10);
  });

  it('stays within C16 up to twelve sockets and outgrows it after', () => {
    expect(row({ ...generalSockets(), sockets: 12 }).In).toBe(16);
    expect(row({ ...generalSockets(), sockets: 13 }).In).toBeGreaterThan(16);
  });

  it('knows when a project has load counted by sockets', () => {
    expect(hasSocketLoad([generalSockets()])).toBe(true);
    expect(hasSocketLoad([mkLine('Розетки', 'socket', 10, [['Чайник', 2200, 1]])])).toBe(false);
    expect(hasSocketLoad([{ ...generalSockets(), perSocket: 0 }])).toBe(false);
    expect(hasSocketLoad([{ ...generalSockets(), type: 'power' }])).toBe(false);
  });

  it('lists the load per socket among the assumptions only when it is used', () => {
    const c = cfgN(defaultCfg());
    expect(assumptions(c).some(a => a.name === 'Нагрузка розеток общего пользования')).toBe(false);
    const a = assumptions(c, { sock: true }).find(x => x.name === 'Нагрузка розеток общего пользования');
    expect(a?.basis).toBe('practice');
    expect(a?.value).toContain(String(GEN_SOCKET_W) + ' Вт');
  });
});
