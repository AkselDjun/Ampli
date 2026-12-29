import { describe, expect, it } from 'vitest';
import { cabinetOf, cabPay, cabSteps, normCabinet, orderOkAt, payBase } from '../../core/cabinet';
import { normOrderReply } from '../../core/deal';
import { orderReplyUrl, packApproval, packOrderReply, readApprovalHash, unpackApproval, unpackOrderReply } from '../../core/links';
import { estimateUrl, unpackEstimate } from '../../core/share';
import { normOrders } from '../../core/changes';
import type { Order } from '../../core/changes';
import { sampleProject } from '../../core/project';
import { reducer } from '../../store/reducer';
import type { State } from '../../store/reducer';

const SIGN = 'data:image/png;base64,iVBORw0KGgo=';
const T = 1765000000000;
const order = (n: number, base: number | null, total: number, extra: Partial<Order> = {}): Order => ({ n, at: T + n * 1000, base, total, lines: ['Г1 Свет: длина 20 → 24 м'], extras: [], ...extra });

describe('client cabinet snapshot', () => {
  it('takes stage, deal, change orders and payment details without signatures', () => {
    const p = { ...sampleProject(), stage: 2, deal: { tier: 'safe' as const, drop: [], total: 3000, at: T }, orders: [order(1, 3000, 3200, { signs: { client: SIGN, at: T + 5000 } }), order(2, 3200, 3150)] };
    const c = cabinetOf(p, 'ИП Иванов И. И.', ['УНП 123456789', 'р/с BY00 ALFA 3012 0000 0000 0000 0000']);
    expect(c.stage).toBe(2);
    expect(c.deal?.total).toBe(3000);
    expect(c.payee).toBe('ИП Иванов И. И.');
    expect(c.pay).toHaveLength(2);
    expect(c.orders.map(o => o.ok)).toEqual([T + 5000, undefined]);
    expect(JSON.stringify(c)).not.toContain('data:image');
  });

  it('counts an order as agreed by the client link or by the client signature', () => {
    expect(orderOkAt(order(1, 1, 2, { ok: T }))).toBe(T);
    expect(orderOkAt(order(1, 1, 2, { signs: { client: SIGN } }))).toBe(T + 1000);
    expect(orderOkAt(order(1, 1, 2, { signs: { master: SIGN } }))).toBeUndefined();
  });

  it('survives the estimate link and rejects hostile data', () => {
    const p = { ...sampleProject(), stage: 3, orders: [order(1, 100, 150)] };
    const cab = cabinetOf(p, 'Мастер', ['УНП 1']);
    const u = estimateUrl({ p, prices: {}, labor: {}, company: '', contacts: '', at: T, ref: p.id, cab }, 'https://x/#');
    const back = unpackEstimate(u.slice(u.indexOf('#e=') + 3));
    expect(back?.cab).toEqual(cab);
    expect(normCabinet(null)).toBeUndefined();
    expect(normCabinet({ stage: 99, orders: 'x', pay: [1, 'a'.repeat(500)], payee: 5 })).toEqual({ stage: 4, orders: [], pay: ['a'.repeat(200)], payee: '' });
  });

  it('marks finished, current and next stages with work dates', () => {
    const s = cabSteps(2, { start: '2026-12-10', end: '', warranty: 12 }, undefined);
    expect(s.map(x => x.state)).toEqual(['done', 'done', 'now', 'next', 'next']);
    expect(s[2].note).toContain('10.12.2026');
    const done = cabSteps(4, { start: '2026-12-10', end: '2026-12-20', warranty: 24, recheck: 3 }, undefined);
    expect(done[4].state).toBe('now');
    expect(done[4].note).toContain('24 месяца');
    expect(cabSteps(1, undefined, { tier: 'base', drop: [], total: 10, at: T })[1].title).toBe('Смета согласована');
    expect(cabSteps(1, undefined, undefined)[1].title).toBe('Смета на согласовании');
  });

  it('adds each change order to the estimate total', () => {
    const pay = cabPay(2000, { stage: 2, orders: [order(1, 2100, 2300, { ok: T }), order(2, 2300, 2250)], pay: [], payee: '' });
    expect(pay.rows.map(r => r.sum)).toEqual([2100, 200, -50]);
    expect(pay.rows[2].wait).toBe(true);
    expect(pay.total).toBe(2250);
    expect(pay.agreed).toBe(2300);
    expect(cabPay(1800, { stage: 1, orders: [], pay: [], payee: '', deal: { tier: 'base', drop: [], total: 1750, at: T } }).total).toBe(1750);
    expect(cabPay(1800, { stage: 0, orders: [], pay: [], payee: '' }).rows).toEqual([{ label: 'Смета', sum: 1800 }]);
  });
});

describe('change order reply link', () => {
  const reply = { ref: 'p-1', name: 'Квартира', n: 2, total: 3150.5, base: 3200, at: T };

  it('round-trips and is not taken for an estimate approval', () => {
    const u = orderReplyUrl(reply, 'https://x/Ampli/#e=v1.abc');
    const data = readApprovalHash(u.slice(u.indexOf('#'))) as string;
    expect(unpackOrderReply(data)).toEqual(reply);
    expect(unpackApproval(data)).toBeNull();
    expect(unpackOrderReply(packApproval({ ref: 'p', name: '', tier: 'base', drop: [], total: 1, at: T }))).toBeNull();
    expect(unpackOrderReply(packOrderReply({ ...reply, n: 0 }))).toBeNull();
    expect(normOrderReply({ ...reply, base: 'x' })?.base).toBeNull();
  });

  it('keeps the agreement time on the stored order', () => {
    expect(normOrders([{ ...order(1, 1, 2), ok: T }])?.[0].ok).toBe(T);
    expect(normOrders([{ ...order(1, 1, 2), ok: -1 }])?.[0].ok).toBeUndefined();
  });

  it('records the client agreement on the matching order', () => {
    const p = { ...sampleProject(), orders: [order(1, 1, 2), order(2, 2, 3)] };
    const s = { list: [p], cur: p.id } as unknown as State;
    const next = reducer(s, { t: 'orderOk', n: 2, at: T + 9 });
    const q = next.list.find(x => x.id === p.id);
    expect(q?.orders?.map(o => o.ok)).toEqual([undefined, T + 9]);
  });
});

describe('schema 6', () => {
  it('keeps the client agreement of a change order in the project file', async () => {
    const { normProject } = await import('../../core/project');
    const { SCHEMA, migrate } = await import('../../core/migrate');
    expect(SCHEMA).toBeGreaterThanOrEqual(6);
    expect(migrate({ schema: 5, name: 'x' })).toEqual({ schema: 5, name: 'x' });
    const p = { ...sampleProject(), orders: [order(1, 10, 20, { ok: T })] };
    expect(normProject(JSON.parse(JSON.stringify(p)), true)?.orders?.[0].ok).toBe(T);
  });
});

describe('payments in the client cabinet', () => {
  const pay = { plan: [{ id: 'a', name: 'Аванс', share: 30, due: '2027-01-10', fix: 300 }, { id: 'b', name: 'После сдачи', share: 70 }], got: [{ id: 'm', at: '2026-12-20', sum: 300, note: 'карта жены' }] };
  const base = { ...sampleProject(), pay };

  it('sends the schedule and the payments without the notes of the master', () => {
    const cab = cabinetOf(base, '', [], 1000);
    expect(cab.bill).toEqual({ plan: pay.plan, got: [{ id: 'm', at: '2026-12-20', sum: 300 }], total: 1000, firm: false });
    expect(JSON.stringify(cab)).not.toContain('карта жены');
    expect(normCabinet(JSON.parse(JSON.stringify(cab)))?.bill).toEqual(cab.bill);
  });

  it('opens an old link and a link without payments', () => {
    expect(cabinetOf(sampleProject(), '', [], 1000).bill).toBeUndefined();
    expect(normCabinet({ stage: 1, orders: [], pay: [], payee: '' })?.bill).toBeUndefined();
  });

  it('counts from the agreed sum and from the current estimate before that', () => {
    const deal = { tier: 'base' as const, drop: [], total: 1500, at: T };
    expect(payBase(base, 1000)).toEqual({ total: 1000, firm: false });
    expect(payBase({ ...base, deal }, 1000)).toEqual({ total: 1500, firm: true });
    expect(payBase({ ...base, deal, orders: [order(1, 1500, 1700)] }, 1000).total).toBe(1500);
    expect(payBase({ ...base, deal, orders: [order(1, 1500, 1700, { ok: T })] }, 1000).total).toBe(1700);
    expect(payBase(base, 0)).toEqual({ total: null, firm: false });
  });
});
