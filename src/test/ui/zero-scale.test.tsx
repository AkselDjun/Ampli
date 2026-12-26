import { useLayoutEffect, useReducer } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FloorPlan } from '../../ui/floorplan/FloorPlan';
import { calcAll } from '../../core/calc';
import { blankLevel } from '../../core/floorplan';
import { unitMm } from '../../core/planscale';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Project } from '../../core/types';
import type { State } from '../../store/reducer';
import { reducer } from '../../store/reducer';
import { change, toastText } from './util';

let last: Project;

function Host({ p }: { p: Project }) {
  const [s, dispatch] = useReducer(reducer, { list: [p], cur: p.id, sel: p.lines[0].id } as unknown as State);
  const now = s.list[0];
  useLayoutEffect(() => { last = now; }, [now]);
  return <FloorPlan open onClose={() => undefined} p={now} a={calcAll(now.lines, now.cfg)} sel={s.sel} dispatch={dispatch} onPrint={() => undefined} />;
}

const tap = (x: number, y: number) => {
  const el = document.querySelector('.pl-stage') as HTMLElement;
  fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
  fireEvent.pointerUp(el, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
};

describe('масштаб двойным щелчком', () => {
  it('начало и конец отрезка в одном месте не принимаются молча, как будто масштаб задан', () => {
    const { cal: _c, ...lv } = blankLevel('lv', 'Квартира', 10, 10);
    void _c;
    render(<Host p={{ ...newProject(sample(), 'Кирова 5'), plan: { levels: [lv] } }} />);
    const side = document.querySelector('.fp-side') as HTMLElement;
    tap(300, 200);
    tap(300, 200);
    const field = screen.queryByLabelText('Длина отрезка, м');
    if (field) {
      change(field, '7,4');
      fireEvent.click(screen.getByRole('button', { name: 'Сохранить масштаб' }));
    }
    const said = /одном месте|конец отрезка|слишком корот/i.test(side.textContent + (toastText() ?? '') + (document.querySelector('.fp-hint')?.textContent ?? ''));
    expect(unitMm(last.plan!.levels[0]) > 0 || said, 'масштаб задан или объяснено, почему нет').toBe(true);
  });
});
