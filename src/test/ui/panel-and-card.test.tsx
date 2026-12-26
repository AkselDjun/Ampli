import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { PanelPane } from '../../ui/Side';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { KEY } from '../../store/storage';
import type { Cfg, Line, Project } from '../../core/types';
import { change, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const proj = (lines: Line[], cfg: Partial<Cfg> = {}): Project => newProject({ cfg: { ...defaultCfg(), prot: 'rcd', ...cfg }, lines, sample: false }, 'Тест');
const open = (p: Project) => {
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
  wide(true);
  render(<App />);
};
const inZone = (l: Line, zone: string, o: Partial<Line> = {}): Line => ({ ...l, zone, ...o });
const span = (el: Element | null): [number, number] => {
  const x = Number(el?.getAttribute('x'));
  return [x, x + Number(el?.getAttribute('width'))];
};

describe('щиток и карточка группы', () => {
  it('на трёх фазах метка фазы не закрывает отключающую способность автомата', () => {
    const p = proj([mkLine('Розетки', 'socket', 10, [['Чайник', 2000, 1]], 'L2')], { supply: 3 });
    const { container } = render(<PanelPane a={calcAll(p.lines, p.cfg)} />);
    const dev = container.querySelector('.rail .dev-mcb') as HTMLElement;
    const ph = span(dev.querySelector('.f-ph'));
    const box = span(dev.querySelector('.f-box'));
    expect(ph[1]).toBeLessThanOrEqual(box[0]);
  });

  it('группа со своим дифавтоматом при переносе в другое помещение не обещает встать под УЗО', () => {
    const lines = [inZone(mkLine('Кондиционер', 'power', 9, [['Кондиционер', 1000, 1]]), 'Комнаты', { prot: 'rcbo' }), inZone(mkLine('Розетки кухни', 'socket', 9, [['Чайник', 2000, 1]]), 'Кухня')];
    const p = proj(lines);
    const a = calcAll(p.lines, p.cfg);
    expect(a.rows[0].r.rcbo).toBe(true);
    const { container } = render(<PanelPane a={a} onPick={() => undefined} onMove={() => undefined} onZone={() => undefined} />);
    const [from, to] = p.lines.map(l => container.querySelector('.rail button[data-lid="' + l.id + '"]') as HTMLElement);
    document.elementFromPoint = () => to;
    fireEvent.pointerDown(from, { pointerType: 'mouse', pointerId: 1, clientX: 10, clientY: 10, button: 0 });
    fireEvent.pointerMove(from, { pointerType: 'mouse', pointerId: 1, clientX: 60, clientY: 10 });
    fireEvent.pointerMove(from, { pointerType: 'mouse', pointerId: 1, clientX: 80, clientY: 10 });
    fireEvent.pointerUp(from, { pointerType: 'mouse', pointerId: 1, clientX: 80, clientY: 10 });
    const ask = screen.getByRole('alertdialog');
    expect(ask.textContent).toContain('Перенести «Кондиционер» в помещение «Кухня»?');
    expect(ask.textContent).not.toContain('Группа встанет под УЗО');
  });

  it('список сверх 200 приборов не стирается и не называется добавленным', async () => {
    open(proj([mkLine('Розетки', 'socket', 10, [])]));
    fireEvent.click(await screen.findByRole('button', { name: /^Ещё: список/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Вставить список текстом' }));
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Список приборов' });
    const text = Array.from({ length: 201 }, () => 'лампа 10 Вт').join('\n');
    change(box, text);
    const quick = box.closest('.quick') as HTMLElement;
    fireEvent.click(within(quick).getByRole('button', { name: 'Добавить' }));
    expect(screen.queryAllByDisplayValue('Лампа')).toHaveLength(0);
    expect({ kept: box.value === text, status: within(quick).getByRole('status').textContent }).toEqual({ kept: true, status: expect.not.stringContaining('Добавлено: 201') });
  });

  it('группа с названием из одних пробелов подписана в списке «Без названия»', async () => {
    open(proj([mkLine('   ', 'socket', 10, [['Чайник', 2000, 1]])]));
    const row = document.querySelector('.rows .row-name') as HTMLElement;
    expect(row.textContent?.trim()).toBe('Без названия');
  });

  it('превышение меньше 50 Вт не показывается как «больше выделенной на 0 кВт»', async () => {
    open(proj([mkLine('Плита', 'power', 5, [['Электроплита', 7530, 1]])], { ko: 1, alloc: 7.5 }));
    const sum = await screen.findByRole('region', { name: 'Сводка проекта' });
    expect(sum.textContent).toContain('больше выделенной');
    expect(sum.textContent).not.toMatch(/на 0\s*кВт/);
  });
});
