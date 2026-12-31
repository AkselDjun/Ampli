import { useEffect, useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Project } from '../../core/types';
import type { Pay } from '../../core/payments';
import { calcAll } from '../../core/calc';
import { billOf } from '../../core/payments';
import { newProject } from '../../core/project';
import { packEstimate, unpackEstimate } from '../../core/share';
import { init, reducer } from '../../store/reducer';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { EstimateTab } from '../../ui/report/EstimateTab';
import { EstimateView } from '../../ui/EstimateView';
import { ProjectsHub } from '../../ui/ProjectsHub';
import type { HubActions } from '../../ui/ProjectsHub';
import { estimateShareOf } from '../../ui/estimateShare';
import { payLeftOf } from './paytext';
import { projBill, leftToGet } from '../../ui/payLeft';
import { currentToast, dismissToast } from '../../ui/toast';
import { sample } from '../demo';

const NOW = new Date(2026, 11, 29, 12).getTime();
const seen: { p: Project | null } = { p: null };
const plain = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
const lib = emptyLib();
const proj = (o: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, 'Дом Анны'), market: { ref: true, region: 'minsk' }, ...o });
const deal = { tier: 'base' as const, drop: [], total: 1000, at: NOW - 86400_000 };

function Harness({ start }: { start: Project }) {
  const [s, dispatch] = useReducer(reducer, { cur: start.id, list: [start] }, init);
  const p = s.list[0];
  useEffect(() => { seen.p = p; }, [p]);
  return <LibContext.Provider value={{ lib, dispatch: () => undefined }}><EstimateTab p={p} a={calcAll(p.lines, p.cfg, p)} dispatch={dispatch} onShop={() => undefined} onCompare={() => undefined} onAdd={() => undefined} /></LibContext.Provider>;
}
const show = (p: Project) => { seen.p = null; render(<Harness start={p} />); };
const card = () => document.querySelector('.pay-card') as HTMLElement;
const press = (name: string | RegExp) => fireEvent.click(within(card()).getByRole('button', { name }));
const sheet = (name: string) => screen.getByRole('dialog', { name });

beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); dismissToast(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('payment card in the estimate', () => {
  it('suggests the usual schedule and keeps it only after saving', () => {
    show(proj({ deal }));
    press('Составить график');
    expect(within(sheet('График оплаты')).getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(within(sheet('График оплаты')).getByRole('button', { name: 'Отмена' }));
    expect(seen.p?.pay).toBeUndefined();
    press('Составить график');
    fireEvent.click(within(sheet('График оплаты')).getByRole('button', { name: 'Сохранить график' }));
    press('Изменить график');
    expect(seen.p?.pay?.plan.map(x => x.share)).toEqual([30, 40, 30]);
    expect(plain(sheet('График оплаты').textContent)).toContain('Доли считаются от 1 000,00 BYN');
    expect(plain(card().querySelector('.pay-parts')?.textContent)).toContain('300,00 BYN');
  });

  it('does not accept a zero share', () => {
    show(proj({ deal }));
    press('Составить график');
    fireEvent.click(within(sheet('График оплаты')).getByRole('button', { name: 'Сохранить график' }));
    press('Изменить график');
    const share = within(sheet('График оплаты')).getAllByLabelText(/Доля/)[0];
    fireEvent.change(share, { target: { value: '0' } });
    expect(share.getAttribute('aria-invalid')).toBe('true');
    expect(seen.p?.pay?.plan[0].share).toBe(30);
  });

  it('keeps the schedule open while the estimate is not agreed yet', () => {
    show(proj());
    press('Составить график');
    expect(within(sheet('График оплаты')).getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(within(sheet('График оплаты')).getByRole('button', { name: 'Сохранить график' }));
    expect(card().textContent).toContain('Предварительно');
  });

  it('suggests the advance and shows the rest after it is recorded', () => {
    show(proj({ deal }));
    press('Составить график');
    fireEvent.click(within(sheet('График оплаты')).getByRole('button', { name: 'Сохранить график' }));
    press('Записать платёж');
    const d = sheet('Записать платёж');
    expect((within(d).getByLabelText('Сумма') as HTMLInputElement).value).toBe('300');
    expect((within(d).getByLabelText('Дата') as HTMLInputElement).value).toBe('2026-12-29');
    fireEvent.submit(d.querySelector('form') as HTMLFormElement);
    expect(seen.p?.pay?.got.map(x => x.sum)).toEqual([300]);
    expect(plain(currentToast()?.text)).toBe('Платёж записан. Осталось 700,00 BYN');
    expect(plain(card().textContent)).toContain('Осталось 700,00 BYN');
  });

  it('returns a deleted payment', () => {
    const pay: Pay = { plan: [], got: [{ id: 'm', at: '2026-12-20', sum: 300 }] };
    show(proj({ deal, pay }));
    press(/^Удалить: платёж/);
    expect(seen.p?.pay).toBeUndefined();
    act(() => currentToast()?.run?.());
    expect(seen.p?.pay).toEqual(pay);
  });

  it('does not take an empty sum, a future date or a refund above the received sum', () => {
    show(proj({ deal, pay: { plan: [], got: [{ id: 'm', at: '2026-12-20', sum: 300 }] } }));
    press('Записать платёж');
    const d = sheet('Записать платёж');
    const send = () => fireEvent.submit(d.querySelector('form') as HTMLFormElement);
    fireEvent.change(within(d).getByLabelText('Сумма'), { target: { value: '' } });
    send();
    expect(d.textContent).toContain('Впишите сумму');
    fireEvent.change(within(d).getByLabelText('Сумма'), { target: { value: '1 200,50' } });
    fireEvent.change(within(d).getByLabelText('Дата'), { target: { value: '2026-12-30' } });
    send();
    expect(d.textContent).toContain('Дата позже сегодняшней');
    fireEvent.change(within(d).getByLabelText('Дата'), { target: { value: '2026-12-29' } });
    fireEvent.click(within(d).getByLabelText('Возврат'));
    fireEvent.change(within(d).getByLabelText('Сумма'), { target: { value: '301' } });
    send();
    expect(d.textContent).toContain('Вернуть можно не больше полученного');
    expect(seen.p?.pay?.got).toHaveLength(1);
  });

  it('tells that the shares are not 100 % and moves the rest to the last part', () => {
    show(proj({ deal, pay: { plan: [{ id: 'a', name: 'Аванс', share: 30 }, { id: 'b', name: 'После сдачи', share: 60 }], got: [] } }));
    press('Изменить график');
    const d = sheet('График оплаты');
    expect(plain(d.textContent)).toContain('не хватает 10 % (100,00 BYN)');
    fireEvent.click(within(d).getByRole('button', { name: 'Добавить к последней' }));
    expect(seen.p?.pay?.plan.map(x => x.share)).toEqual([30, 70]);
  });

  it('records a payment without prices and does not count the rest', () => {
    show(proj({ market: undefined, pay: { plan: [{ id: 'a', name: 'Аванс', share: 100 }], got: [{ id: 'm', at: '2026-12-20', sum: 300 }] } }));
    const t = plain(card().textContent);
    expect(t).toContain('Получено 300,00 BYN');
    expect(t).toContain('остаток не считается');
    expect(t).not.toContain('Осталось');
  });

  it('marks a part with a passed date', () => {
    show(proj({ deal, pay: { plan: [{ id: 'a', name: 'Аванс', share: 100, due: '2026-12-20' }], got: [] } }));
    expect(card().textContent).toContain('Просрочено');
    expect(card().textContent).toContain('просрочено, было до 20.12.2026');
  });
});

const noop = () => undefined;
const go: HubActions = { open: noop, act: noop, link: noop, nudge: noop, save: noop, tpl: noop, file: noop, drop: noop, backup: noop, saving: false, create: noop, demos: { show: noop, renew: noop, drop: noop }, blank: noop, lib: noop };

describe('the same sums everywhere', () => {
  it.each([['agreed', { deal }], ['not agreed yet', {}]])('%s: estimate, projects and client show one rest', (_name, o) => {
    void _name;
    const p = proj({ ...o, stage: 2, pay: { plan: [{ id: 'a', name: 'Аванс', share: 30 }, { id: 'b', name: 'После сдачи', share: 70 }], got: [{ id: 'm', at: '2026-12-20', sum: 250, note: 'секрет мастера' }] } });
    show(p);
    const own = payLeftOf(card());
    cleanup();
    const share = unpackEstimate(packEstimate(estimateShareOf(p, lib, NOW)));
    if (!share) throw new Error('no share');
    expect(JSON.stringify(share)).not.toContain('секрет мастера');
    render(<EstimateView data={share} onClose={noop} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Оплата' }));
    expect(payLeftOf(card())).toBe(own);
    cleanup();
    const left = projBill(p, lib)?.left ?? -1;
    expect(own).toBe(Math.round(left * 100));
    render(<LibContext.Provider value={{ lib, dispatch: noop }}><ProjectsHub list={[p]} cur={p.id} now={NOW} last={0} dispatch={noop} go={go} /></LibContext.Provider>);
    expect(plain(document.querySelector('.pjh-kpis')?.textContent)).toContain('Осталось получить');
  });

  it('leaves archived projects and examples out of the summary', () => {
    const pay: Pay = { plan: [], got: [{ id: 'm', at: '2026-12-20', sum: 250 }] };
    const p = proj({ deal, pay });
    expect(leftToGet([p, { ...p, archived: 1 }, { ...p, sample: true }, proj()], lib)).toEqual({ n: 1, total: 750 });
    expect(billOf(pay, 1000).left).toBe(750);
  });
});
