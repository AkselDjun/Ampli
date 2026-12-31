import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { RowPeek } from '../../ui/RowPeek';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import type { Line } from '../../core/types';

const app = (i: number) => ({ id: 'a' + i, name: i ? 'Прибор ' + i : '', w: 100, n: i === 1 ? 2 : 1 });
const rows = (lines: Partial<Line>[]) => {
  const p = newProject({ sample: false, cfg: { supply: 1 } as never, lines: lines.map((l, i) => ({ id: 'l' + i, name: '', type: 'socket', phase: 'L1', len: 10, apps: [], ...l }) as Line) }, 'Дом');
  return calcAll(p.lines, p.cfg).rows;
};
const show = (x: ReturnType<typeof rows>[number], since: string[] = [], notes: { id: string; t: string; at: number; done?: true }[] = []) =>
  render(<RowPeek x={x} no={1} top={0} left={0} since={since} notes={notes} />).container.textContent ?? '';

it('карточка при наведении называет защиту, приборы, изменения и первую открытую заметку', () => {
  const [x] = rows([{ name: 'Кухня', zone: 'Кухня', apps: [0, 1, 2, 3, 4, 5, 6].map(app) }]);
  const t = show(x, ['длина 12 м', 'C16'], [{ id: 'n0', t: 'сделано', at: 1, done: true }, { id: 'n1', t: 'проверить', at: 1 }, { id: 'n2', t: 'ещё', at: 1 }]);
  expect(t).toContain('01Кухня');
  expect(t).toContain('Кухня · Норма');
  expect(t).toMatch(/Загрузка\d+ %/);
  expect(t).toContain('Без названия, Прибор 1 × 2');
  expect(t).toContain('и ещё 2');
  expect(t).toContain('После сметы: длина 12 м; C16');
  expect(t).toContain('Заметка: проверить (ещё 1)');
});

it('у пустой группы нет ни статуса, ни загрузки', () => {
  const t = show(rows([{}])[0]);
  expect(t).toContain('Без названияБез помещения');
  expect(t).not.toMatch(/Загрузка|Защита|Норма|После сметы|Заметка/);
});
