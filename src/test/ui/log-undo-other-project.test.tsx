import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useReducer } from 'react';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { init, reducer } from '../../store/reducer';
import { LogBox } from '../../ui/LogBox';
import { Toaster } from '../../ui/common';

function Page() {
  const start = () => {
    const make = (id: string, name: string) => ({ ...newProject({ ...sample(), sample: false }, name), id });
    return { list: [{ ...make('first', 'Первый объект'), log: [{ id: 'e1', date: '2026-12-01', text: 'Заменено УЗО кухни' }] }, make('second', 'Второй объект')], cur: 'first' };
  };
  const [state, dispatch] = useReducer(reducer, start(), init);
  const p = state.list.find(x => x.id === state.cur) ?? state.list[0];
  return (
    <>
      <LogBox p={p} a={calcAll(p.lines, p.cfg, p)} dispatch={dispatch} />
      <button onClick={() => dispatch({ t: 'openProject', id: 'second' })}>Открыть второй</button>
      <output aria-label="Состояние">{JSON.stringify(state.list.map(x => ({ id: x.id, log: x.log?.map(e => e.text) ?? [] })))}</output>
      <Toaster />
    </>
  );
}

it('возвращённая запись истории работ остаётся в своём проекте', () => {
  render(<Page />);
  fireEvent.click(screen.getByRole('button', { name: 'Удалить запись: Заменено УЗО кухни' }));
  fireEvent.click(screen.getByRole('button', { name: 'Открыть второй' }));
  fireEvent.click(screen.getByRole('button', { name: 'Вернуть' }));
  expect(JSON.parse(screen.getByLabelText('Состояние').textContent ?? '')).toEqual([{ id: 'first', log: ['Заменено УЗО кухни'] }, { id: 'second', log: [] }]);
});
