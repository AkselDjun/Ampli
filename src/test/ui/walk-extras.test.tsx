import { useEffect, useReducer } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Project } from '../../core/types';
import { init, reducer } from '../../store/reducer';
import { WalkTab } from '../../ui/WalkTab';
import { PROJECTS } from '../integration/flats';

const seen: { p: Project | null } = { p: null };

function Harness({ start }: { start: Project }) {
  const [s, dispatch] = useReducer(reducer, { cur: start.id, list: [start] }, init);
  const p = s.list[0];
  useEffect(() => { seen.p = p; }, [p]);
  return <WalkTab p={p} dispatch={dispatch} onPrint={() => undefined} />;
}

it('повторное нажатие «Перенести в доп. работы» не удваивает работы в смете', () => {
  render(<Harness start={{ ...PROJECTS.flat(), stage: 2, walk: { adds: ['Розетка у кровати'] } }} />);
  fireEvent.click(screen.getByRole('button', { name: /Перенести в доп. работы/ }));
  expect(seen.p?.extras?.map(e => e.name)).toEqual(['Дополнительная точка: Розетка у кровати']);
  const again = screen.queryByRole('button', { name: /Перенести в доп. работы/ });
  if (again) fireEvent.click(again);
  expect(seen.p?.extras?.map(e => e.name)).toEqual(['Дополнительная точка: Розетка у кровати']);
});

it('новая точка после переноса добавляет в доп. работы только себя', () => {
  render(<Harness start={{ ...PROJECTS.flat(), stage: 2, walk: { adds: ['Розетка у кровати'] } }} />);
  fireEvent.click(screen.getByRole('button', { name: /Перенести в доп. работы/ }));
  fireEvent.change(screen.getByRole('textbox', { name: /точк/i }), { target: { value: 'Бра в коридоре' } });
  fireEvent.click(screen.getByRole('button', { name: /^Добавить/ }));
  fireEvent.click(screen.getByRole('button', { name: /Перенести в доп. работы/ }));
  expect(seen.p?.extras?.map(e => e.name)).toEqual(['Дополнительная точка: Розетка у кровати', 'Дополнительная точка: Бра в коридоре']);
});
