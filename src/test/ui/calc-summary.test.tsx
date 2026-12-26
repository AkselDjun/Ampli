import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { todoList } from '../../core/todo';
import { GroupsTab } from '../../ui/report/GroupsTab';
import { PROJECTS } from '../integration/flats';

it('«Итоги расчёта» не пишут «Нарушений нет», когда мощность больше выделенной', () => {
  const p = PROJECTS.flat();
  const a = calcAll(p.lines, { ...p.cfg, alloc: 3 }, p);
  expect(a.P).toBeGreaterThan(3000);
  expect(todoList(a).filter(x => x.k === 'bad').length).toBeGreaterThan(0);
  render(<GroupsTab a={a} empty={false} />);
  expect(screen.queryByText('Нарушений нет')).toBeNull();
});
