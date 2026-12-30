import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { calcAll } from '../../core/calc';
import { roomLine } from '../../core/templates';
import { MeasBoard } from '../../ui/MeasBoard';
import { sample } from '../demo';

it('у линии питания подщитка без УЗО замер утечки не сравнивается с пределом 0 мА', () => {
  const feed = { ...roomLine('Баня', 'power', 30, '', []), feed: {}, meas: { zs: '0.5', ins: '120', leak: '0.6' } };
  const stove = { ...roomLine('Каменка', 'power', 6, 'Парилка', [['Электрокаменка', 3000, 1]]), board: feed.id };
  const a = calcAll([feed, stove], sample().cfg);
  expect(a.rows[0].r.rcd).toBe(false);
  render(<MeasBoard open a={a} dispatch={vi.fn()} />);
  const card = screen.getByRole('region', { name: 'Замеры 01' });
  expect(card.textContent).toContain('Соответствует');
  expect(card.textContent).not.toMatch(/до 0,0/);
});
