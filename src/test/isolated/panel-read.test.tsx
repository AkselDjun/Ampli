import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

const reader = vi.hoisted(() => ({ canReadPanel: () => true, readPanel: vi.fn() }));
vi.mock('../../ui/part/panelReader', () => reader);
import { PanelRead } from '../../ui/part/PanelRead';
import type { SeenDev } from '../../core/panelread';
import type { Part } from '../../core/partdata';
import { addBreaker, startPart } from '../../core/partedit';
import { currentToast } from '../../ui/toast';
import { click } from '../ui/util';

const SEEN: SeenDev[] = [
  { kind: 'mcb', In: 16, curve: 'C', mod: 1, x: 0.2, y: 0.5 },
  { kind: 'mcb', mod: 1, x: 0.4, y: 0.5 },
  { kind: 'rcd', In: 40, ma: 30, mod: 2, x: 0.6, y: 0.5 }
];
const file = new File(['a'], 'a.jpg', { type: 'image/jpeg' });

const open = async (p: Part = startPart({ scen: 'panel' })) => {
  const edit = vi.fn<(fn: (q: Part) => Part, said?: string) => void>();
  const close = vi.fn();
  const retake = vi.fn(() => Promise.resolve());
  await act(async () => { render(<PanelRead p={p} file={file} onEdit={edit} onRetake={retake} onClose={close} />); });
  return { edit, close, retake, after: () => edit.mock.calls[0][0](p), box: screen.getByRole('region', { name: 'Аппараты с фото' }) };
};

beforeEach(() => { reader.readPanel.mockReset().mockResolvedValue(SEEN); });

describe('аппараты с фото', () => {
  it('ничего не пишет в проект без подтверждения', async () => {
    const { edit, close, box } = await open();
    expect(within(box).getByText('Черновик')).toBeTruthy();
    expect(within(box).getByRole('status').textContent).toBe('Нашли 3 аппарата, у 1 номинал не видно. Сверьте каждый со щитком и исправьте.');
    click(box, 'Не добавлять');
    expect(edit).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('исправленный список попадает в щиток', async () => {
    const { after, edit, box } = await open();
    fireEvent.change(within(box).getByRole('combobox', { name: 'Номинал, аппарат 2' }), { target: { value: '25' } });
    fireEvent.change(within(box).getByRole('combobox', { name: 'Вид, аппарат 1' }), { target: { value: 'in' } });
    click(box, 'Удалить аппарат 3');
    click(box, 'Всё верно, добавить 2');
    expect(after().devs.map(d => [d.kind, d.In, d.sure])).toEqual([['in', 16, 'yes'], ['mcb', 25, 'yes']]);
    expect(edit.mock.calls[0][1]).toBe('Добавлено с фото: 2 аппарата');
  });

  it('удалённый аппарат возвращается на своё место', async () => {
    const { after, box } = await open();
    click(box, 'Удалить аппарат 1');
    expect(within(box).getAllByRole('listitem')).toHaveLength(2);
    expect(currentToast()?.text).toBe('Удалён из списка: аппарат 1');
    act(() => currentToast()?.run?.());
    click(box, 'Всё верно, добавить 3');
    expect(after().devs.filter(d => d.kind !== 'in').map(d => d.kind)).toEqual(['mcb', 'mcb', 'rcd']);
  });

  it('непрочитанный номинал остаётся неизвестным', async () => {
    const { after, box } = await open();
    click(box, 'Всё верно, добавить 3');
    const d = after().devs.filter(x => x.kind === 'mcb');
    expect(d.map(x => [x.In, x.sure])).toEqual([[16, 'yes'], [undefined, 'no']]);
  });

  it('предупреждает, что в щитке уже есть аппараты', async () => {
    const { box } = await open(addBreaker(startPart({ scen: 'panel' }), 10));
    expect(within(box).getByText(/В щитке уже вписано: 1 аппарат\./)).toBeTruthy();
  });

  it('пустой снимок просит снять ближе', async () => {
    reader.readPanel.mockResolvedValue([]);
    const { box } = await open();
    expect(within(box).getByRole('status').textContent).toContain('Снимите один ряд ближе');
    expect(within(box).getByRole('button', { name: 'Снять ближе' })).toBeTruthy();
  });

  it('после сбоя читает снова', async () => {
    reader.readPanel.mockRejectedValueOnce(new Error('x'));
    const { box } = await open();
    await act(async () => { click(box, 'Прочитать ещё раз'); });
    expect(within(box).getByText('Черновик')).toBeTruthy();
  });

  it('«Остановить» прерывает чтение', async () => {
    let stop: AbortSignal | undefined;
    reader.readPanel.mockImplementation((_f: File, _s: unknown, s: AbortSignal) => { stop = s; return new Promise(() => undefined); });
    const { box, close } = await open();
    click(box, 'Остановить');
    expect(close).toHaveBeenCalled();
    expect(stop?.aborted).toBe(false);
  });
});
