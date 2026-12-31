import { describe, expect, it } from 'vitest';
import { SCHEMA, migrate, needsMigration, schemaOf } from '../../core/migrate';
import { normProject } from '../../core/project';
import { BOOT_KEY, KEY, PREMIGRATE_KEY, keepPremigration, loadBoot, readProjects, writeProjects } from '../../store/storage';
import { sampleProject } from '../demo';

const v1 = () => ({
  id: 'p-old',
  name: 'Квартира 0.2.0',
  address: 'Минск',
  client: '',
  author: '',
  created: 1762300000000,
  updated: 1762300000000,
  sample: false,
  cfg: { supply: 1, method: 'wall', drop: 0, ko: 1, k: 1, alloc: 10, minS: '1.5', zs: 0.3, feeder: 0, prot: 'rcbo' },
  lines: [
    { id: 'a', name: 'Розетки кухни', type: 'socket', phase: 'L1', len: 12, kc: 0.8, cos: 0.95, where: ' Кухня ', apps: [{ id: 'x', name: 'Чайник', w: 2200, n: 1 }] },
    { id: 'b', name: 'Свет', type: 'light', phase: 'L1', len: 15, zone: 'Коридор', where: 'Прихожая', apps: [{ id: 'y', name: 'Люстра', w: 100, n: 2 }] }
  ]
});

describe('project schema', () => {
  it('treats data without a number as the first schema', () => {
    expect(schemaOf(v1())).toBe(1);
    expect(schemaOf({ schema: 0 })).toBe(1);
    expect(schemaOf({ schema: 1.5 })).toBe(1);
    expect(schemaOf(null)).toBe(1);
    expect(schemaOf({ schema: 2 })).toBe(2);
    expect(needsMigration(v1())).toBe(true);
    expect(needsMigration({ schema: SCHEMA })).toBe(false);
    expect(needsMigration('text')).toBe(false);
  });

  it('moves the old location into the room and drops group demand factors', () => {
    const m = migrate(v1()) as { lines: Record<string, unknown>[] };
    expect(m.lines[0]).not.toHaveProperty('where');
    expect(m.lines[0]).not.toHaveProperty('kc');
    expect(m.lines[0]).not.toHaveProperty('cos');
    expect(m.lines[0].zone).toBe('Кухня');
    expect(m.lines[1].zone).toBe('Коридор');
  });

  it('drops the old location when rooms drive the RCDs', () => {
    const o = v1();
    const m = migrate({ ...o, cfg: { ...o.cfg, prot: 'rcd' } }) as { lines: Record<string, unknown>[] };
    expect(m.lines[0].zone).toBeUndefined();
  });

  it('leaves current, future and malformed data alone', () => {
    const cur = { schema: SCHEMA, lines: [{ where: 'x' }] };
    expect(migrate(cur)).toBe(cur);
    const future = { schema: SCHEMA + 1, lines: [] };
    expect(migrate(future)).toBe(future);
    expect(migrate('x')).toBe('x');
    const bare = { schema: 1, lines: 'no' };
    expect(migrate(bare)).toEqual(bare);
    expect((migrate({ lines: [null, { where: 'Кухня' }] }) as { lines: unknown[] }).lines).toEqual([null, { zone: 'Кухня' }]);
  });

  it('loads an old project at the current schema with the calculation intact', () => {
    const p = normProject(v1(), true);
    expect(p?.schema).toBe(SCHEMA);
    expect(p?.lines.map(l => l.zone)).toEqual(['Кухня', 'Коридор']);
    expect(p?.lines[0].apps[0].w).toBe(2200);
    expect(sampleProject().schema).toBe(SCHEMA);
  });
});

describe('copy before migration', () => {
  it('keeps the first copy of old records only', () => {
    keepPremigration([sampleProject()]);
    expect(localStorage.getItem(PREMIGRATE_KEY)).toBeNull();
    keepPremigration([v1(), sampleProject()]);
    const saved = JSON.parse(localStorage.getItem(PREMIGRATE_KEY) as string);
    expect(saved.schema).toBe(SCHEMA);
    expect(saved.list).toEqual([v1()]);
    keepPremigration([{ ...v1(), name: 'Другая' }]);
    expect(JSON.parse(localStorage.getItem(PREMIGRATE_KEY) as string).list[0].name).toBe('Квартира 0.2.0');
  });

  it('survives a full storage', () => {
    const set = localStorage.setItem.bind(localStorage);
    localStorage.setItem = () => { throw new Error('quota'); };
    expect(() => keepPremigration([v1()])).not.toThrow();
    localStorage.setItem = set;
  });

  it('copies old projects found in local storage, the boot record and the database', async () => {
    localStorage.setItem(KEY, JSON.stringify({ cur: 'p-old', list: [v1()] }));
    const b = loadBoot();
    expect(b.list[0].schema).toBe(SCHEMA);
    expect(JSON.parse(localStorage.getItem(PREMIGRATE_KEY) as string).list[0].id).toBe('p-old');
    localStorage.clear();
    localStorage.setItem(BOOT_KEY, JSON.stringify({ schema: 1, cur: 'p-old', order: ['p-old'], project: v1() }));
    expect(loadBoot().list[0].lines[0].zone).toBe('Кухня');
    expect(localStorage.getItem(PREMIGRATE_KEY)).not.toBeNull();
    localStorage.clear();
    await writeProjects([v1() as never], []);
    const list = await readProjects();
    expect(list[0].schema).toBe(SCHEMA);
    expect(localStorage.getItem(PREMIGRATE_KEY)).not.toBeNull();
  });
});

describe('schema 3: device settings', () => {
  it('opens a schema 2 project unchanged and keeps device settings through normalisation', () => {
    const p2 = { ...v1(), schema: 2, lines: [{ id: 'a', name: 'Кухня', type: 'socket', phase: 'L1', len: 10, apps: [] }] };
    expect(migrate(p2)).toEqual(p2);
    const p = normProject({ ...p2, cfg: { ...p2.cfg, uzoSet: { Кухня: { rt: 'F', sel: true } } }, lines: [{ ...p2.lines[0], dev: { curve: 'B', In: 20, rt: 'X' } }] });
    expect(p?.schema).toBe(SCHEMA);
    expect(p?.lines[0].dev).toEqual({ curve: 'B', In: 20 });
    expect(p?.cfg.uzoSet).toEqual({ Кухня: { rt: 'F', sel: true } });
  });
});

describe('schema 4: client approval, signatures and kept equipment', () => {
  it('opens a schema 3 project unchanged and keeps the new fields through normalisation', () => {
    const p3 = { ...v1(), schema: 3, lines: [{ id: 'a', name: 'Кухня', type: 'socket', phase: 'L1', len: 10, apps: [] }] };
    expect(migrate(p3)).toEqual(p3);
    const p = normProject({ ...p3, opt: ['Розетка', 'Розетка', 5], deal: { tier: 'safe', drop: ['Розетка'], total: 100, at: 1 }, lines: [{ ...p3.lines[0], have: ['dev', 'x', 'cab'] }] });
    expect(p?.schema).toBe(SCHEMA);
    expect(p?.opt).toEqual(['Розетка']);
    expect(p?.deal).toEqual({ tier: 'safe', drop: ['Розетка'], total: 100, at: 1 });
    expect(p?.lines[0].have).toEqual(['dev', 'cab']);
  });
});

describe('schema 7: project archive', () => {
  it('opens a schema 6 project unchanged and keeps the archive mark through normalisation', () => {
    const p6 = { ...v1(), schema: 6, lines: [{ id: 'a', name: 'Кухня', type: 'socket', phase: 'L1', len: 10, apps: [] }] };
    expect(migrate(p6)).toEqual(p6);
    const p = normProject({ ...p6, archived: 1765000000000 });
    expect(p?.schema).toBe(SCHEMA);
    expect(p?.archived).toBe(1765000000000);
  });
});

describe('schema 8: service call and house connection', () => {
  it('opens a schema 7 project unchanged and keeps the call and the connection through normalisation', () => {
    const p7 = { ...v1(), schema: 7, lines: [{ id: 'a', name: 'Кухня', type: 'socket', phase: 'L1', len: 10, apps: [] }] };
    expect(migrate(p7)).toEqual(p7);
    const p = normProject({ ...p7, call: { sym: 'rcd', lines: { a: { m: 'trip', ins: '0.2' } } }, grid: { tuNo: '7', done: { ask: true, x: true } } });
    expect(p?.schema).toBe(SCHEMA);
    expect(p?.call).toEqual({ sym: 'rcd', lines: { [p?.lines[0].id as string]: { m: 'trip', ins: '0.2' } } });
    expect(p?.grid).toEqual({ tuNo: '7', done: { ask: true } });
  });
});

describe('schema 14: sub-panels, reminders and short client links', () => {
  it('opens a schema 13 project unchanged and keeps the new fields through normalisation', () => {
    const p13 = { ...v1(), schema: 13, lines: [{ id: 'a', name: 'Баня', type: 'power', phase: 'L1', len: 10, apps: [] }] };
    expect(migrate(p13)).toEqual(p13);
    const live = { id: 'A'.repeat(22), key: 'B'.repeat(22), at: 1765000000000, till: 1772776000000 };
    const p = normProject({ ...p13, nudged: 1765000000000, live, lines: [{ ...p13.lines[0], feed: { prot: 'rcd', x: 1 } }, { ...p13.lines[0], id: 'b', board: 'a' }] }, true);
    expect(p?.schema).toBe(SCHEMA);
    expect(p?.nudged).toBe(1765000000000);
    expect(p?.live).toMatchObject(live);
    expect(p?.lines[0].feed).toEqual({ prot: 'rcd' });
    expect(p?.lines[1].board).toBe(p?.lines[0].id);
  });
});

describe('schema 15: points on the floor plan', () => {
  it('opens a schema 14 project unchanged and keeps the plan and the lengths taken from it', () => {
    const p14 = { ...v1(), schema: 14, lines: [{ id: 'a', name: 'Кухня', type: 'socket', phase: 'L1', len: 10, apps: [] }] };
    expect(migrate(p14)).toEqual(p14);
    const plan = { levels: [{ id: 'lv', name: 'Квартира', ratio: 0.8, ceil: 2700, panels: [{ board: '', x: 1, y: 2 }], pts: [{ id: 'q', k: 's', line: 'a', x: 3, y: 4 }], boxes: [] }] };
    const byPlan = { far: 2, br: [2, 1], s: 2, w: 0, l: 0, o: 0, box: true };
    const kept = normProject({ ...p14, plan, lines: [{ ...p14.lines[0], byPlan }] }, true);
    expect(kept?.schema).toBe(SCHEMA);
    expect(kept?.plan).toEqual(plan);
    expect(kept?.lines[0].byPlan).toEqual(byPlan);
    const copy = normProject({ ...p14, plan });
    expect(copy?.plan?.levels[0].pts[0].line).toBe(copy?.lines[0].id);
  });
});

describe('schema 16: panel passport address and work log', () => {
  it('opens a schema 15 project unchanged and keeps the new fields through normalisation', () => {
    const p15 = { ...v1(), schema: 15, lines: [{ id: 'a', name: 'Кухня', type: 'socket', phase: 'L1', len: 10, apps: [] }] };
    expect(migrate(p15)).toEqual(p15);
    const pass = { id: 'A'.repeat(22), key: 'B'.repeat(22), at: 1765000000000, mark: 'm' };
    const log = [{ id: 'g1', date: '2026-12-05', text: 'Протянуты клеммы' }];
    const kept = normProject({ ...p15, pass, log }, true);
    expect(kept?.schema).toBe(SCHEMA);
    expect(kept?.pass).toEqual(pass);
    expect(kept?.log).toEqual(log);
  });
});

describe('schema 17: price requests to shops', () => {
  it('opens a schema 16 project unchanged and keeps the requests with the answers', () => {
    const p16 = { ...v1(), schema: 16, lines: [{ id: 'a', name: 'Кухня', type: 'socket', phase: 'L1', len: 10, apps: [] }] };
    expect(migrate(p16)).toEqual(p16);
    const asks = [{ id: 'A'.repeat(22), key: 'B'.repeat(22), shop: 'Мир света', note: 'Нужно к пятнице', at: 1765000000000, till: 1767592000000, mark: 'm', skip: ['Дюбели'], got: 1, quote: { at: 1765000900000, who: 'Анна', note: '', lines: [{ name: 'Автомат 1P C16', price: 6.7, stock: 'have' }] } }];
    const kept = normProject({ ...p16, asks }, true);
    expect(kept?.schema).toBe(SCHEMA);
    expect(kept?.asks).toEqual(asks);
    expect(normProject({ ...p16, asks })?.asks).toBeUndefined();
  });
});

describe('schema 18: the crew of a project', () => {
  it('keeps the crew only for the owner of the project', () => {
    const p17 = { ...JSON.parse(JSON.stringify(sampleProject())), schema: 17 } as Record<string, unknown>;
    const team = { who: ['u2'], names: { u2: 'Иван' }, tasks: [{ id: 't1', text: 'Собрать щиток' }] };
    expect(normProject({ ...p17, team }, true)?.team).toEqual(team);
    expect(normProject({ ...p17, team })?.team).toBeUndefined();
    expect(normProject(p17, true)?.team).toBeUndefined();
    expect(normProject(p17, true)?.schema).toBe(SCHEMA);
  });
});

describe('schema 19: the signing code of a project', () => {
  it('keeps the code only for the owner of the project', () => {
    const p18 = { ...JSON.parse(JSON.stringify(sampleProject())), schema: 18 } as Record<string, unknown>;
    expect(normProject({ ...p18, signCode: '048213' }, true)?.signCode).toBe('048213');
    expect(normProject({ ...p18, signCode: '048213' })?.signCode).toBeUndefined();
    expect(normProject(p18, true)?.schema).toBe(SCHEMA);
  });
});

describe('schema 21: the way of the cable on the plan', () => {
  it('keeps the way of the object and of a group and drops the unknown ones', () => {
    const base = JSON.parse(JSON.stringify(sampleProject())) as { lines: { id: string }[] };
    const [a, b] = base.lines;
    const level = { id: 'lv', name: 'Квартира', ratio: 0.8, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [], pts: [], boxes: [] };
    const p = normProject({ ...base, schema: 20, plan: { levels: [level], way: 'wall', ways: { [a.id]: 'floor', [b.id]: 'air', gone: 'wall' } } }, true);
    expect(p?.plan?.way).toBe('wall');
    expect(p?.plan?.ways).toEqual({ [p?.lines[0].id ?? '']: 'floor' });
    expect(p?.schema).toBe(SCHEMA);
  });
});

describe('schema 22: slanted walls on the plan', () => {
  it('keeps the slanted outline and the angle of a door and drops a crossed outline', () => {
    const base = JSON.parse(JSON.stringify(sampleProject())) as object;
    const at = [100, 100, 500, 100, 300, 500, 100, 500];
    const rooms = [{ id: 'k', name: 'Кухня', at }, { id: 'x', name: 'Крест', at: [100, 100, 500, 500, 500, 100, 100, 500] }];
    const gaps = [{ id: 'd', k: 'door', x: 400, y: 300, w: 80, a: -63.4 }];
    const level = { id: 'lv', name: 'Квартира', ratio: 0.8, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [], pts: [], boxes: [], rooms, gaps };
    const p = normProject({ ...base, schema: 21, plan: { levels: [level] } }, true);
    expect(p?.plan?.levels[0].rooms?.map(r => r.at)).toEqual([at]);
    expect(p?.plan?.levels[0].gaps?.[0].a).toBe(-63.4);
    expect(p?.schema).toBe(SCHEMA);
  });
});

describe('schema 23: heights of doors and windows', () => {
  it('keeps the heights within limits and drops the sill of a door', () => {
    const base = JSON.parse(JSON.stringify(sampleProject())) as object;
    const gaps = [{ id: 'd', k: 'door', x: 400, y: 300, w: 80, h: 2000, b: 500 }, { id: 'w', k: 'win', x: 300, y: 100, w: 140, h: 99999, b: -5 }, { id: 'q', k: 'win', x: 200, y: 100, w: 140, h: 'много' }];
    const level = { id: 'lv', name: 'Квартира', ratio: 0.8, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [], pts: [], boxes: [], rooms: [{ id: 'k', name: 'Кухня', at: [100, 100, 400, 100, 400, 500, 100, 500] }], gaps };
    const p = normProject({ ...base, schema: 22, plan: { levels: [level] } }, true);
    expect(p?.plan?.levels[0].gaps?.map(g => [g.h, g.b])).toEqual([[2000, undefined], [6000, 0], [undefined, undefined]]);
    expect(p?.schema).toBe(SCHEMA);
  });
});

describe('schema 26: payments of the client', () => {
  it('keeps the payments for the owner and leaves them out of a copy and a file', () => {
    const base = { ...JSON.parse(JSON.stringify(sampleProject())), schema: 25 } as Record<string, unknown>;
    const pay = { plan: [{ id: 'a', name: 'Аванс', share: 100 }], got: [{ id: 'm', at: '2026-12-20', sum: 300 }] };
    expect(normProject({ ...base, pay }, true)?.pay).toEqual(pay);
    expect(normProject({ ...base, pay })?.pay).toBeUndefined();
    expect(normProject(base, true)?.pay).toBeUndefined();
    expect(normProject(base, true)?.schema).toBe(SCHEMA);
  });
});

describe('schema 27: dates of the project', () => {
  it('keeps the dates for the owner, leaves them out of a copy and opens an old project', () => {
    const base = { ...JSON.parse(JSON.stringify(sampleProject())), schema: 26 } as Record<string, unknown>;
    const visits = [{ id: 'a', kind: 'measure', day: '2026-12-30', time: '09:00' }];
    expect(normProject({ ...base, visits }, true)?.visits).toEqual(visits);
    expect(normProject({ ...base, visits })?.visits).toBeUndefined();
    expect(normProject(base, true)?.visits).toBeUndefined();
    expect(normProject(base, true)?.schema).toBe(SCHEMA);
    expect(SCHEMA).toBeGreaterThanOrEqual(27);
  });
});

describe('schema 28: partial works', () => {
  it('opens an old project without partial works and keeps them in a new one', () => {
    const base = { ...JSON.parse(JSON.stringify(sampleProject())), schema: 27 } as Record<string, unknown>;
    expect(normProject(base, true)?.part).toBeUndefined();
    expect(normProject({ ...base, part: { scen: 'room' } })?.part).toMatchObject({ scen: 'room', lines: [], devs: [] });
    expect(normProject({ ...base, part: { scen: 'nope' } }, true)?.part).toBeUndefined();
    expect(normProject(base, true)?.schema).toBe(SCHEMA);
    expect(SCHEMA).toBeGreaterThanOrEqual(28);
  });
});

describe('schema 29: places of partial works on the plan', () => {
  it('opens a project of the previous schema and drops places without an owner', () => {
    const level = { id: 'lv', name: 'Квартира', ratio: 1, ceil: 2700, panels: [], boxes: [], pts: [{ id: 'm1', k: 's', line: 'q1', x: 100, y: 100 }, { id: 'm2', k: 's', line: 'nobody', x: 200, y: 100 }] };
    const base = { id: 'x', name: 'Кухня', cfg: {}, lines: [], schema: 28, plan: { levels: [level] }, part: { scen: 'room', points: [{ id: 'q1', k: 's', zone: 'Кухня' }] } };
    expect(normProject(base)?.plan?.levels[0].pts.map(q => q.id)).toEqual(['m1']);
    expect(normProject(base)?.schema).toBe(SCHEMA);
    expect(SCHEMA).toBeGreaterThanOrEqual(29);
  });
});

describe('schema 31: the mark of a training example', () => {
  it('keeps the mark on the device and drops it from files and copies', () => {
    const base = { ...sampleProject(), schema: 30, sample: true, demo: 'flat' as const };
    expect(normProject(base, true)?.demo).toBe('flat');
    expect(normProject(base)?.demo).toBeUndefined();
    expect(normProject({ ...base, sample: false }, true)?.demo).toBeUndefined();
    expect(normProject({ ...base, demo: 'other' }, true)?.demo).toBeUndefined();
    expect(normProject(base, true)?.schema).toBe(SCHEMA);
    expect(SCHEMA).toBeGreaterThanOrEqual(31);
  });
});

describe('schema 30: reminders with a place and a repeat', () => {
  it('opens a project of the previous schema and keeps the new fields', () => {
    const base = { ...JSON.parse(JSON.stringify(sampleProject())), schema: 29 } as Record<string, unknown>;
    const visits = [{ id: 'a', kind: 'buy', day: '2026-12-30' }, { id: 'b', kind: 'own', day: '2026-12-31', name: 'Рамки', zone: 'Кухня', repeat: 'month', dom: 31 }];
    expect(normProject({ ...base, visits }, true)?.visits).toEqual(visits);
    expect(normProject(base, true)?.schema).toBe(SCHEMA);
    expect(SCHEMA).toBeGreaterThanOrEqual(30);
  });
});

describe('schema 32: where a line added by a variant came from', () => {
  it('opens a project of the previous schema and keeps the origin only on lines of a variant', () => {
    const line = { id: 'n', name: 'Печь', type: 'power', act: 'new', from: { line: 'l', pts: { q: 'swap', z: 'x' } } };
    const base = { id: 'x', name: 'Кухня', cfg: {}, lines: [], schema: 31, part: { scen: 'room', lines: [{ ...line, auto: true }, { ...line, id: 'm' }] } };
    const p = normProject(base);
    expect(p?.schema).toBe(SCHEMA);
    expect(p?.part?.lines.map(l => l.from)).toEqual([{ line: 'l', pts: { q: 'swap' } }, undefined]);
    expect(SCHEMA).toBe(32);
  });
});
