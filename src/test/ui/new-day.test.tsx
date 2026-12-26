import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useReducer } from 'react';
import { ProtoFields } from '../../ui/ProtoFields';
import { sampleProject } from '../../core/project';
import { cur, init, reducer } from '../../store/reducer';

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); });

function Screen() {
  const p = sampleProject();
  const [s, dispatch] = useReducer(reducer, null, () => init({ list: [p], cur: p.id }));
  return <ProtoFields p={cur(s)} dispatch={dispatch} open onOpen={() => undefined} />;
}

it('замеры, сделанные утром, записываются сегодняшним днём, хотя приложение открыто со вчера', () => {
  vi.setSystemTime(new Date('2026-12-23T18:00:00'));
  render(<Screen />);
  vi.setSystemTime(new Date('2026-12-24T09:00:00'));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('pageshow')); });
  const date = screen.getByLabelText('Дата замеров');
  fireEvent.change(date, { target: { value: '2026-12-24' } });
  expect((screen.getByLabelText('Дата замеров') as HTMLInputElement).value).toBe('2026-12-24');
  expect(screen.queryByText(/Дата позже сегодняшней/)).toBeNull();
});
