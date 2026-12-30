import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { calcAll } from '../../core/calc';
import { cabinetOf } from '../../core/cabinet';
import { changeList, makeOrder } from '../../core/changes';
import { exportTables } from '../../core/export';
import { fmt } from '../../core/format';
import type { Markup } from '../../core/links';
import { normProject } from '../../core/project';
import { priceBook } from '../../core/refprices';
import { reportText } from '../../core/report';
import { snapshot } from '../../core/sent';
import { packEstimate, packProject, unpackEstimate } from '../../core/share';
import type { EstimateShare } from '../../core/share';
import { buildSpec } from '../../core/spec';
import { markPrices, tierCfg, tierEstimates, tierMarkup, tierPriceNames, tierPrices } from '../../core/tiers';
import { projectTotals } from '../../core/totals';
import type { Cfg, Project } from '../../core/types';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { reducer } from '../../store/reducer';
import type { State } from '../../store/reducer';
import { EstimateView } from '../../ui/EstimateView';
import { PrintDoc } from '../../ui/PrintDoc';
import { EstimateTab } from '../../ui/report/EstimateTab';
import { sentTotal } from '../../ui/sentTotal';
import { sampleProject } from '../demo';

const MARKUP: Markup = [10, 20, 30];
const START = sampleProject();
const base = (o: Partial<Project> = {}): Project => normProject({ ...START, sample: false, id: 'p', market: { ref: true, region: 'minsk' }, ...o }, true) as Project;
const calc = (p: Project) => calcAll(p.lines, p.cfg, p);
const book = (p: Project) => priceBook([...buildSpec(calc(p)).map(i => i.name), ...tierPriceNames(p)], {}, {}, p.market, p.address);
const sale = (p: Project, mk: Markup) => markPrices(book(p).prices, tierMarkup(mk, p.deal)[0]);
const total = (p: Project, mk: Markup = [0, 0, 0]): number => projectTotals(calc(p), p, sale(p, mk), book(p).labor).total;
const plain = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
const text = (): string => plain(document.body.textContent);
const F = (n: number): string => plain(fmt(n, 2));
const libOf = (markup: Markup, on = true) => ({ ...emptyLib(), tiers: { on, markup } });
const inLib = (el: React.ReactElement, markup: Markup, on = true) => render(<LibContext.Provider value={{ lib: libOf(markup, on), dispatch: () => undefined }}>{el}</LibContext.Provider>);
const print = (p: Project, mode: 'accept' | 'report', mk: Markup = [0, 0, 0]): string => { inLib(<PrintDoc p={p} a={calc(p)} mode={mode} />, mk); return text(); };
const tab = (p: Project, mk: Markup = [0, 0, 0], on = true) => { inLib(<EstimateTab p={p} a={calc(p)} dispatch={() => undefined} onShop={() => undefined} onCompare={() => undefined} onAdd={() => undefined} />, mk, on); };
const pack = (p: Project, mk?: Markup): EstimateShare => {
  const [prices, safe, max] = tierPrices(book(p).prices, mk ?? [0, 0, 0]);
  return unpackEstimate(packEstimate({ p, prices, labor: book(p).labor, company: '', contacts: '', at: 1, ref: 'p', cab: cabinetOf(p, '', []), ...(mk ? { tiers: [safe, max] } : {}) })) as EstimateShare;
};
const client = (e: EstimateShare): string => { render(<EstimateView data={e} onClose={() => undefined} />); return plain(document.querySelector('.tot-all')?.textContent); };
const extra = (name: string, price: number | null, qty = 1) => ({ id: 'x' + name + price, name, qty, unit: 'шт', price });
const agreed = (): { p: Project; sum: number } => {
  const p = base();
  const sum = tierEstimates(p, book(p).prices, book(p).labor, MARKUP)[1].total;
  return { p: base({ stage: 1, cfg: tierCfg(p.cfg, 'safe'), deal: { tier: 'safe', drop: [], total: sum, at: 1 } }), sum };
};

afterEach(cleanup);

describe('markup in every total', () => {
  it('takes the markup of the agreed tier, otherwise the base one', () => {
    expect(tierMarkup(MARKUP, undefined)).toEqual([10, 20, 30]);
    expect(tierMarkup(MARKUP, { tier: 'safe', drop: [], total: 1, at: 1 })).toEqual([20, 20, 30]);
    expect(tierMarkup(MARKUP, { tier: 'max', drop: [], total: 1, at: 1 })).toEqual([30, 30, 30]);
  });

  it('keeps the agreed sum on the screen, in the act and in the report', () => {
    const { p, sum } = agreed();
    expect(total(p, MARKUP)).toBe(sum);
    expect(sentTotal(p, calc(p), libOf(MARKUP))).toBe(sum);
    expect(print(p, 'accept', MARKUP)).toContain('на сумму ' + F(sum));
    cleanup();
    expect(print(p, 'report', MARKUP)).toContain('Итого: работы и материалы' + F(sum));
    cleanup();
    tab(p, MARKUP);
    const kpi = plain(screen.getByRole('region', { name: 'Итог сметы' }).textContent);
    expect(kpi).toContain('Итого' + F(sum));
    expect(kpi).toContain('с наценкой 20 %');
  });

  it('applies the base markup when variants are not shown in the link', () => {
    const p = base();
    tab(p, MARKUP, false);
    expect(text()).toContain('Итого' + F(total(p, MARKUP)));
  });

  it('shows the client the same sum when only one variant is left', () => {
    const p = base({ cfg: tierCfg(base().cfg, 'max') });
    expect(client(pack(p, [20, 20, 20]))).toContain(F(total(p, [20, 20, 20])));
  });
});

describe('extra works in every total', () => {
  const p = (): Project => base({ stage: 2, extras: [extra('Перенос розетки', 100, 2), extra('', 50), extra('', null)] });

  it('counts an unnamed priced work in the act and the report and names it', () => {
    const sum = total(p());
    const act = print(p(), 'accept');
    expect(act).toContain('на сумму ' + F(sum));
    expect(act.match(/Дополнительная работа/g)).toHaveLength(1);
    cleanup();
    expect(print(p(), 'report')).toContain('Итого: работы и материалы' + F(sum));
  });

  it('adds them to the Excel and CSV tables', () => {
    const x = p();
    const works = exportTables(calc(x), book(x).prices, book(x).labor, x).find(t => t.name === 'Работы');
    expect(works?.total?.value).toBe(total(x));
    expect(works?.rows.map(r => r[1])).toEqual(expect.arrayContaining(['Перенос розетки', 'Дополнительная работа']));
  });

  it('exports extra works when no rate is set', () => {
    const x = p();
    expect(exportTables(calc(x), {}, {}, x).find(t => t.name === 'Работы')?.total?.value).toBe(250);
  });

  it('shows them to the client and counts them in the variants', () => {
    const x = p();
    expect(client(pack(x))).toContain(F(total(x)));
    expect(text()).toContain('Перенос розетки');
    expect(tierEstimates(x, book(x).prices, book(x).labor, [0, 0, 0])[0].total).toBe(total(x));
  });

  it('keeps the client estimate equal to the payment after a recorded order', () => {
    const start = base({ stage: 2 });
    const s: Project = { ...start, sent: snapshot(calc(start).rows, 1, total(start)), extras: [extra('Перенос розетки', 100)] };
    const o = makeOrder(s, calc(s).rows, total(s), 2);
    const { extras: _, ...rest } = s;
    void _;
    const e = pack({ ...rest, orders: [o] });
    expect(client(e)).toContain(F(o.total));
    cleanup();
    const old = unpackEstimate(packEstimate({ ...e, p: { ...e.p, extras: undefined }, cab: e.cab })) as EstimateShare;
    expect(client(old)).toContain(F(o.total));
  });

  it('tells the client when the estimate moved away from the agreed sum', () => {
    const p = base({ stage: 2 });
    const deal = { tier: 'base' as const, drop: [], total: total(p), at: 1 };
    client(pack({ ...p, deal }));
    fireEvent.click(screen.getByRole('tab', { name: 'Оплата' }));
    expect(text()).not.toContain('разницу уточните у мастера');
    cleanup();
    client(pack({ ...p, deal, extras: [extra('Перенос розетки', 100)] }));
    fireEvent.click(screen.getByRole('tab', { name: 'Оплата' }));
    expect(text()).toContain('В разделе «Смета» сейчас ' + F(total(p) + 100) + ' BYN');
  });

  it('does not cut extra works of many orders in the client link', () => {
    const orders = [1, 2, 3].map(n => ({ n, at: n, base: null, total: 1, lines: [], extras: Array.from({ length: 20 }, (_, i) => ({ id: n + '-' + i, name: 'Работа', qty: 1, unit: 'шт', price: 1 })) }));
    expect(pack(base({ orders })).p.extras).toHaveLength(60);
  });

  it('does not put them into the project link', () => {
    expect(unpackEstimate(packProject(p()))).toBeNull();
    expect(packProject(p())).toBe(packProject({ ...p(), extras: undefined }));
  });
});

describe('copied report', () => {
  it('totals materials and works and leaves out what the client removed', () => {
    const name = buildSpec(calc(base()))[0].name;
    const p = base({ deal: { tier: 'base', drop: [name], total: 1, at: 1 }, extras: [extra('Перенос розетки', 100)] });
    const t = plain(reportText(p, calc(p), book(p).prices, book(p).labor));
    expect(t).not.toContain('- ' + name + ' —');
    expect(t).toContain('Итого по смете: ' + F(total(p)) + ' BYN');
    expect(t).toContain('Работы: ');
  });
});

describe('changes of the whole project after sending', () => {
  const now = (p: Project) => ({ c: calc(p).c, work: p.work });
  const sent = (p: Project) => snapshot(calc(p).rows, 1, total(p), now(p));
  const after = (cfg: Partial<Cfg>, o: Partial<Project> = {}): string[] => {
    const p = base();
    const q = base({ cfg: { ...p.cfg, ...cfg }, ...o });
    return changeList(sent(p), calc(q).rows, now(q));
  };

  it('names shield protection, cable, walls and what is already installed', () => {
    expect(after({ vr: 'on', spd: 'on' })).toEqual(['Реле напряжения: нет → есть', 'УЗИП: нет → есть']);
    expect(after({ afdd: 'sock' })).toEqual(['УЗДП: нет → на розетках']);
    expect(after({ grpCable: 'nym' })).toEqual(['Кабель групп: ВВГнг(А)-LS → NYM']);
    expect(after({ walls: 'concrete' })).toEqual(['Стены: Кирпич → Бетон, монолит']);
    expect(after({ haveBox: 'on' })).toEqual(['Корпус щитка: новый → уже стоит']);
  });

  it('names work quantities set by hand', () => {
    expect(after({}, { work: { switch: 9 } })).toEqual(['Установка выключателя: по проекту → 9 точек']);
  });

  it('names group protection and installed devices', () => {
    const p = base();
    const i = p.lines.findIndex(l => l.type === 'socket' && !l.prot);
    const lines = p.lines.map((l, k) => (k === i ? { ...l, have: ['cab' as const] } : l));
    expect(changeList(sent(p), calc(base({ lines })).rows, now(p)).join()).toContain('уже стоит: нет → кабель');
    const own = p.lines.map((l, k) => (k === i ? { ...l, prot: 'rcbo' as const } : l));
    expect(changeList(sent(p), calc(base({ lines: own })).rows, now(p)).join()).toContain('защита: как в проекте → свой дифавтомат');
  });

  it('stays silent for an estimate sent by an older version', () => {
    const p = base();
    const q = base({ cfg: { ...p.cfg, vr: 'on' } });
    expect(changeList({ at: 1, lines: snapshot(calc(p).rows, 1).lines.map(({ prot, have, ...l }) => { void prot; void have; return l; }) }, calc(q).rows, now(q))).toEqual([]);
  });

  it('survives saving', () => {
    const p = base({ work: { switch: 9 } });
    const s = sent(p);
    expect(normProject({ ...p, sent: s }, true)?.sent).toEqual(s);
  });

  it('records a change of the sum alone', () => {
    const p = base({ stage: 2 });
    const x: Project = { ...p, sent: { ...sent(p), total: total(p) - 10 } };
    tab(x);
    expect(screen.getByRole('button', { name: 'Записать изменения № 1' })).toHaveProperty('disabled', false);
    expect(text()).toContain('изменились цены, наценка или количество');
    expect(makeOrder(x, calc(x).rows, total(x), 2).lines).toEqual(['Пересчитана сумма: цены или количество']);
  });

  it('has nothing to record when neither the project nor the sum changed', () => {
    const p = base({ stage: 2 });
    tab({ ...p, sent: sent(p) });
    expect(screen.getByRole('button', { name: 'Записать изменения № 1' })).toHaveProperty('disabled', true);
  });

  it('does not call the agreed variant a change', () => {
    const p = base({ stage: 1 });
    const s = { list: [{ ...p, sent: sent(p) }], cur: p.id } as State;
    const q = reducer(s, { t: 'deal', deal: { tier: 'max', drop: [], total: 5, at: 9 } }).list[0];
    expect(q.cfg.vr).toBe('on');
    expect(changeList(q.sent, calc(q).rows, now(q))).toEqual([]);
  });
});
