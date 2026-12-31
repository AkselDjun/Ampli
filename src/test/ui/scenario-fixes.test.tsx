import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../ui/App';
import { ApprovalSheet } from '../../ui/ApprovalSheet';
import { DrawingA3 } from '../../ui/DrawingA3';
import { NumField } from '../../ui/part/LineCard';
import { offerTotal } from '../../ui/offerTotal';
import { estimateShareOf } from '../../ui/estimateShare';
import { useBackClose } from '../../ui/back';
import { CALCS } from '../../calc/Calcs';
import { calcAll } from '../../core/calc';
import { tierSales } from '../../core/tiers';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line, Project } from '../../core/types';
import { emptyLib } from '../../store/lib';
import { KEY } from '../../store/storage';
import { dlg, wide } from './util';
import { sample } from '../demo';

vi.setConfig({ testTimeout: 30000 });
afterEach(() => { window.history.replaceState(null, '', window.location.pathname); });

const proj = (lines: Line[], o: Partial<Project> = {}): Project => ({ ...newProject({ cfg: defaultCfg(), lines, sample: false }, 'Дом'), lines, ...o });
const open = (p: Project) => {
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
  render(<App />);
};

describe('список групп и карточка', () => {
  it('у помещения видны все УЗО его групп', () => {
    wide(true);
    const at = (name: string, o: Partial<Line> = {}): Line => ({ ...mkLine(name, 'socket', 10, [['Чайник', 1500, 1]]), zone: 'Улица', out: true, ...o });
    const p = proj([at('Розетки'), at('Насос', { type: 'power' }), { ...mkLine('Свет', 'light', 10, [['Люстра', 100, 1]]), zone: 'Комната' }], { cfg: { ...defaultCfg(), prot: 'rcd' } });
    const a = calcAll(p.lines, p.cfg, p);
    const mine = a.uzos.filter(u => u.groups.some(i => i < 2));
    open(p);
    const text = (document.querySelector('[data-zone="Улица"] .zone-m')?.textContent ?? '').replace(/\u00a0/g, ' ');
    expect(new Set(mine.map(u => u.ma)).size).toBe(2);
    for (const u of mine) expect(text).toContain(u.ma + ' мА');
  });

  it('без подобранного автомата потеря напряжения не показана нулём', async () => {
    wide(true);
    open(proj([mkLine('Сауна', 'power', 12, [['Каменка', 20000, 1]])]));
    const tile = (await screen.findByText('Потеря напряжения')).closest('button, .tile, div') as HTMLElement;
    expect(tile.textContent).not.toContain('0,0');
    expect(document.querySelector('.ed-res')?.textContent).toContain('автомат не подобран');
  });
});

describe('ответ заказчика по изменённой смете', () => {
  const p: Project = { ...newProject({ ...sample(), sample: false }, 'Дом Анны'), market: { ref: true, region: 'minsk' } };
  const lib = emptyLib();
  const show = (total: number) => render(<ApprovalSheet approval={{ ref: p.id, name: p.name, tier: 'base', drop: [], total, at: 1 }} list={[p]} onApply={() => undefined} onClose={() => undefined} />);

  it('предупреждает, только если сумма теперь другая', () => {
    const now = offerTotal(p, lib, 'base', []);
    expect(now).toBeGreaterThan(0);
    const same = show(now);
    expect(dlg('Заказчик согласовал смету').textContent).not.toContain('её изменили после отправки');
    same.unmount();
    show(now - 100);
    expect(dlg('Заказчик согласовал смету').textContent).toContain('её изменили после отправки');
  });

  it('считает выбранный вариант так же, как страница заказчика', () => {
    const own = { ...lib, tiers: { ...lib.tiers, on: true } };
    const s = estimateShareOf(p, own, 0);
    const safe = tierSales(p, [s.prices, ...(s.tiers ?? [{}, {}])] as Parameters<typeof tierSales>[1], s.labor, new Set()).find(t => t.def.id === 'safe');
    expect(offerTotal(p, own, 'safe', [])).toBe(safe?.total);
  });
});

describe('поля и калькуляторы', () => {
  const Len = ({ onSet }: { onSet: (v: number | undefined) => void }) => {
    const [v, setV] = useState<number | undefined>();
    return <NumField pos id="len" label="Длина" unit="м" max={300} value={v} onSet={x => { setV(x); onSet(x); }} />;
  };

  it('нулевая длина не записывается и остаётся в поле с ошибкой', () => {
    const set = vi.fn();
    render(<Len onSet={set} />);
    const f = screen.getByLabelText('Длина, м') as HTMLInputElement;
    fireEvent.change(f, { target: { value: '0' } });
    fireEvent.blur(f);
    expect(f.value).toBe('0');
    expect(f.getAttribute('aria-invalid')).toBe('true');
    expect(set).not.toHaveBeenCalled();
    fireEvent.change(f, { target: { value: '12' } });
    expect(set).toHaveBeenLastCalledWith(12);
  });

  it('калькулятор называет большой ток и отрицательное число', () => {
    const Page = CALCS.cable;
    const { container } = render(<Page />);
    const [kw] = Array.from(container.querySelectorAll('input[type="text"]')) as HTMLInputElement[];
    const title = () => container.querySelector('.cp-out h2')?.textContent;
    fireEvent.change(kw, { target: { value: '100' } });
    expect(title()).toMatch(/^Ток .+ А больше 63 А$/);
    fireEvent.change(kw, { target: { value: '-3' } });
    expect(container.querySelector('.f-err')?.textContent).toBe('Больше 0');
    fireEvent.change(kw, { target: { value: '1.5.2' } });
    expect(container.querySelector('.f-err')?.textContent).toBe('Введите число');
  });
});

describe('лист А3', () => {
  const page = (author: string) => {
    const p = proj([mkLine('Свет', 'light', 10, [['Люстра', 100, 1]])], { author });
    render(<DrawingA3 p={p} a={calcAll(p.lines, p.cfg, p)} company="" />);
    return Array.from(document.querySelectorAll('svg.a3 text'));
  };
  it.each([['ИП Образцов О. О.', 'ИП Образцов О. О.'], ['ИП Образцов Олег Олегович', 'ИП Образцов О.О.'], ['Иванов Иван Иванович', 'Иванов И.И.']])('исполнитель «%s»', (from, to) => {
    expect(page(from).map(t => t.textContent)).toContain(to);
  });
  it('подпись формата не ближе 5 мм к краю', () => {
    const t = page('').find(x => x.textContent === 'Формат A3');
    expect(Number(t?.getAttribute('y'))).toBeLessThanOrEqual(292);
  });
});

describe('повтор адреса раздела', () => {
  it('не закрывает раздел, а «Назад» закрывает', async () => {
    window.history.replaceState(null, '', '#estimate');
    const close = vi.fn();
    const View = () => { useBackClose(true, close); return null; };
    render(<View />);
    expect(window.history.state).toEqual({ ampliLayer: true });
    window.history.replaceState(null, '', '#estimate');
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(close).not.toHaveBeenCalled();
    expect(window.history.state).toEqual({ ampliLayer: true });
    window.history.replaceState({ ampliBase: true }, '', '#estimate');
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(close).toHaveBeenCalledTimes(1);
    await act(() => new Promise(r => setTimeout(r, 10)));
  });
});

it('часть оплаты 0 % заказчику не уходит', async () => {
  const { cabinetOf } = await import('../../core/cabinet');
  const p: Project = { ...proj([mkLine('Свет', 'light', 10, [['Люстра', 100, 1]])]), pay: { plan: [{ id: 'a', name: 'Аванс', share: 100 }, { id: 'b', name: 'Пусто', share: 0 }], got: [] } };
  expect(cabinetOf(p, '', [], 100).bill?.plan.map(x => x.name)).toEqual(['Аванс']);
});
