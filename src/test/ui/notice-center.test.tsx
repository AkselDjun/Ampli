import { useEffect, useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Project } from '../../core/types';
import type { Place } from '../../core/notices';
import { newProject } from '../../core/project';
import { sample } from '../demo';
import { examples } from '../../core/examples';
import { init, reducer } from '../../store/reducer';
import type { Action } from '../../store/reducer';
import { emptyLib } from '../../store/lib';
import { currentBox, editBox, forgetBox } from '../../store/noticebox';
import { NoticeCenter } from '../../ui/NoticeCenter';
import { useNoticeCount } from '../../ui/noticeCount';
import { currentToast, dismissToast } from '../../ui/toast';
import { wide } from './util';

const NOW = new Date(2026, 11, 30, 12).getTime();
const lib = emptyLib();
const none = () => undefined;
const seen: { list: Project[]; send: (a: Action) => void } = { list: [], send: none };
const go = vi.fn<(id: string, place: Place) => void>();

const proj = (id: string, o: Partial<Project> = {}): Project => {
  const p = newProject({ ...sample(), sample: false }, 'Объект ' + id);
  return { ...p, id, stage: 2, lines: p.lines.map((l, i) => (i === 6 ? { ...l, dev: { In: 16 } } : l)), ...o };
};
const buy = (day: string): Partial<Project> => ({ visits: [{ id: 'b', kind: 'buy', day }] });

const Bell = () => <output>{useNoticeCount()}</output>;
const noticeCount = () => Number(document.querySelector('output')?.textContent);

function Harness({ start, open }: { start: Project[]; open: boolean }) {
  const [s, dispatch] = useReducer(reducer, { cur: start[0].id, list: start }, init);
  useEffect(() => { seen.list = s.list; seen.send = dispatch; }, [s.list]);
  return <><div id="ab-note" /><Bell /><NoticeCenter open={open} onClose={none} list={s.list} cur={s.cur} lib={lib} dispatch={dispatch} onGo={go} /></>;
}
const show = (start: Project[], open = true) => render(<Harness start={start} open={open} />);
const box = () => within(screen.getByRole('dialog', { name: 'Уведомления' }));
const rows = (title: string) => box().queryAllByRole('heading', { level: 4 }).filter(h => h.textContent?.endsWith(title));
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  wide(true);
  localStorage.clear();
  forgetBox();
  dismissToast();
  go.mockClear();
  vi.useFakeTimers({ now: NOW });
  editBox(b => ({ ...b, known: [] }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); wide(false); });

describe('центр уведомлений', () => {
  it('нарушение закрывается само, когда группа исправлена', () => {
    show([proj('1')]);
    expect(box().getByRole('region', { name: 'Критичные' })).toBeTruthy();
    const id = seen.list[0].lines[6].id;
    act(() => seen.send({ t: 'lineDev', id, field: 'In', value: null }));
    wait(1000);
    expect(box().queryByRole('region', { name: 'Критичные' })).toBeNull();
  });

  it('правки проекта не создают второго уведомления', () => {
    show([proj('1', buy('2026-12-30'))]);
    expect(rows('Сегодня закупка')).toHaveLength(1);
    act(() => seen.send({ t: 'meta', id: '1', field: 'name', value: 'Дача' }));
    wait(60_000);
    expect(rows('Сегодня закупка')).toHaveLength(1);
  });

  it('открывает место, а не просто проект', () => {
    show([proj('1', buy('2026-12-30'))]);
    fireEvent.click(box().getByRole('button', { name: /^Где купить/ }));
    expect(go).toHaveBeenLastCalledWith('1', { k: 'shop' });
    fireEvent.click(box().getByRole('button', { name: /^Открыть группу/ }));
    expect(go).toHaveBeenLastCalledWith('1', { k: 'group', id: seen.list[0].lines[6].id });
  });

  it('«Выполнено» закрывает дату в проекте и возвращается', () => {
    show([proj('1', buy('2026-12-30'))]);
    fireEvent.click(box().getByRole('button', { name: /^Выполнено/ }));
    expect(seen.list[0].visits?.[0].done).toBe(true);
    expect(rows('Сегодня закупка')).toHaveLength(0);
    act(() => currentToast()?.run?.());
    expect(rows('Сегодня закупка')).toHaveLength(1);
  });

  it('фильтр по объекту не меняет число на колокольчике', () => {
    show([proj('1'), proj('2', buy('2026-12-30'))]);
    wait(100);
    const all = noticeCount();
    expect(all).toBe(3);
    fireEvent.change(box().getByRole('combobox', { name: 'Объект' }), { target: { value: '1' } });
    expect(rows('Сегодня закупка')).toHaveLength(0);
    expect(noticeCount()).toBe(all);
  });

  it('сообщение ждёт, пока в поле печатают, и показывается один раз', () => {
    const soon = proj('1', { lines: [], visits: [{ id: 'b', kind: 'buy', day: '2026-12-30', time: '12:30' }] });
    show([soon], false);
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    wait(10_000);
    expect(document.querySelector('.ab-note')).toBeNull();
    field.blur();
    field.remove();
    wait(5000);
    expect(document.querySelector('.ab-note')?.textContent).toContain('закупка');
    wait(25_000);
    expect(document.querySelector('.ab-note')).toBeNull();
    wait(60_000);
    expect(document.querySelector('.ab-note')).toBeNull();
  });

  it('отложенное уходит в свой раздел и возвращается кнопкой', () => {
    show([proj('1', buy('2026-12-30'))]);
    fireEvent.click(box().getByRole('button', { name: /^Отложить: Сегодня закупка/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'На час' }));
    expect(within(box().getByRole('region', { name: 'Отложенные' })).getByText('Отложено до 13:00')).toBeTruthy();
    fireEvent.click(box().getByRole('button', { name: /^Вернуть сейчас/ }));
    expect(box().queryByRole('region', { name: 'Отложенные' })).toBeNull();
    fireEvent.click(box().getByRole('button', { name: /^Отложить: Сегодня закупка/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'На неделю' }));
    act(() => currentToast()?.run?.());
    expect(box().queryByRole('region', { name: 'Отложенные' })).toBeNull();
    expect(rows('Сегодня закупка')).toHaveLength(1);
  });

  it('«Прочитать все» обнуляет число, но нарушение остаётся в списке', () => {
    show([proj('1', buy('2026-12-30'))]);
    wait(100);
    expect(noticeCount()).toBe(2);
    fireEvent.click(box().getByRole('button', { name: 'Прочитать все' }));
    expect(noticeCount()).toBe(0);
    expect(box().getByRole('region', { name: 'Критичные' })).toBeTruthy();
    expect(box().queryByRole('button', { name: 'Прочитать все' })).toBeNull();
  });

  it('при первом запуске старое лежит одной сводкой', () => {
    forgetBox();
    localStorage.clear();
    show([proj('1', buy('2026-12-20')), proj('2', buy('2026-12-21'))]);
    expect(box().getByRole('region', { name: 'Накопилось раньше' }).textContent).toContain('2 просроченные даты');
    fireEvent.click(box().getByRole('button', { name: 'Отметить прочитанным' }));
    expect(box().queryByRole('region', { name: 'Накопилось раньше' })).toBeNull();
    expect(noticeCount()).toBe(0);
  });

  it('настройки выключают вид и меняют тихие часы, а нарушения выключить нельзя', () => {
    show([proj('1', buy('2026-12-30'))]);
    fireEvent.click(box().getByRole('radio', { name: 'Настройки' }));
    expect(box().getByRole<HTMLInputElement>('checkbox', { name: /^Опасные нарушения/ }).disabled).toBe(true);
    fireEvent.click(box().getByRole('checkbox', { name: /^Даты объектов/ }));
    fireEvent.change(box().getByLabelText('С'), { target: { value: '20:00' } });
    expect(currentBox().quiet.from).toBe('20:00');
    fireEvent.change(box().getByLabelText('С'), { target: { value: '' } });
    expect(currentBox().quiet.from).toBe('20:00');
    fireEvent.click(box().getByRole('checkbox', { name: /^Не показывать сообщения/ }));
    expect(box().queryByLabelText('С')).toBeNull();
    fireEvent.click(box().getByRole('radio', { name: 'Список' }));
    expect(rows('Сегодня закупка')).toHaveLength(0);
    expect(box().getByRole('region', { name: 'Критичные' })).toBeTruthy();
  });

  it('сообщение открывает то же место и отмечает запись прочитанной', () => {
    show([proj('1', { lines: [], visits: [{ id: 'b', kind: 'buy', day: '2026-12-30', time: '12:30' }] })], false);
    wait(5000);
    expect(noticeCount()).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Где купить' }));
    expect(go).toHaveBeenLastCalledWith('1', { k: 'shop' });
    expect(document.querySelector('.ab-note')).toBeNull();
    expect(noticeCount()).toBe(0);
  });
});

describe('уведомления учебного примера', () => {
  const lesson = () => box().queryByRole('region', { name: /Учебные уведомления/ });
  const made = () => examples(NOW);

  it('видны только у открытого примера, на колокольчик и всплывающие сообщения не влияют', () => {
    const [flat, house] = made();
    show([flat, house, proj('1', { lines: [] })]);
    expect(within(lesson() as HTMLElement).getByText(/Завтра в 10:00 закупка/)).toBeTruthy();
    expect(within(lesson() as HTMLElement).queryByText(/Снять показания/)).toBeNull();
    expect(noticeCount()).toBe(0);
    wait(30_000);
    expect(document.querySelector('.ab-note')).toBeNull();
  });

  it('у дома сразу видно, что смета устарела', () => {
    show([made()[1]]);
    expect(within(lesson() as HTMLElement).getByText('Смета устарела')).toBeTruthy();
  });

  it('у обычного проекта раздела нет', () => {
    show([proj('1'), ...made()]);
    expect(lesson()).toBeNull();
    expect(noticeCount()).toBe(1);
  });

  it('дату можно отложить и выполнить', () => {
    show(made());
    const row = () => within((lesson() as HTMLElement).querySelector('[data-notice^="date:"]') as HTMLElement);
    fireEvent.click(row().getByRole('button', { name: /^Отложить/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'На час' }));
    expect(row().getByText(/Отложено до/)).toBeTruthy();
    fireEvent.click(row().getByRole('button', { name: /^Вернуть сейчас/ }));
    fireEvent.click(row().getByRole('button', { name: /^Выполнено/ }));
    wait(1000);
    expect((lesson() as HTMLElement).querySelector('[data-notice^="date:"]')).toBeNull();
  });
});
