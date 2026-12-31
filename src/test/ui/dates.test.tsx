import { useEffect, useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Project } from '../../core/types';
import type { Visit } from '../../core/visits';
import { newProject } from '../../core/project';
import { init, reducer } from '../../store/reducer';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { ProjectsHub } from '../../ui/ProjectsHub';
import type { HubActions } from '../../ui/ProjectsHub';
import { wide } from './util';
import { currentToast, dismissToast } from '../../ui/toast';
import { sample } from '../demo';

const NOW = new Date(2026, 11, 29, 12).getTime();
const seen: { list: Project[]; ics: string[] } = { list: [], ics: [] };
const lib = emptyLib();
const none = () => undefined;
const go = { open: none, act: none, link: none, nudge: none, save: none, tpl: none, file: none, drop: none, backup: none, saving: false, create: none, demos: { show: none, renew: none, drop: none }, blank: none, lib: none } as HubActions;
const proj = (id: string, visits?: Visit[], o: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, 'Объект ' + id), id, ...(visits ? { visits } : {}), ...o });
const v = (id: string, day: string, o: Partial<Visit> = {}): Visit => ({ id, kind: 'measure', day, ...o });

function Harness({ start }: { start: Project[] }) {
  const [s, dispatch] = useReducer(reducer, { cur: start[0].id, list: start }, init);
  useEffect(() => { seen.list = s.list; }, [s.list]);
  return <LibContext.Provider value={{ lib, dispatch: none }}><ProjectsHub list={s.list} cur={s.cur} now={NOW} last={0} dispatch={dispatch} go={go} /></LibContext.Provider>;
}
const show = (...start: Project[]) => render(<Harness start={start} />);
const of = (id: string) => seen.list.find(p => p.id === id)?.visits;
const dates = () => fireEvent.click(screen.getByRole('radio', { name: 'Сроки' }));
const box = () => within(document.querySelector('.dt-box') as HTMLElement);
const undo = () => act(() => currentToast()?.run?.());

beforeEach(() => {
  wide(true);
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  dismissToast();
  seen.ics = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { void (b as Blob).text().then(t => seen.ics.push(t)); return 'blob:x'; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); wide(false); });

describe('даты в карточке объекта', () => {
  it('добавляет, меняет, отмечает и удаляет дату с возвратом', () => {
    show(proj('1'));
    fireEvent.click(box().getByRole('button', { name: 'Добавить дату' }));
    let d = within(screen.getByRole('dialog', { name: 'Добавить дату' }));
    expect(d.queryByLabelText('Объект')).toBeNull();
    fireEvent.change(d.getByLabelText('Что'), { target: { value: 'own' } });
    fireEvent.click(d.getByRole('button', { name: 'Добавить' }));
    fireEvent.submit(document.querySelector('.dt-form') as HTMLFormElement);
    expect(d.getByText('Впишите название')).toBeTruthy();
    expect(of('1')).toBeUndefined();
    fireEvent.change(d.getByLabelText('Название'), { target: { value: 'Привезти щит' } });
    fireEvent.change(d.getByLabelText('День'), { target: { value: '2024-12-30' } });
    expect(d.getByText('Дата уже прошла')).toBeTruthy();
    fireEvent.change(d.getByLabelText('День'), { target: { value: '2026-12-30' } });
    expect(d.queryByText('Дата уже прошла')).toBeNull();
    fireEvent.change(d.getByLabelText('Время'), { target: { value: '09:00' } });
    fireEvent.submit(document.querySelector('.dt-form') as HTMLFormElement);
    expect(of('1')).toMatchObject([{ kind: 'own', name: 'Привезти щит', day: '2026-12-30', time: '09:00' }]);
    expect(currentToast()?.text).toBe('Напоминание добавлено: Привезти щит, завтра');

    fireEvent.click(box().getByRole('button', { name: /^Изменить: Привезти щит/ }));
    d = within(screen.getByRole('dialog', { name: 'Изменить напоминание' }));
    fireEvent.change(d.getByLabelText('День'), { target: { value: '' } });
    fireEvent.submit(document.querySelector('.dt-form') as HTMLFormElement);
    expect(d.getByText('Укажите день')).toBeTruthy();
    fireEvent.change(d.getByLabelText('День'), { target: { value: '2027-01-04' } });
    fireEvent.submit(document.querySelector('.dt-form') as HTMLFormElement);
    expect(of('1')).toMatchObject([{ day: '2027-01-04', time: '09:00' }]);

    fireEvent.click(box().getByRole('checkbox'));
    expect(of('1')?.[0].done).toBe(true);
    fireEvent.click(box().getByRole('button', { name: 'Удалить: Привезти щит' }));
    expect(of('1')).toBeUndefined();
    undo();
    expect(of('1')).toMatchObject([{ name: 'Привезти щит', done: true }]);
  });

  it('возвращает дату тому объекту, у которого её удалили, а не открытому', () => {
    show(proj('1'), proj('2', [v('a', '2026-12-30')]));
    fireEvent.click(screen.getByRole('button', { name: /^Объект 2/ }));
    fireEvent.click(box().getByRole('button', { name: 'Удалить: Замер' }));
    expect(of('2')).toBeUndefined();
    undo();
    expect(of('2')).toEqual([v('a', '2026-12-30')]);
    expect(of('1')).toBeUndefined();
  });

  it('на двадцатой дате добавление закрыто с пояснением', () => {
    show(proj('1', Array.from({ length: 20 }, (_, i) => v('v' + i, '2026-12-30'))));
    expect((box().getByRole('button', { name: 'Добавить дату' }) as HTMLButtonElement).disabled).toBe(true);
    expect(box().getByText('Записано 20 дат, это предел.')).toBeTruthy();
  });

  it('весь объект уходит в календарь одним файлом', async () => {
    show(proj('1', [v('a', '2026-12-30'), v('b', '2026-12-31', { kind: 'rough' }), v('c', '2026-12-20', { done: true })]));
    fireEvent.click(box().getByRole('button', { name: 'Все даты в календарь' }));
    await vi.waitFor(() => expect(seen.ics).toHaveLength(1));
    expect(seen.ics[0].match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
});

describe('вид «Сроки»', () => {
  it('показывает просроченное в сводке и списком по всем объектам', () => {
    show(proj('1', [v('a', '2026-12-28'), v('b', '2026-12-30', { time: '09:00' })]), proj('2', [v('a', '2026-12-30', { time: '09:00' })]));
    expect(screen.getByText('Просрочено: 1')).toBeTruthy();
    dates();
    expect(screen.getAllByRole('region').map(x => x.getAttribute('aria-label')).filter(x => x === 'Просрочено' || x === 'Ближайшие 7 дней')).toEqual(['Просрочено', 'Ближайшие 7 дней']);
    expect(screen.getByText('Пересекаются: Объект 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Выполнено: Замер, Объект 2' }));
    expect(of('2')?.[0].done).toBe(true);
    expect(screen.queryByText(/Пересекаются/)).toBeNull();
    undo();
    expect(of('2')?.[0].done).toBeUndefined();
  });

  it('пустой экран ведёт к первой дате и даёт выбрать объект', () => {
    show(proj('1'), proj('2'), proj('3', undefined, { archived: 5 }));
    dates();
    expect(screen.getByText('Дат пока нет')).toBeTruthy();
    fireEvent.click(document.querySelector('.dt-new') as HTMLElement);
    const d = within(screen.getByRole('dialog', { name: 'Добавить дату' }));
    const pick = d.getByLabelText('Объект') as HTMLSelectElement;
    expect([...pick.options].map(o => o.text)).toEqual(['Объект 1', 'Объект 2']);
    fireEvent.change(pick, { target: { value: '2' } });
    fireEvent.submit(document.querySelector('.dt-form') as HTMLFormElement);
    expect(of('2')).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Сегодня' })).toBeTruthy();
  });

  it('без своих проектов переключателя нет', () => {
    show(proj('1', undefined, { sample: true }));
    expect(screen.queryByRole('radio', { name: 'Сроки' })).toBeNull();
  });
});
