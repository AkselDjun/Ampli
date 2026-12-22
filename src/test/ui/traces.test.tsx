import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TraceSheet } from '../../ui/Traces';
import { PrintDoc } from '../../ui/PrintDoc';
import { sampleProject } from '../../core/project';
import { calcAll } from '../../core/calc';
import { putPhoto } from '../../store/photos';
import type { Photo } from '../../core/types';

const wall = (o: Partial<Photo> = {}): Photo => ({ id: 'w1', tag: 'wall', line: 'l1', note: '', at: 1, ...o });

const surface = () => {
  const el = document.querySelector('.tr-wrap') as HTMLElement;
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
  return el;
};
const tap = (el: HTMLElement, x: number, y: number) => {
  fireEvent.pointerDown(el, { clientX: x, clientY: y, isPrimary: true });
  fireEvent.pointerUp(el, { clientX: x, clientY: y, isPrimary: true });
};

describe('Trace sheet', () => {
  it('draws straight traces with notes and saves only complete ones', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<TraceSheet photo={wall()} url="blob:x" onSave={onSave} onClose={onClose} />);
    const el = surface();
    tap(el, 20, 10);
    tap(el, 120, 14);
    tap(el, 124, 80);
    fireEvent.change(screen.getByLabelText('Привязка трассы 1'), { target: { value: '15 см от потолка' } });
    fireEvent.click(screen.getByRole('button', { name: 'Новая трасса' }));
    tap(el, 50, 50);
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(onSave).toHaveBeenCalledWith([{ pts: [100, 100, 600, 100, 600, 800], note: '15 см от потолка' }]);
    expect(onClose).toHaveBeenCalled();
  });

  it('removes points and traces and draws freely without right angles', () => {
    const onSave = vi.fn();
    render(<TraceSheet photo={wall({ traces: [{ pts: [0, 0, 500, 0], note: 'a' }, { pts: [0, 0, 0, 500], note: 'b' }] })} url="blob:x" onSave={onSave} onClose={() => undefined} />);
    const el = surface();
    expect(screen.getByRole('button', { name: /Трасса 2/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Удалить трассу' }));
    expect(screen.queryByLabelText('Привязка трассы 2')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Прямые углы' }));
    tap(el, 200, 100);
    fireEvent.click(screen.getByRole('button', { name: 'Убрать точку' }));
    tap(el, 100, 50);
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(onSave).toHaveBeenCalledWith([{ pts: [0, 0, 500, 0, 500, 500], note: 'a' }]);
  });
});

describe('Reference on a wall photo', () => {
  const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('measures traces after four corners and the size are given', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<TraceSheet photo={wall({ traces: [{ pts: [100, 200, 900, 200], note: '' }] })} url="blob:x" onSave={onSave} onClose={onClose} />);
    const el = surface();
    expect(document.querySelector('.tr-dims')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Эталон' }));
    [[80, 30], [120, 30], [120, 90]].forEach(([x, y]) => tap(el, x, y));
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('Отметьте ещё 1 угол');
    tap(el, 70, 95);
    fireEvent.pointerDown(el, { clientX: 71, clientY: 94, isPrimary: true });
    expect(document.querySelector('.tr-loupe')).toBeTruthy();
    fireEvent.pointerMove(el, { clientX: 75, clientY: 92, isPrimary: true });
    fireEvent.pointerUp(el, { clientX: 80, clientY: 90, isPrimary: true });
    expect(document.querySelector('.tr-loupe')).toBeNull();
    type(/Ширина/, '80');
    type(/Высота/, '0,5');
    expect(screen.getByText(/Не меньше 1 см/)).toBeTruthy();
    type(/Высота/, '200');
    type(/От пола/, '0');
    fireEvent.click(screen.getByRole('radio', { name: 'Трассы' }));
    expect(document.querySelector('.tr-dims')?.textContent).toMatch(/по горизонтали 3,20 м ±\d см, от пола 2,33 м ±\d см/);
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(onSave).toHaveBeenCalledWith([{ pts: [100, 200, 900, 200], note: '' }], { pts: [400, 300, 600, 300, 600, 900, 400, 900], w: 800, h: 2000, up: 0 });
  });

  it('moves a corner with arrow keys and removes the reference', () => {
    const onSave = vi.fn();
    render(<TraceSheet photo={wall({ ref: { pts: [400, 300, 600, 300, 600, 900, 400, 900], w: 805, h: 2000 } })} url="blob:x" onSave={onSave} onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Эталон' }));
    expect(screen.getByLabelText(/Ширина/)).toHaveProperty('value', '80,5');
    const c = screen.getByRole('button', { name: /Угол эталона 1/ });
    fireEvent.keyDown(c, { key: 'ArrowLeft' });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(onSave.mock.calls[0][1].pts.slice(0, 2)).toEqual([399, 300]);
    fireEvent.click(screen.getByRole('button', { name: 'Убрать эталон' }));
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(onSave.mock.calls[1]).toEqual([[]]);
  });
});

describe('Wiring map print', () => {
  it('prints wall photos with traces and their notes', async () => {
    const p = sampleProject();
    p.photos = [
      wall({ line: p.lines[0].id, note: 'кухня, левая стена', traces: [{ pts: [0, 100, 600, 100], note: '15 см от потолка' }, { pts: [600, 100, 600, 900], note: '' }] }),
      wall({ id: 'w2', line: p.lines[1].id }),
      { id: 'b', tag: 'before', line: p.lines[0].id, note: '', at: 1 }
    ];
    await putPhoto('w1', new Blob([new Uint8Array([1])], { type: 'image/jpeg' }));
    const { container } = render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg, p)} mode="wiring" />);
    expect(container.textContent).toContain('Карта скрытой проводки');
    const figs = container.querySelectorAll('.wd-wall');
    expect(figs).toHaveLength(2);
    expect([...figs[0].querySelectorAll('.wd-list li')].map(li => li.textContent)).toEqual(['15 см от потолка', 'привязка не указана']);
    expect(figs[0].querySelectorAll('.tr-line')).toHaveLength(2);
    expect(figs[1].textContent).toContain('Трассы на этом фото не размечены');
    await waitFor(() => expect(figs[0].querySelector('img')).toBeTruthy());
  });

  it('prints sizes from the reference with a warning', () => {
    const p = sampleProject();
    p.photos = [wall({ line: p.lines[0].id, traces: [{ pts: [100, 200, 900, 200], note: '' }], ref: { pts: [400, 300, 600, 300, 600, 900, 400, 900], w: 800, h: 2000, up: 0 } })];
    for (const mode of ['wiring', 'hidden'] as const) {
      const { container, unmount } = render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg, p)} mode={mode} />);
      const fig = container.querySelector('.wd-wall')!;
      expect(fig.textContent).toContain('привязка по фото');
      expect(fig.textContent).toContain('от пола 2,33 м');
      expect(fig.textContent).toContain('прямоугольник 80 × 200 см');
      expect(fig.textContent).toContain('искателем проводки');
      expect(fig.querySelector('.tr-ref-line')).toBeTruthy();
      unmount();
    }
  });

  it('mentions the map in the hidden works act', () => {
    const p = sampleProject();
    const a = calcAll(p.lines, p.cfg, p);
    const plain = render(<PrintDoc p={p} a={a} mode="hidden" />);
    expect(plain.container.textContent).toContain('рекомендуется приложить фото трасс');
    plain.unmount();
    p.photos = [wall({ line: p.lines[0].id, traces: [{ pts: [0, 0, 10, 0], note: '' }] })];
    const { container } = render(<PrintDoc p={p} a={a} mode="hidden" />);
    expect(container.textContent).toContain('Приложение: фотофиксация скрытых работ');
    expect(container.textContent).toContain('Приложение к акту. Фотофиксация скрытых работ');
  });

  it('explains how to start when there are no wall photos', () => {
    const p = sampleProject();
    const { container } = render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg, p)} mode="wiring" />);
    expect(container.textContent).toContain('Фото стен пока нет');
  });
});
