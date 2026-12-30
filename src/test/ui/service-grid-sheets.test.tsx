import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CallSheet } from '../../ui/CallSheet';
import { GridCard } from '../../ui/GridCard';
import { calcAll } from '../../core/calc';
import { houseSample } from '../../core/houseSample';
import { sampleProject } from '../../core/project';
import type { Project } from '../../core/types';

vi.setConfig({ testTimeout: 60000 });

const grid = (p: Project) => {
  const dispatch = vi.fn();
  const onPrint = vi.fn();
  const onNet = vi.fn();
  render(<GridCard onClose={() => {}} p={p} a={calcAll(p.lines, p.cfg)} dispatch={dispatch} onPrint={onPrint} onNet={onNet} />);
  return { dispatch, onPrint, onNet, d: screen.getByRole('region', { name: 'Подключение к сети' }) };
};

const call = (p: Project) => {
  const dispatch = vi.fn();
  const onPrint = vi.fn();
  render(<CallSheet open onClose={() => {}} p={p} a={calcAll(p.lines, p.cfg)} dispatch={dispatch} onPrint={onPrint} />);
  return { dispatch, onPrint, d: screen.getByRole('dialog', { name: 'Поиск неисправности' }) };
};

describe('карточка подключения к сети', () => {
  it('для дома показывает шаги, предупреждает о превышении ТУ и печатает документы', () => {
    const h = houseSample();
    const { dispatch, onPrint, d } = grid({ ...h, grid: { ...h.grid, tuKw: '5' } });
    expect(d.textContent).toContain('больше разрешённой по ТУ');
    expect(within(d).queryByRole('button', { name: 'Включить «Частный дом»' })).toBeNull();
    const steps = within(d).getByRole('list', { name: 'Шаги подключения' });
    const boxes = within(steps).getAllByRole('checkbox');
    expect(boxes.some(b => (b as HTMLInputElement).disabled)).toBe(true);
    fireEvent.click(boxes.find(b => !(b as HTMLInputElement).disabled && !(b as HTMLInputElement).checked) as HTMLElement);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ t: 'gridStep', on: true }));
    fireEvent.click(within(d).getByRole('tab', { name: 'Данные для документов' }));
    fireEvent.change(within(d).getByLabelText('Куда обращение'), { target: { value: 'Смолевичский РЭС' } });
    expect(dispatch).toHaveBeenCalledWith({ t: 'grid', field: 'res', value: 'Смолевичский РЭС' });
    fireEvent.change(within(d).getByLabelText('Дата ТУ'), { target: { value: '2026-11-01' } });
    expect(dispatch).toHaveBeenCalledWith({ t: 'grid', field: 'tuDate', value: '2026-11-01' });
    fireEvent.click(within(d).getByRole('radio', { name: 'II' }));
    expect(dispatch).toHaveBeenCalledWith({ t: 'grid', field: 'cat', value: 'II' });
    fireEvent.click(within(d).getByRole('button', { name: 'Печать обращения в РЭС' }));
    expect(onPrint).toHaveBeenCalledWith('res');
    fireEvent.click(within(d).getByRole('button', { name: 'Печать комплекта для надзора' }));
    expect(onPrint).toHaveBeenCalledWith(['gegn', 'a3', 'proto']);
  });

  it('в квартире без групп ведёт в параметры сети и не печатает пустые документы', () => {
    const p = { ...sampleProject(), lines: [] };
    const { onNet, d } = grid(p);
    fireEvent.click(within(d).getByRole('button', { name: 'Включить «Частный дом»' }));
    expect(onNet).toHaveBeenCalled();
    expect(within(d).getByRole('button', { name: 'Печать обращения в РЭС' })).toBeDisabled();
    expect(d.textContent).toContain('Добавьте группы с приборами');
  });
});

describe('окно поиска неисправности', () => {
  it('ведёт вызов: отметки, прибор, замеры, причины, итог и печать', () => {
    const s = sampleProject();
    const id = s.lines[0].id;
    const p = { ...s, call: { sym: 'rcd' as const, date: '2026-12-20', lines: { [id]: { m: 'app' as const, app: 'Чайник', ins: '0.2', leak: 'abc' } }, causes: ['wet'], done: 'Просушили' } };
    const { dispatch, onPrint, d } = call(p);
    expect(d.textContent).toContain('Чайник');
    fireEvent.change(within(d).getByDisplayValue('Чайник'), { target: { value: 'Бойлер' } });
    expect(dispatch).toHaveBeenCalledWith({ t: 'callLine', id, field: 'app', value: 'Бойлер' });
    fireEvent.change(within(d).getByDisplayValue('0,2'), { target: { value: '1' } });
    expect(dispatch).toHaveBeenCalledWith({ t: 'callLine', id, field: 'ins', value: '1' });
    fireEvent.change(within(d).getByDisplayValue('abc'), { target: { value: '3' } });
    expect(dispatch).toHaveBeenCalledWith({ t: 'callLine', id, field: 'leak', value: '3' });
    fireEvent.change(within(d).getByDisplayValue('2026-12-20'), { target: { value: '2026-12-21' } });
    expect(dispatch).toHaveBeenCalledWith({ t: 'callText', field: 'date', value: '2026-12-21' });
    fireEvent.change(within(d).getByDisplayValue('Просушили'), { target: { value: 'Заменили ТЭН' } });
    expect(dispatch).toHaveBeenCalledWith({ t: 'callText', field: 'done', value: 'Заменили ТЭН' });
    const wet = within(d).getByRole('checkbox', { name: /Влага в коробке/ });
    expect(wet).toBeChecked();
    fireEvent.click(wet);
    expect(dispatch).toHaveBeenCalledWith({ t: 'callCause', id: 'wet', on: false });
    fireEvent.click(within(d).getByRole('radio', { name: 'Выбивает автомат' }));
    expect(dispatch).toHaveBeenCalledWith({ t: 'callSym', sym: 'mcb' });
    fireEvent.click(within(d).getByRole('button', { name: 'Печать заключения' }));
    expect(onPrint).toHaveBeenCalledWith('call');
    const reset = within(d).getByRole('button', { name: 'Очистить вызов' });
    fireEvent.click(reset);
    fireEvent.click(within(d).getByRole('button', { name: 'Очистить данные вызова?' }));
    expect(dispatch).toHaveBeenCalledWith({ t: 'callReset' });
  });

  it('при «Нет питания» не спрашивает утечку и без групп показывает пустое состояние', () => {
    const s = sampleProject();
    const { d } = call({ ...s, call: { sym: 'off' } });
    expect(within(d).queryAllByText('Утечка, мА')).toHaveLength(0);
    expect(within(d).getByRole('button', { name: 'Печать заключения' })).toBeDisabled();
  });

  it('без групп говорит, что проверять нечего', () => {
    const { d } = call({ ...sampleProject(), lines: [] });
    expect(within(d).queryByRole('list', { name: 'Группы щитка' })).toBeNull();
  });
});
