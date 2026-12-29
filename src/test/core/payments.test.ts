import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { Pay } from '../../core/payments';
import { addPart, addPayment, billOf, defaultPay, dropPart, dropPayment, nextDue, normPay, restToLast, setPart, settle } from '../../core/payments';

const sums = (p: Pay, total: number | null) => billOf(p, total).rows.map(r => r.sum);
const paid = (p: Pay, total: number, sum: number, back = false) => addPayment(p, { at: '2026-12-29', sum, back }, total);

describe('payment schedule', () => {
  it('starts as 30, 40 and 30 % and splits the sum exactly', () => {
    const p = defaultPay();
    expect(p.plan.map(x => x.share)).toEqual([30, 40, 30]);
    expect(sums(p, 1000)).toEqual([300, 400, 300]);
    expect(sums(p, 1000.01).reduce((s: number, x) => s + Math.round((x ?? 0) * 100), 0)).toBe(100001);
  });

  it('always adds up to the total when the shares make 100 %', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: 1_000_000_00 }), fc.integer({ min: 0, max: 1_500_000_00 }), (a, k, got) => {
      const total = k / 100;
      let p: Pay = { plan: [{ id: 'a', name: 'А', share: a }, { id: 'b', name: 'Б', share: 100 - a }], got: [] };
      if (got) p = paid(p, total, got / 100);
      expect(sums(p, total).reduce((s: number, x) => s + Math.round((x ?? 0) * 100), 0)).toBe(k);
    }));
  });

  it('closes the parts in order and shows a part paid partly', () => {
    const b = billOf(paid(defaultPay(), 1000, 500), 1000);
    expect(b.rows.map(r => [r.state, r.got])).toEqual([['paid', 300], ['part', 200], ['wait', 0]]);
    expect([b.got, b.left, b.over]).toEqual([500, 500, 0]);
  });

  it('keeps the paid part and spreads a changed total over the rest', () => {
    const p = paid(defaultPay(), 1000, 300);
    expect(sums(p, 1200)).toEqual([300, 514.29, 385.71]);
    expect(billOf(p, 1200).rows[0].state).toBe('paid');
  });

  it('calls the excess an overpayment', () => {
    const b = billOf(paid(defaultPay(), 1000, 1000), 900);
    expect([b.left, b.over]).toEqual([0, 100]);
  });

  it('shows what is not covered by a fully paid schedule', () => {
    const b = billOf(paid(defaultPay(), 1000, 1000), 1100);
    expect([b.left, b.gap]).toEqual([100, 100]);
  });

  it('takes a refund off and opens the part again', () => {
    const b = billOf(paid(paid(defaultPay(), 1000, 300), 1000, 100, true), 1000);
    expect(b.got).toBe(200);
    expect(b.rows[0].state).toBe('part');
  });

  it('opens the part again when its payment is deleted', () => {
    const p = paid(defaultPay(), 1000, 300);
    const q = dropPayment(p, p.got[0].id, 1000);
    expect(q.got).toEqual([]);
    expect(q.plan.every(x => x.fix === undefined)).toBe(true);
  });

  it('records payments without prices and leaves the sums unknown', () => {
    const b = billOf(addPayment(defaultPay(), { at: '2026-12-29', sum: 200 }, null), null);
    expect(b.rows.map(r => r.sum)).toEqual([null, null, null]);
    expect([b.got, b.left, b.over]).toEqual([200, null, 0]);
  });

  it('shows the difference when the shares are not 100 % and gives it to the last part', () => {
    const p = setPart(defaultPay(), defaultPay().plan[1].id, { share: 30 }, 1000);
    const own = { ...defaultPay() };
    const q = setPart(own, own.plan[1].id, { share: 30 }, 1000);
    expect(p.plan[1].share).toBe(40);
    expect(billOf(q, 1000).share).toBe(90);
    expect(billOf(q, 1000).gap).toBe(100);
    expect(restToLast(q, 1000).plan.map(x => x.share)).toEqual([30, 30, 40]);
  });

  it('does not change the sum of a paid part by its share', () => {
    const p = paid(defaultPay(), 1000, 300);
    expect(setPart(p, p.plan[0].id, { share: 50 }, 1000).plan[0].share).toBe(30);
  });

  it('adds up to 10 parts and drops only unpaid ones', () => {
    let p = paid(defaultPay(), 1000, 300);
    expect(dropPart(p, p.plan[0].id, 1000).plan).toHaveLength(3);
    expect(dropPart(p, p.plan[1].id, 1000).plan).toHaveLength(2);
    for (let i = 0; i < 12; i++) p = addPart(p, 1000);
    expect(p.plan).toHaveLength(10);
  });

  it('suggests the rest of the first unpaid part', () => {
    expect(nextDue(billOf(defaultPay(), 1000))).toBe(300);
    expect(nextDue(billOf(paid(defaultPay(), 1000, 350), 1000))).toBe(350);
    expect(nextDue(billOf({ plan: [], got: [] }, 1000))).toBe(1000);
    expect(nextDue(billOf(defaultPay(), null))).toBe(null);
  });

  it('settles the same way twice', () => {
    const p = paid(defaultPay(), 999.99, 700);
    expect(settle(p, 999.99)).toEqual(p);
  });
});

describe('payments from storage', () => {
  it('drops broken entries and keeps the limits', () => {
    const p = normPay({
      plan: [{ id: 'a', name: 'Аванс', share: 130, due: '2026-02-31' }, { id: 'a', name: 'x', share: 1 }, 5, { id: 'b', name: 'Б', share: 'много' }, { id: 'c', name: 'В', share: 20, due: '2027-01-15', fix: 12.345 }],
      got: [{ id: '1', at: '2026-12-01', sum: 100.005, note: ' на карту ' }, { id: '2', at: 'вчера', sum: 5 }, { id: '3', at: '2026-12-02', sum: -5 }, { id: '4', at: '2026-12-02', sum: 7, back: true }]
    });
    expect(p).toEqual({
      plan: [{ id: 'a', name: 'Аванс', share: 100 }, { id: 'b', name: 'Б', share: 0 }, { id: 'c', name: 'В', share: 20, due: '2027-01-15', fix: 12.35 }],
      got: [{ id: '1', at: '2026-12-01', sum: 100.01, note: 'на карту' }, { id: '4', at: '2026-12-02', sum: 7, back: true }]
    });
  });

  it('has nothing to keep without parts and payments', () => {
    expect(normPay({ plan: [], got: [] })).toBeUndefined();
    expect(normPay('x')).toBeUndefined();
  });

  it('holds 50 payments', () => {
    let p: Pay = { plan: [], got: [] };
    for (let i = 0; i < 55; i++) p = paid(p, 1000, 1);
    expect(p.got).toHaveLength(50);
  });
});
