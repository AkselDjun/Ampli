import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { PrintDoc } from '../../ui/PrintDoc';
import { calcAll } from '../../core/calc';
import { sampleProject } from '../../core/project';
import { OLD_EMPTY } from '../../core/oldwire';
import { openNetwork, toolsGo, netCard, netOpen, oldCard, oldOpen, wide } from './util';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 60000 });

const pick = (name: string, value: string) => fireEvent.click(document.querySelector(`input[name="${name}"][value="${value}"]`) as HTMLInputElement);

describe('old wiring survey', () => {
  it('opens from the network card, gives a verdict and keeps its row in the group list', () => {
    vi.useFakeTimers();
    render(<App />);
    openNetwork();
    const net = netCard();
    expect(net.querySelector('#nc-tp-lines .nc-go')?.textContent).toContain('что оставить и что заменить');
    fireEvent.click(net.querySelector('#nc-tp-lines .nc-go') as HTMLElement);
    const d = oldCard();
    expect(d.textContent).toContain('Не обследована');
    expect(screen.queryByRole('button', { name: 'Печать заключения' })).toBeNull();
    pick('ow-metal', 'al');
    pick('ow-sec', '2.5');
    pick('ow-pe', 'no');
    fireEvent.change(screen.getByLabelText('Наименьшая изоляция, МОм'), { target: { value: '0.9' } });
    fireEvent.change(screen.getByLabelText('Возраст проводки, лет'), { target: { value: '12' } });
    fireEvent.click(screen.getByLabelText('Изоляция крошится или трескается'));
    expect(stored().list[0].old).toEqual({ ...OLD_EMPTY, metal: 'al', sec: 2.5, pe: 'no', ins: '0.9', age: '12', signs: ['crumble'] });
    expect(d.querySelector('.ed-sub .pill')?.textContent).toBe('Заменить');
    expect(d.querySelector('.ed-sub > span')?.textContent).toMatch(/^\d+ замечани[ея]?, \d+ услови[ея]$/);
    expect(d.querySelectorAll('.ow-gr .bad').length).toBeGreaterThan(0);
    expect(d.querySelector('.ow-gr .ow-no')?.textContent).toBe('01');
    expect(Array.from(d.querySelectorAll('.tile')).map(x => x.textContent).join('|')).toContain('Автомат до16А');
    expect(d.querySelector('.ow-pr')?.textContent).toBe('практика');
    fireEvent.click(screen.getByLabelText('Изоляция крошится или трескается'));
    expect(stored().list[0].old.signs).toEqual([]);
    expect(d.querySelector('.ow-foot')?.textContent).toContain('Печать заключения');
    fireEvent.click(screen.getByRole('button', { name: 'Печать заключения' }));
    expect(document.querySelector('.printdoc.act h1')?.textContent).toBe('Заключение по состоянию электропроводки');
    act(() => { vi.advanceTimersByTime(60); });
    expect(window.print).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(oldOpen()).toBe(false);
    const row = screen.getByRole('button', { name: /^Старая проводка ?, Заменить$/ });
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-current', 'true');
    const d2 = oldCard();
    fireEvent.click(screen.getByRole('button', { name: 'Очистить ответы' }));
    fireEvent.click(screen.getByRole('button', { name: 'Очистить все ответы?' }));
    expect(stored().list[0].old).toBeUndefined();
    expect(d2.textContent).toContain('Не обследована');
    vi.useRealTimers();
  });

  it('opens from the tools menu', () => {
    render(<App />);
    toolsGo('Старая проводка');
    expect(oldCard()).toBeTruthy();
  });

  it('returns to the wiring tab of the network card and gives way to a group', () => {
    wide(true);
    render(<App />);
    openNetwork();
    fireEvent.click(screen.getByRole('tab', { name: 'Проводка групп' }));
    fireEvent.click(netCard().querySelector('#nc-tp-lines .nc-go') as HTMLElement);
    expect(document.querySelector('.rows .row.sel')).toBeNull();
    fireEvent.click(within(oldCard()).getByRole('button', { name: 'Назад: Параметры сети' }));
    expect(netOpen()).toBe(true);
    expect(screen.getByRole('tab', { name: 'Проводка групп' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(netCard().querySelector('#nc-tp-lines .nc-go') as HTMLElement);
    fireEvent.click(document.querySelectorAll<HTMLElement>('.rows .row')[1]);
    expect(oldOpen()).toBe(false);
    expect(document.querySelector('.orow')).toBeNull();
  });

  it('puts what must be replaced first in the conclusion', () => {
    render(<App />);
    toolsGo('Старая проводка');
    pick('ow-metal', 'cu');
    pick('ow-sec', '2.5');
    pick('ow-pe', 'jumper');
    const kinds = Array.from(oldCard().querySelectorAll('.ow-f')).map(x => x.className.slice(-2));
    expect(kinds).toEqual([...kinds].sort((x, y) => ['ad', 'rn', 'ok'].indexOf(x) - ['ad', 'rn', 'ok'].indexOf(y)));
    expect(kinds[0]).toBe('ad');
  });

  it('prints the conclusion with answers and groups', () => {
    const p = { ...sampleProject(), old: { ...OLD_EMPTY, metal: 'cu' as const, sec: 1.5, pe: 'yes' as const, net: 'tncs' as const, panel: 'old' as const, age: '35', signs: ['heat' as const] } };
    render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode="old" />);
    const t = (document.querySelector('.printdoc') as HTMLElement).textContent ?? '';
    expect(t).toContain('медь');
    expect(t).toContain('1,5 мм²');
    expect(t).toContain('старые автоматы');
    expect(t).toContain('35 лет');
    expect(t).toContain('потемнение, оплавление');
    expect(t).toContain('не установлено');
    expect(t).toContain('по практике монтажа');
    expect(t).toContain('проложить новую');
    expect(t).toContain('Вывод: заменить');
  });

  it('prints an empty conclusion', () => {
    const p = { ...sampleProject(), name: '' };
    render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode="old" />);
    const t = (document.querySelector('.printdoc') as HTMLElement).textContent ?? '';
    expect(t).toContain('Вывод: не обследована');
    expect(t).not.toContain('Группы проекта');
  });
});
