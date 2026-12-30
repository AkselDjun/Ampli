import { useEffect, useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Project } from '../../core/types';
import type { Place } from '../../core/notices';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { init, reducer } from '../../store/reducer';
import type { Action } from '../../store/reducer';
import { emptyLib } from '../../store/lib';
import { editBox, forgetBox } from '../../store/noticebox';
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
});
