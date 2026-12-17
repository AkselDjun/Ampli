import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { HomeCard, ProjectStrip, TodoBox, TodoSheet } from '../../ui/Cockpit';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine, sample } from '../../core/templates';
import { newProject } from '../../core/project';
import type { Project } from '../../core/types';

const over = () => calcAll([mkLine('Плита', 'power', 5, [['x', 3500, 1]]), mkLine('Розетки', 'socket', 90, [['Обогреватель', 3000, 1]])], { ...defaultCfg(), alloc: 15 });
const proj = (stage?: number, isSample = false): Project => {
  const s = sample();
  return { ...newProject(s, 'Квартира Петровых'), sample: isSample, ...(stage ? { stage } : {}) };
};

describe('«Что сделать» на компьютере', () => {
  it('показывает три пункта и раскрывает остальные', () => {
    const p = proj();
    const a = calcAll(p.lines, p.cfg);
    render(<TodoBox a={a} onGroup={vi.fn()} onFix={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Что сделать' })).toBeInTheDocument();
    expect(document.querySelectorAll('.td')).toHaveLength(3);
    const more = screen.getByRole('button', { name: /^Ещё \d+/ });
    fireEvent.click(more);
    expect(document.querySelectorAll('.td').length).toBeGreaterThan(3);
    expect(more).toHaveAttribute('aria-expanded', 'true');
  });

  it('открывает группу по номеру из совета и по названию из замечания', () => {
    const a = over();
    const onGroup = vi.fn();
    render(<TodoBox a={a} onGroup={onGroup} onFix={vi.fn()} />);
    const t = document.querySelector('button.td-t') as HTMLElement;
    expect(t.textContent).toMatch(/^0\d · /);
    fireEvent.click(t);
    expect(onGroup).toHaveBeenCalled();
  });

  it('говорит, когда делать нечего', () => {
    render(<TodoBox a={calcAll([], defaultCfg())} onGroup={vi.fn()} onFix={vi.fn()} />);
    expect(screen.getByText('Нарушений и советов нет.')).toBeInTheDocument();
  });

  it('предлагает исправление замечания по щитку', () => {
    const onFix = vi.fn();
    const a = calcAll([mkLine('Плита', 'power', 5, [['x', 14000, 1]])], { ...defaultCfg(), alloc: 15 });
    render(<TodoBox a={a} onGroup={vi.fn()} onFix={onFix} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Включить 3 фазы' })[0]);
    expect(onFix).toHaveBeenCalledWith('phase3');
  });
});

describe('сводка проекта на компьютере', () => {
  it('показывает этап, следующий шаг, мощность, ввод и проверки', () => {
    const p = proj();
    const a = calcAll(p.lines, p.cfg);
    const onAct = vi.fn();
    const onNet = vi.fn();
    render(<ProjectStrip p={p} a={a} onAct={onAct} onNet={onNet} onBlank={vi.fn()} />);
    const box = screen.getByRole('region', { name: 'Сводка проекта' });
    expect(within(box).getByRole('list', { name: 'Этап проекта' }).querySelector('[aria-current="step"]')?.textContent).toBe('Расчёт');
    expect(box.textContent).toContain('Нарушений нет: отправьте смету заказчику');
    fireEvent.click(within(box).getByRole('button', { name: 'Открыть смету' }));
    expect(onAct).toHaveBeenCalledWith(expect.objectContaining({ sheet: 'estimate' }));
    fireEvent.click(within(box).getByRole('button', { name: /Изменить выделенную мощность/ }));
    expect(onNet).toHaveBeenCalled();
    expect(box.textContent).toContain('0 нарушений');
  });

  it('у примера вместо этапа предлагает создать свой проект', () => {
    const p = proj(undefined, true);
    const onNew = vi.fn();
    render(<ProjectStrip p={p} a={calcAll(p.lines, p.cfg)} onAct={vi.fn()} onNet={vi.fn()} onNew={onNew} onBlank={vi.fn()} />);
    expect(screen.queryByRole('list', { name: 'Этап проекта' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Создать свой проект' }));
    expect(onNew).toHaveBeenCalled();
  });

  it('пишет, на сколько мощность больше выделенной', () => {
    const p = proj();
    const a = calcAll([mkLine('Плита', 'power', 5, [['x', 9000, 1]])], { ...defaultCfg(), alloc: 5 });
    render(<ProjectStrip p={p} a={a} onAct={vi.fn()} onNet={vi.fn()} onBlank={vi.fn()} />);
    expect(document.querySelector('.cp .ks-s em')?.textContent).toMatch(/^больше выделенной на /);
  });
});

describe('сводка проекта на телефоне', () => {
  it('открывает щиток, «Что сделать» и следующий шаг', async () => {
    const p = proj(2);
    const a = calcAll(p.lines, p.cfg);
    const onPanel = vi.fn();
    const onTodo = vi.fn();
    const onAct = vi.fn();
    render(<HomeCard p={p} a={a} onNet={vi.fn()} onStage={vi.fn()} onAct={onAct} onPanel={onPanel} onTodo={onTodo} />);
    expect(document.querySelector('.hc-of')?.textContent).toBe('3 из 5');
    fireEvent.click(screen.getByRole('button', { name: /^Щиток/ }));
    expect(onPanel).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Что сделать/ }));
    expect(onTodo).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Открыть замеры' }));
    expect(onAct).toHaveBeenCalledWith(expect.objectContaining({ tab: 'meas' }));
  });
});

describe('«Что сделать» окном на телефоне', () => {
  it('закрывает окно и применяет исправление', () => {
    const onClose = vi.fn();
    const onGroup = vi.fn();
    const onFix = vi.fn();
    const a = calcAll([mkLine('Плита', 'power', 5, [['x', 14000, 1]])], { ...defaultCfg(), alloc: 15 });
    render(<TodoSheet open onClose={onClose} a={a} onGroup={onGroup} onFix={onFix} />);
    expect(screen.getByText('Сначала нарушения, затем замечания и советы')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Включить 3 фазы' })[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onFix).toHaveBeenCalledWith('phase3');
    expect(onGroup).not.toHaveBeenCalled();
  });

  it('открывает группу из списка', () => {
    const onClose = vi.fn();
    const onGroup = vi.fn();
    render(<TodoSheet open onClose={onClose} a={over()} onGroup={onGroup} onFix={vi.fn()} />);
    fireEvent.click(document.querySelector('button.td-t') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onGroup).toHaveBeenCalled();
  });

  it('говорит, когда делать нечего', () => {
    render(<TodoSheet open onClose={vi.fn()} a={calcAll([], defaultCfg())} onGroup={vi.fn()} onFix={vi.fn()} />);
    expect(screen.getByText('Нарушений и советов нет.')).toBeInTheDocument();
    expect(screen.queryByText('Сначала нарушения, затем замечания и советы')).toBeNull();
  });
});
