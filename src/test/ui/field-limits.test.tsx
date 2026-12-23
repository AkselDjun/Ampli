import type { JSX } from 'react';
import { useReducer } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { QuoteSheet } from '../../ui/QuoteSheet';
import { ChangesCard } from '../../ui/report/ChangesCard';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { snapshot } from '../../core/sent';
import { priceBook } from '../../core/refprices';
import { TEXT_MAX } from '../../core/limits';
import { init, reducer } from '../../store/reducer';
import { normLib } from '../../store/lib';
import { LibContext } from '../../store/LibContext';
import type { Project } from '../../core/types';
import { change, click, dlg, openNetwork, openProjects, wide, netCard, oldCard } from './util';

vi.setConfig({ testTimeout: 60000 });

const errOf = (el: Element): string => {
  const id = el.getAttribute('aria-describedby')?.split(' ').pop();
  return id ? document.getElementById(id)?.textContent ?? '' : '';
};

const withLib = (el: JSX.Element) => <LibContext.Provider value={{ lib: normLib({}), dispatch: () => undefined }}>{el}</LibContext.Provider>;

const proj = (): Project => ({ ...newProject({ cfg: defaultCfg(), lines: [mkLine('Свет', 'light', 10, [['Люстра', 200, 2]])], sample: false }, 'Дом'), stage: 1 });

function Changes({ start }: { start: Project }) {
  const [s, dispatch] = useReducer(reducer, { cur: start.id, list: [start] }, init);
  const p = s.list.find(x => x.id === s.cur) as Project;
  const ref = priceBook([], {}, {}, { ref: true }, '');
  return <ChangesCard p={p} a={calcAll(p.lines, p.cfg)} dispatch={dispatch} book={{ sale: ref.prices, labor: ref.labor }} />;
}

describe('field limits across the app', () => {
  it('limits names to what the project keeps after reload', () => {
    wide(true);
    render(<App />);
    fireEvent.click(document.querySelectorAll<HTMLElement>('.rows .row')[0]);
    const ed = document.querySelector('.col-edit') as HTMLElement;
    expect(ed.querySelector('input[aria-label="Название группы"]')?.getAttribute('maxLength')).toBe(String(TEXT_MAX.line));
    expect(ed.querySelector('input[aria-label="Название прибора"]')?.getAttribute('maxLength')).toBe(String(TEXT_MAX.app));
  });

  it('explains an impossible wiring age and insulation instead of wiping the field', () => {
    wide(true);
    render(<App />);
    openNetwork();
    fireEvent.click(netCard().querySelector('#nc-tp-lines .nc-go') as HTMLElement);
    oldCard();
    const age = screen.getByLabelText('Возраст проводки, лет') as HTMLInputElement;
    change(age, '350');
    expect(age.value).toBe('350');
    expect(age.dataset.err).toBe('hard');
    expect(errOf(age)).toMatch(/^Не больше 100 лет\./);
    const ins = screen.getByLabelText('Наименьшая изоляция, МОм') as HTMLInputElement;
    change(ins, '50000');
    expect(errOf(ins)).toMatch(/^Не больше 10 000 МОм\./);
    change(age, '40');
    expect(age.hasAttribute('aria-invalid')).toBe(false);
  });

  it('checks contacts and BIC in My data', () => {
    wide(true);
    render(<App />);
    openProjects();
    click(dlg('Проекты'), 'Файл и примеры'); click(dlg('Проекты'), /\|Мои данные/);
    const d = dlg('Мои данные');
    fireEvent.click(within(d).getByRole('radio', { name: 'ИП' }));
    const phone = d.querySelector('#mdPhone') as HTMLInputElement;
    change(phone, '+375 29 1');
    expect(phone.getAttribute('aria-invalid')).toBe('true');
    expect(errOf(phone)).toMatch(/^Номер в Беларуси/);
    change(phone, '+375 29 123-45-67');
    expect(phone.hasAttribute('aria-invalid')).toBe(false);
    const mail = d.querySelector('#mdMail') as HTMLInputElement;
    change(mail, 'master@mail');
    expect(errOf(mail)).toBe('Адрес почты вида name@mail.by');
  });

  it('marks a quote area out of range and falls back to the typical area', () => {
    render(withLib(<QuoteSheet open onClose={() => undefined} p={proj()} />));
    const d = screen.getByRole('dialog', { name: 'Прикинуть цену' });
    const area = within(d).getByLabelText('Площадь, м²');
    change(area, '5000');
    expect(errOf(area)).toMatch(/^Не больше 1000 м²\./);
    expect(d.textContent).not.toContain('на 1000 м²');
  });

  it('keeps an unreadable quantity of extra work visible and does not save it', () => {
    const p = { ...proj(), sent: snapshot(calcAll(proj().lines, defaultCfg()).rows, Date.UTC(2026, 11, 1), 1000) };
    render(withLib(<Changes start={p} />));
    click(screen.getByRole('region', { name: /^Изменения после сметы/ }), '+ Работа');
    const qty = screen.getByLabelText('Количество: работа 1') as HTMLInputElement;
    change(qty, '2 шт');
    expect(errOf(qty)).toBe('Введите число');
    fireEvent.blur(qty);
    expect(qty.value).toBe('1');
    change(qty, '20000');
    fireEvent.blur(qty);
    expect(errOf(qty)).toMatch(/^Не больше 10 000\./);
  });
});
