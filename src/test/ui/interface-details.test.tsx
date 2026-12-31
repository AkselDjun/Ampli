import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Project } from '../../core/types';
import { calcAll } from '../../core/calc';
import { fieldErr } from '../../core/limits';
import { small } from '../../core/partsteps';
import { newProject } from '../../core/project';
import { partExample } from '../../core/examplepart';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { EstimateTab } from '../../ui/report/EstimateTab';
import { PartDocBody } from '../../ui/part/PartDoc';
import { sample } from '../demo';

const none = () => undefined;
const flat = (): Project => newProject({ ...sample(), sample: false }, 'Дом Анны');
const text = (el: Element | null): string => (el?.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ');
const lib = { lib: emptyLib(), dispatch: none };

afterEach(cleanup);

describe('мелочи интерфейса', () => {
  it('после отправки ссылки предлагает отметить этап', () => {
    const p = flat();
    const sent = vi.fn();
    render(<LibContext.Provider value={lib}><EstimateTab p={p} a={calcAll(p.lines, p.cfg, p)} dispatch={none} onShop={none} onCompare={none} onAdd={none} onSent={sent} /></LibContext.Provider>);
    expect(screen.queryByRole('button', { name: 'Отметить: смета отправлена' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Отправить смету' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Viber или Telegram/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Отметить: смета отправлена' }));
    expect(sent).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Отметить: смета отправлена' })).toBeNull();
  });

  it('пишет цену в BYN и не портит сокращения', () => {
    expect(fieldErr('price', '-1')?.msg).toContain('BYN');
    expect(fieldErr('rate', '-1')?.msg).toContain('BYN');
    expect(small('УЗО на линии нет')).toBe('УЗО на линии нет');
    expect(small('На линии нет УЗО')).toBe('на линии нет УЗО');
  });

  it('склоняет точки в отчёте частичных работ', () => {
    const { part, ...rest } = partExample();
    if (!part) throw new Error('нет данных частичных работ');
    const { container } = render(<LibContext.Provider value={lib}><PartDocBody p={{ ...rest, part: { ...part, sum: true }, extras: [{ id: 'e', name: 'Розетка на балконе', qty: 3, unit: 'точка', price: 10 }] }} /></LibContext.Provider>);
    expect([...container.querySelectorAll('td.r')].map(text)).toContain('3 точки');
  });
});
