import type { JSX } from 'react';
import { useEffect, useReducer } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { ChangesCard } from '../../ui/report/ChangesCard';
import { WalkTab } from '../../ui/WalkTab';
import { QuoteSheet } from '../../ui/QuoteSheet';
import { PrintDoc } from '../../ui/PrintDoc';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { snapshot } from '../../core/sent';
import { priceBook } from '../../core/refprices';
import { walkPoints } from '../../core/walk';
import { init, reducer } from '../../store/reducer';
import { currentToast } from '../../ui/toast';
import { normLib } from '../../store/lib';
import { LibContext } from '../../store/LibContext';
import type { PrintMode } from '../../ui/WorkSheet';
import type { Line, Project } from '../../core/types';

vi.setConfig({ testTimeout: 60000 });

const IMG = 'data:image/png;base64,' + 'A'.repeat(64);

const lines = (): Line[] => [
  { ...mkLine('Свет', 'light', 10, [['Люстра', 200, 2]]), zone: 'Спальня' },
  { ...mkLine('Розетки', 'socket', 12, [['ТВ', 1500, 1]]), zone: 'Спальня' },
  mkLine('Насос', 'power', 20, [['Скважинный насос', 1100, 1]])
];

const proj = (o: Partial<Project> = {}): Project => ({ ...newProject({ cfg: defaultCfg(), lines: lines(), sample: false }, 'Дом'), client: 'Иванов И. И.', address: 'ул. Лесная, 3', ...o });

const sent = (p: Project, total?: number): Project => ({ ...p, stage: 1, sent: snapshot(calcAll(p.lines, p.cfg).rows, Date.UTC(2026, 11, 1), total) });

const withLib = (el: JSX.Element) => <LibContext.Provider value={{ lib: normLib({}), dispatch: () => undefined }}>{el}</LibContext.Provider>;

const seen: { p: Project | null } = { p: null };
const printed: PrintMode[] = [];

function Harness({ start, view }: { start: Project; view: 'changes' | 'walk' }) {
  const [s, dispatch] = useReducer(reducer, { cur: start.id, list: [start] }, init);
  const p = s.list.find(x => x.id === s.cur) as Project;
  useEffect(() => { seen.p = p; }, [p]);
  const a = calcAll(p.lines, p.cfg);
  const ref = priceBook([], { 'Работа': 1 }, {}, { ref: true }, p.address);
  const book = { sale: ref.prices, labor: ref.labor };
  return view === 'changes'
    ? <ChangesCard p={p} a={a} dispatch={dispatch} book={book} onPrint={m => printed.push(m)} />
    : <WalkTab p={p} dispatch={dispatch} onPrint={m => printed.push(m)} />;
}

const box = () => screen.getByRole('region', { name: /^Изменения после сметы/ });

describe('changes after the estimate', () => {
  it('stays hidden before the estimate is sent and without extras', () => {
    const { container } = render(withLib(<Harness start={proj()} view="changes" />));
    expect(container.textContent).toBe('');
  });

  it('lists group changes, edits extra works and records a signed order', () => {
    const p0 = sent(proj(), 3000);
    const p = { ...p0, lines: p0.lines.map((l, i) => (i === 1 ? { ...l, len: 25 } : l)).filter((_, i) => i !== 2) };
    render(withLib(<Harness start={p} view="changes" />));
    const c = box();
    expect(within(c).getByRole('list', { name: 'Что изменилось' }).textContent).toContain('длина 12 → 25 м');
    expect(c.textContent).toContain('группа удалена');
    fireEvent.click(within(c).getByRole('button', { name: 'Работа' }));
    fireEvent.change(within(c).getByRole('textbox', { name: 'Работа 1' }), { target: { value: 'Перенос розетки' } });
    const qty = within(c).getByRole('textbox', { name: 'Количество: Перенос розетки' });
    fireEvent.change(qty, { target: { value: '3' } });
    fireEvent.blur(qty);
    const unit = within(c).getByRole('textbox', { name: 'Единица: Перенос розетки' });
    fireEvent.change(unit, { target: { value: 'точка' } });
    const price = within(c).getByRole('textbox', { name: 'Цена: Перенос розетки' });
    fireEvent.change(price, { target: { value: '20' } });
    fireEvent.blur(price);
    expect(seen.p?.extras?.[0]).toMatchObject({ name: 'Перенос розетки', qty: 3, unit: 'точка', price: 20 });
    expect(c.textContent).toContain('60,00');
    expect(c.textContent).toMatch(/3\s000,00 BYN/);
    fireEvent.click(within(c).getByRole('button', { name: 'Работа' }));
    fireEvent.click(within(c).getByRole('button', { name: 'Удалить: работа 2' }));
    expect(seen.p?.extras).toHaveLength(1);
    fireEvent.click(within(c).getByRole('button', { name: 'Записать изменения № 1' }));
    expect(seen.p?.orders?.[0]).toMatchObject({ n: 1, base: 3000 });
    expect(seen.p?.extras).toBeUndefined();
    const rec = within(c).getByRole('list', { name: 'Записанные изменения' });
    expect(rec.textContent).toContain('Изменения № 1');
    expect(rec.textContent).toContain('без подписи заказчика');
    fireEvent.click(within(rec).getByRole('button', { name: 'Печать изменений № 1' }));
    expect(printed).toContain('order');
    fireEvent.click(within(rec).getByRole('button', { name: 'Подпись заказчика' }));
    expect(screen.getByRole('dialog', { name: 'Подпись: заказчик' })).toBeTruthy();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Отмена' })); });
    expect(within(c).getByRole('button', { name: 'Записать изменения № 2' }).hasAttribute('disabled')).toBe(true);
  });

  it('says the estimate total was not recorded without prices', () => {
    const p = { ...sent(proj()), extras: [{ id: 'x1', name: '', qty: 1.5, unit: 'м', price: null }] };
    render(withLib(<Harness start={p} view="changes" />));
    const c = box();
    expect(c.textContent).toContain('Группы не менялись с 01.12.2026.');
    expect(c.textContent).toContain('не записана');
    expect(within(c).getByRole('textbox', { name: 'Количество: работа 1' })).toHaveProperty('value', '1,5');
  });

  it('shows a signed order', () => {
    const p = { ...sent(proj(), 1000), orders: [{ n: 1, at: Date.UTC(2026, 11, 5), base: 1000, total: 900, lines: ['01 Свет: длина 10 → 12 м'], extras: [], signs: { client: IMG } }] };
    render(withLib(<Harness start={p} view="changes" />));
    const rec = within(box()).getByRole('list', { name: 'Записанные изменения' });
    expect(rec.textContent).toContain('−100,00 BYN');
    expect(rec.textContent).toContain('заказчик подписал');
    expect(within(rec).getByRole('button', { name: 'Подписать заново' })).toBeTruthy();
  });
});

describe('rough-in walk-through', () => {
  it('asks for appliances when the project has none', () => {
    render(withLib(<Harness start={proj({ lines: [] })} view="walk" />));
    expect(screen.getByText(/Добавьте в группы приборы/)).toBeTruthy();
  });

  it('marks points, adds new ones, ticks checks and moves them to extra works', async () => {
    render(withLib(<Harness start={proj()} view="walk" />));
    const points = screen.getAllByRole('checkbox', { name: /^На месте: / }) as HTMLInputElement[];
    const act = (item: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'Действия: ТВ' }));
      fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(item) }));
    };
    expect(points).toHaveLength(3);
    fireEvent.click(points[0]);
    expect(points[0].checked).toBe(true);
    fireEvent.click(points[0]);
    expect(points[0].checked).toBe(false);
    act('Перенести точку');
    const note = screen.getByRole('textbox', { name: 'Куда перенести: ТВ' });
    await waitFor(() => expect(document.activeElement).toBe(note));
    fireEvent.change(note, { target: { value: '  к окну  ' } });
    fireEvent.blur(note);
    expect(Object.values(seen.p?.walk?.pts ?? {})).toEqual([{ s: 'move', note: 'к окну' }]);
    act('Отменить перенос');
    expect(seen.p?.walk?.pts).toBeUndefined();
    act('Перенести точку');
    fireEvent.change(screen.getByRole('textbox', { name: 'Новая точка' }), { target: { value: 'Розетка у дивана' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Новая точка' }), { target: { value: 'Бра' } });
    fireEvent.submit(screen.getByRole('textbox', { name: 'Новая точка' }).closest('form') as HTMLFormElement);
    fireEvent.click(screen.getByRole('button', { name: 'Удалить: Бра' }));
    expect(seen.p?.walk?.adds).toEqual(['Розетка у дивана']);
    fireEvent.click(screen.getByRole('checkbox', { name: /Кабели в коробках и щитке подписаны/ }));
    expect(seen.p?.walk?.checks).toEqual({ tags: true });
    fireEvent.click(screen.getByRole('checkbox', { name: /Кабели в коробках и щитке подписаны/ }));
    expect(seen.p?.walk?.checks).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Перенести в доп. работы · 2' }));
    expect(seen.p?.extras?.map(e => e.name)).toEqual(['Перенос точки: ТВ, Спальня', 'Дополнительная точка: Розетка у дивана']);
    fireEvent.click(screen.getByRole('button', { name: 'Печать акта обхода' }));
    expect(printed).toContain('walk');
    fireEvent.click(screen.getByRole('button', { name: 'Подпись заказчика' }));
    expect(screen.getByRole('dialog', { name: 'Подпись: заказчик' })).toBeTruthy();
  });

  it('shows the finished walk with a signature', () => {
    const p0 = proj();
    const pts = Object.fromEntries(walkPoints(p0.lines).map(i => [i.key, { s: 'ok' as const }]));
    render(withLib(<Harness start={{ ...p0, walk: { pts, signs: { client: IMG } } }} view="walk" />));
    expect(screen.getByRole('region', { name: 'Итог обхода' }).textContent).toContain('3 из 3 точек');
    expect(screen.queryByRole('button', { name: / на месте: / })).toBeNull();
    expect(screen.getByRole('button', { name: 'Подписать заново' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Перенести в доп/ })).toBeNull();
  });

  it('marks the rest of a room at once and undoes it from the toast', () => {
    render(withLib(<Harness start={proj()} view="walk" />));
    fireEvent.click(screen.getAllByRole('checkbox', { name: /^На месте: / })[0]);
    const before = seen.p?.walk?.pts;
    for (const b of screen.getAllByRole('button', { name: / на месте: / })) fireEvent.click(b);
    expect(Object.values(seen.p?.walk?.pts ?? {})).toEqual([{ s: 'ok' }, { s: 'ok' }, { s: 'ok' }]);
    act(() => currentToast()?.run?.());
    expect(Object.keys(seen.p?.walk?.pts ?? {}).length).toBeLessThan(3);
    expect(seen.p?.walk?.pts).toMatchObject(before ?? {});
  });
});

describe('price range by area', () => {
  it('recounts the range for a house, walls, region and demolition and copies the text', async () => {
    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    render(withLib(<QuoteSheet open onClose={() => undefined} p={proj()} />));
    const d = screen.getByRole('dialog', { name: 'Прикинуть цену' });
    const res = within(d).getByRole('status');
    const first = res.textContent;
    fireEvent.click(within(d).getByRole('radio', { name: 'Студия' }));
    expect(res.textContent).not.toBe(first);
    fireEvent.change(within(d).getByLabelText('Площадь, м²'), { target: { value: '45' } });
    fireEvent.change(within(d).getByLabelText('Стены'), { target: { value: 'concrete' } });
    fireEvent.change(within(d).getByLabelText('Стены'), { target: { value: 'nope' } });
    fireEvent.change(within(d).getByLabelText('Место объекта'), { target: { value: 'village' } });
    fireEvent.click(within(d).getByRole('checkbox', { name: 'Демонтаж старой проводки' }));
    fireEvent.click(within(d).getByRole('radio', { name: 'Газовая' }));
    fireEvent.click(within(d).getByRole('radio', { name: 'Частный дом' }));
    expect(within(d).queryByRole('radio', { name: 'Студия' })).toBeNull();
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: 'Скопировать для заказчика' })); });
    expect(write).toHaveBeenCalledWith(expect.stringContaining('Предварительная стоимость электромонтажа'));
  });
});

describe('printed change orders and walk act', () => {
  it('prints each order on its own page with sums and signatures', () => {
    const p = proj({
      orders: [
        { n: 1, at: Date.UTC(2026, 11, 5), base: 1000, total: 1100, lines: ['01 Свет: длина 10 → 12 м'], extras: [{ id: 'x1', name: 'Перенос розетки', qty: 2, unit: 'шт', price: 50 }], signs: { client: IMG } },
        { n: 2, at: Date.UTC(2026, 11, 6), base: null, total: 1200, lines: [], extras: [{ id: 'x2', name: '', qty: 0.5, unit: 'м', price: null }] }
      ]
    });
    render(withLib(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode="order" />));
    const pages = document.querySelectorAll('.pd-page');
    expect(pages).toHaveLength(2);
    expect(pages[0].textContent).toContain('Изменения к смете № 1');
    expect(pages[0].textContent).toContain('+100,00 BYN');
    expect(pages[0].textContent).toContain('Перенос розетки');
    expect(pages[1].textContent).toContain('Группы не менялись.');
    expect(pages[1].textContent).toContain('не записана');
  });

  it('says there is nothing to print without orders', () => {
    const p = proj();
    render(withLib(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode="order" />));
    expect(document.body.textContent).toContain('Изменения к смете ещё не записаны.');
  });

  it('prints the walk act with decisions, new points and checks', () => {
    const p0 = proj({ client: '', author: '' });
    const keys = walkPoints(p0.lines).map(i => i.key);
    const p = { ...p0, walk: { pts: { [keys[0]]: { s: 'ok' as const }, [keys[1]]: { s: 'move' as const, note: 'к окну' }, [keys[2]]: { s: 'move' as const } }, adds: ['Бра'], checks: { ins: true } } };
    render(withLib(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode="walk" />));
    const t = document.body.textContent ?? '';
    expect(t).toContain('Акт чернового обхода');
    expect(t).toContain('на месте');
    expect(t).toContain('перенести: к окну');
    expect(t).toContain('Бра');
    expect(t).toContain('Изоляция кабелей измерена до штукатурки: да');
    expect(t).toContain('Кабели в коробках и щитке подписаны: нет');
  });

  it('adds extra works to the acceptance act', () => {
    const p = proj({ extras: [{ id: 'x1', name: 'Перенос розетки', qty: 1, unit: 'шт', price: 40 }] });
    render(withLib(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode="accept" />));
    expect(document.body.textContent).toContain('Перенос розетки');
  });
});
