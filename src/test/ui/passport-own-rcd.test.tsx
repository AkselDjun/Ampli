import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { calcAll } from '../../core/calc';
import type { Line } from '../../core/types';
import { PassFind } from '../../ui/PassFind';
import { cfg, line } from '../integration/flats';

const find = async (lines: Line[], q: string) => {
  const { container } = render(<PassFind a={calcAll(lines, cfg({ prot: 'rcd' }))} />);
  await userEvent.type(screen.getByRole('searchbox'), q);
  const cells = [...container.querySelectorAll('.pp-cell')];
  const hit = cells.findIndex(c => c.classList.contains('hit'));
  expect(hit).toBeGreaterThan(0);
  const own = cells.slice(0, hit).reverse().find(c => c.querySelector('b')?.textContent === 'УЗО');
  expect(own).toBeDefined();
  return cells.filter(c => c.classList.contains('up')).map(c => (c === own ? 'своё УЗО' : 'чужое УЗО'));
};

const light = (o: Partial<Line> = {}) => line('a', 'Свет', 'light', 12, [['Люстра', 60, 1]], o);
const wash = (o: Partial<Line> = {}) => line('b', 'Стиральная машина', 'power', 10, [['Стиральная машина', 2200, 1]], o);

it('lights up the own RCD of a group in a named room', async () => {
  expect(await find([light({ zone: 'Кухня' }), wash({ zone: 'Кухня' })], 'стиральная')).toEqual(['своё УЗО']);
});

it('lights up the own RCD of a group in a bathroom where only one group is marked wet', async () => {
  expect(await find([light({ zone: 'Ванная' }), wash({ zone: 'Ванная', wet: true })], 'стиральная')).toEqual(['своё УЗО']);
});

it('lights up the own RCD of a group without a room', async () => {
  expect(await find([light(), wash()], 'стиральная')).toEqual(['своё УЗО']);
});

it('lights up the own RCD of a heater when the wet room has two RCDs', async () => {
  const heavy = ['b', 'c', 'd', 'e'].map((id, i) => line(id, i ? 'Бойлер ' + i : 'Полотенцесушитель', 'power', 10, [[i ? 'Водонагреватель' : 'Полотенцесушитель', 3400, 1]], { zone: 'Ванная', wet: true }));
  const c = cfg({ prot: 'rcd' });
  expect(calcAll(heavy, c).uzos.map(u => u.zone)).toEqual(['Ванная · 1', 'Ванная · 2']);
  expect(await find([...heavy].reverse(), 'полотенцесушитель')).toEqual(['своё УЗО']);
});
