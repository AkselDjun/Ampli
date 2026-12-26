import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, within } from '@testing-library/react';
import { CALCS } from '../../calc/Calcs';
import { CALC_PAGES } from '../../core/calcs';
import { SHARE_PREFIX } from '../../core/links';
import { unpackProject } from '../../core/share';

const out = () => document.querySelector('.cp-out') as HTMLElement;
const field = (label: RegExp) => within(document.body).getByLabelText(label) as HTMLInputElement;

describe('calculator pages', () => {
  it('has a component for every page', () => {
    expect(CALC_PAGES.map(p => p.id).sort()).toEqual(Object.keys(CALCS).sort());
  });

  it('picks a breaker and cable and opens the result as a project', async () => {
    const C = CALCS.cable;
    render(<C />);
    expect(out().querySelector('h2')?.textContent).toMatch(/Автомат C\d+, кабель 3×/);
    fireEvent.change(field(/Мощность/), { target: { value: 'abc' } });
    expect(document.body.textContent).toContain('Введите число');
    expect(out().textContent).toContain('Введите мощность и длину');
    fireEvent.change(field(/Мощность/), { target: { value: '7' } });
    fireEvent.click(within(document.body).getByRole('radio', { name: 'Силовая' }));
    const loc = { href: 'https://x.test/Ampli/calc/cable.html', assign: (to: string) => { loc.href = to; } };
    vi.stubGlobal('location', loc);
    Object.defineProperty(window, 'location', { value: loc, configurable: true });
    await act(async () => { fireEvent.click(within(out()).getByRole('button', { name: 'Собрать щиток по этому расчёту' })); await new Promise(r => setTimeout(r, 50)); });
    expect(loc.href.startsWith('https://x.test/Ampli/' + SHARE_PREFIX)).toBe(true);
    const p = unpackProject(loc.href.split(SHARE_PREFIX)[1]);
    expect(p?.lines[0].apps[0].w).toBe(7000);
    vi.unstubAllGlobals();
  });

  it('checks voltage drop against the norm and suggests a section', () => {
    const C = CALCS.drop;
    render(<C />);
    fireEvent.change(field(/Длина линии/), { target: { value: '120' } });
    expect(out().className).toContain('bad');
    expect(out().textContent).toContain('Наименьшее сечение по потере');
  });

  it('shows the short circuit current and the longest line', () => {
    const C = CALCS.loop;
    render(<C />);
    expect(out().textContent).toContain('Наибольшая длина линии');
    fireEvent.change(field(/Петля фаза-нуль сети/), { target: { value: '5' } });
    expect(out().className).toContain('bad');
  });

  it('converts power to current and back', () => {
    const C = CALCS.power;
    render(<C />);
    expect(out().querySelector('h2')?.textContent).toBe('Ток 21,7 А');
    fireEvent.click(within(document.body).getByRole('radio', { name: 'Ток' }));
    fireEvent.change(field(/^Ток, А/), { target: { value: '16' } });
    expect(out().querySelector('h2')?.textContent).toBe('Мощность 3,68 кВт');
    fireEvent.change(field(/cos φ/), { target: { value: '0,1' } });
    expect(out().textContent).toContain('cos φ от 0,3 до 1');
  });

  it('estimates the leakage against a third of the RCD rating', () => {
    const C = CALCS.leak;
    render(<C />);
    expect(out().className).toContain('ok');
    fireEvent.click(within(document.body).getByRole('radio', { name: '10 мА' }));
    expect(out().className).toContain('bad');
    expect(out().textContent).toContain('Разделите линии на несколько УЗО');
  });

  it('checks a cable section by the conductor diameter and resistance', () => {
    const C = CALCS.wire;
    render(<C />);
    expect(out().className).toContain('ok');
    fireEvent.change(field(/Диаметр жилы без изоляции/), { target: { value: '1,6' } });
    expect(out().className).toContain('bad');
    expect(out().querySelector('h2')?.textContent).toContain('меньше заявленного');
    fireEvent.click(within(document.body).getByRole('radio', { name: 'Многопроволочная' }));
    fireEvent.change(field(/Диаметр одной проволоки/), { target: { value: '0,67' } });
    expect(out().className).toContain('ok');
    fireEvent.change(field(/Длина отрезка/), { target: { value: '100' } });
    fireEvent.change(field(/Сопротивление жилы/), { target: { value: '0,9' } });
    expect(out().className).toContain('bad');
    expect(out().textContent).toContain('не проходит по сопротивлению');
  });

  it('сечение по диаметру: в пределах погрешности, по сопротивлению в норме и без диаметра', () => {
    const C = CALCS.wire;
    render(<C />);
    fireEvent.change(field(/Диаметр жилы без изоляции/), { target: { value: '1,72' } });
    expect(out().textContent).toContain('Разница в пределах точности');
    fireEvent.change(field(/Длина отрезка/), { target: { value: '100' } });
    fireEvent.change(field(/Сопротивление жилы/), { target: { value: '0,7' } });
    expect(out().textContent).toContain('в норме');
    fireEvent.change(field(/Диаметр жилы без изоляции/), { target: { value: '2' } });
    expect(out().textContent).toContain('не меньше заявленного');
    expect(out().textContent).toContain('Кабель похож на заявленный');
    fireEvent.change(field(/Диаметр жилы без изоляции/), { target: { value: '' } });
    expect(out().textContent).toContain('Введите диаметр жилы');
  });
});
