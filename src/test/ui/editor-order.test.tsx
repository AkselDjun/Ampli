import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from '../../ui/App';
import { click, edPop, edTab, netCard, openNetwork, wide } from './util';

const open = (name: string): HTMLElement => {
  const row = Array.from(document.querySelectorAll<HTMLElement>('.rows .row')).find(x => x.textContent?.includes(name));
  fireEvent.click(row as HTMLElement);
  return document.querySelector('[aria-label="Редактор группы"]') as HTMLElement;
};

const label = (ed: HTMLElement, text: string): Element => {
  const el = Array.from(ed.querySelectorAll('.lbl')).find(x => x.textContent === text);
  if (!el) throw new Error('no label ' + text);
  return el;
};

const tabs = (ed: HTMLElement): (string | null | undefined)[] => Array.from(ed.querySelectorAll('[role="tab"]')).map(x => x.firstChild?.textContent);

const before = (a: Element, b: Element): boolean => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('group editor order', () => {
  it('puts the result first, then appliances, line, measurements, notes and calculation', () => {
    wide(true);
    render(<App />);
    const ed = open('Духовой');
    expect(tabs(ed)).toEqual(['Приборы', 'Линия и аппарат', 'Замеры', 'Заметки', 'Расчёт']);
    edPop('Защита от утечки');
    const chain = [ed.querySelector('.ed-res'), ed.querySelector('[role="tablist"]'), ed.querySelector('.apps'), label(ed, 'Тип'), label(ed, 'Помещение'), label(ed, 'Длина до распредкоробки, м'), label(ed, 'Защита от утечки'), ed.querySelector('.meas'), ed.querySelector('.gn'), ed.querySelector('.why-b')] as Element[];
    chain.slice(1).forEach((el, i) => expect(before(chain[i], el)).toBe(true));
  });

  it('keeps the open tab when switching groups', () => {
    wide(true);
    render(<App />);
    let ed = open('Варочная');
    expect(ed.querySelector('.apps')).toBeVisible();
    edTab('Расчёт');
    ed = open('Свет');
    expect(ed.querySelector('.why-b')).toBeVisible();
    expect(ed.querySelectorAll('.why-b dt').length).toBeGreaterThan(2);
  });

  it('hides the calculation of a group without appliances and returns to the appliance list', () => {
    wide(true);
    render(<App />);
    const ed = open('Варочная');
    edTab('Расчёт');
    ed.querySelectorAll('.a-del').forEach(b => fireEvent.click(b));
    expect(ed.querySelector('.why-b')).toBeNull();
    expect(tabs(ed)).toEqual(['Приборы', 'Линия и аппарат', 'Замеры', 'Заметки']);
    expect(document.getElementById('ed-tp-apps')).toBeVisible();
  });

  it('steps through the groups in the order of the list', () => {
    wide(true);
    render(<App />);
    open('Свет: комнаты');
    const btn = (n: string) => document.querySelector(`#editor [aria-label="${n}"]`) as HTMLButtonElement;
    const name = () => (document.querySelector('.ed-name') as HTMLInputElement).value;
    const list = Array.from(document.querySelectorAll('.rows .row-name')).map(x => x.textContent);
    expect(btn('Предыдущая группа')).toBeDisabled();
    fireEvent.click(btn('Следующая группа'));
    expect(name()).toBe(list[1]);
    fireEvent.click(btn('Предыдущая группа'));
    expect(name()).toBe(list[0]);
  });

  it('places the phase next to the line length on a three-phase supply', () => {
    wide(true);
    render(<App />);
    openNetwork();
    fireEvent.click(document.querySelector('input[name="sup"][value="3"]') as HTMLElement);
    click(netCard(), 'Закрыть параметры сети');
    const ed = open('Варочная');
    const core = ed.querySelector('.ed-core') as HTMLElement;
    expect(core.querySelector('.len-f')?.nextElementSibling).toHaveClass('ph-f');
  });
});

describe('appliance chips by screen width', () => {
  const presets = (ed: HTMLElement) => ed.querySelectorAll('.chips:not(.often) .chip:not(.custom):not(.more)').length;

  it('shows three suggestions on a phone and the rest on demand', () => {
    wide(false);
    render(<App />);
    const ed = open('Розетки: гостиная');
    expect(presets(ed)).toBe(3);
    const more = ed.querySelector('.chip.more') as HTMLElement;
    const rest = Number(/\d+/.exec(more.textContent ?? '')?.[0]);
    expect(rest).toBeGreaterThan(0);
    fireEvent.click(more);
    expect(presets(ed)).toBe(3 + rest);
    expect(more.textContent).toBe('Свернуть');
  });

  it('shows six suggestions on a wide screen', () => {
    wide(true);
    render(<App />);
    expect(presets(open('Розетки: гостиная'))).toBe(6);
  });
});

describe('one room field', () => {
  it('has no separate location field and explains where the room is printed', () => {
    wide(true);
    render(<App />);
    const ed = open('Розетки: гостиная');
    expect(ed.textContent).not.toContain('Где находится');
    expect(ed.querySelector('[aria-label="Где находится группа"]')).toBeNull();
    expect(ed.querySelectorAll('input.ed-zone').length).toBe(1);
  });
});
