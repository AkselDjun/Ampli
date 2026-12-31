import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { usePrint } from '../../app/usePrint';
import { sampleProject } from '../demo';

const doc = document.createElement('div');

beforeEach(() => {
  doc.className = 'printdoc';
  doc.innerHTML = '<p data-photo-wait>Акт</p>';
  document.body.append(doc);
});

afterEach(() => doc.remove());

const title = 'Ampli';

const start = async (ms: number) => {
  vi.useFakeTimers();
  document.title = title;
  const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
  const { result, unmount } = renderHook(() => usePrint(sampleProject()));
  act(() => result.current.doPrint('report'));
  await act(() => vi.advanceTimersByTimeAsync(ms));
  return { print, unmount };
};

it.each([[20, 'до первой проверки документа'], [200, 'пока документ ждёт фото']])('закрытое приложение не продолжает печать: %i мс, %s', async ms => {
  const { print, unmount } = await start(ms);
  expect(document.title).not.toBe(title);
  unmount();
  expect(document.title).toBe(title);
  expect(vi.getTimerCount()).toBe(0);
  await vi.advanceTimersByTimeAsync(5000);
  expect(print).not.toHaveBeenCalled();
});

it('открытое приложение печатает, когда документ готов', async () => {
  const { print } = await start(200);
  expect(print).not.toHaveBeenCalled();
  doc.innerHTML = '<p>Акт</p>';
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(print).toHaveBeenCalledTimes(1);
  expect(document.title).toBe(title);
});
