import { expect, it } from 'vitest';
import { fullProject } from '../integration/full';
import { init, reducer } from '../../store/reducer';
import type { Action } from '../../store/reducer';

const start = () => { const p = fullProject(); return init({ list: [p], cur: p.id }); };
const run = (list: Action[]) => list.reduce(reducer, start()).list[0];

it('возвращает помещение тёплого пола на место', () => {
  const s = start();
  const floor = s.list[0].floor ?? [];
  const less = reducer(s, { t: 'floorDel', id: floor[0].id });
  expect(less.list[0].floor ?? []).toHaveLength(floor.length - 1);
  expect(reducer(less, { t: 'bringBack' }).list[0].floor).toEqual(floor);
});

it('возвращает очищенный вызов, но не затирает новый', () => {
  const was = start().list[0].call;
  expect(was).toBeTruthy();
  expect(run([{ t: 'callReset' }]).call).toBeUndefined();
  expect(run([{ t: 'callReset' }, { t: 'bringBack' }]).call).toEqual(was);
  expect(run([{ t: 'callReset' }, { t: 'callSym', sym: 'off' }, { t: 'bringBack' }]).call?.sym).toBe('off');
});

it('возвращает ответы обследования вместе с фото', () => {
  const was = start().list[0];
  const now = run([{ t: 'oldReset' }, { t: 'bringBack' }]);
  expect(run([{ t: 'oldReset' }]).old).toBeUndefined();
  expect(now.old).toEqual(was.old);
  expect(now.photos).toEqual(was.photos);
});
