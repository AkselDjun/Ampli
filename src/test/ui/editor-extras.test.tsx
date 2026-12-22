import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { KEY } from '../../store/storage';
import { wide } from './util';

const ed = () => document.querySelector('[aria-label="Редактор группы"]') as HTMLElement;

const line = (): HTMLElement => document.getElementById('ed-tp-line') as HTMLElement;

const labels = (el: HTMLElement): string[] => Array.from(el.querySelectorAll('.lbl')).map(x => x.textContent ?? '');

const seed = (prot: string, obj = '') => {
  const ls = [
    mkLine('Свет кухни', 'light', 10, [['Лампа', 60, 4]]),
    mkLine('Розетки кухни', 'socket', 12, [['Чайник', 2200, 1]]),
    mkLine('Плита', 'power', 8, [['Плита', 5000, 1]])
  ];
  const p = newProject({ cfg: { ...defaultCfg(), prot, ...(obj ? { obj } : {}) }, lines: ls, sample: false }, 'Кв');
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
};

const open = (name: string) => {
  const row = Array.from(document.querySelectorAll<HTMLElement>('.rows .row')).find(x => x.textContent?.includes(name));
  fireEvent.click(row as HTMLElement);
};

describe('group editor extras section', () => {
  it('shows no conditions for a lighting group and adds them with the group type', () => {
    wide(true);
    seed('rcd');
    render(<App />);
    open('Свет кухни');
    expect(labels(line())).not.toContain('Условия');
    expect(labels(line())).toContain('Защита от утечки');
    expect(ed().querySelector('[aria-label="Помещение для УЗО"]')).not.toBeNull();
    fireEvent.click(ed().querySelector('input[name^="t-"][value="socket"]') as HTMLElement);
    expect(labels(line())).toContain('Условия');
  });

  it('shows one room field and the protection choice in any group type, protection or object', () => {
    for (const prot of ['rcd', 'rcbo']) {
      for (const obj of ['', 'house']) {
        for (const name of ['Свет кухни', 'Розетки кухни', 'Плита']) {
          localStorage.clear();
          document.body.innerHTML = '';
          wide(true);
          seed(prot, obj);
          const { unmount } = render(<App />);
          open(name);
          expect(labels(line()).filter(x => x === 'Помещение')).toHaveLength(1);
          expect(labels(line())).toContain('Защита от утечки');
          unmount();
        }
      }
    }
  });

  it('keeps the relay, conditions and installed parts for a power group with per-group RCBO', () => {
    wide(true);
    seed('rcbo');
    render(<App />);
    open('Плита');
    for (const t of ['Реле приоритета нагрузки', 'Условия', 'Уже стоит, в смету не входит']) expect(labels(line())).toContain(t);
  });

  it('moves one group from the room RCD to its own RCBO and back', () => {
    wide(true);
    seed('rcd');
    render(<App />);
    open('Плита');
    expect(ed().querySelector('[aria-label="Помещение для УЗО"]')).not.toBeNull();
    fireEvent.click(ed().querySelector('input[name^="pt-"][value="rcbo"]') as HTMLElement);
    expect(ed().querySelector('[aria-label="Помещение для УЗО"]')).toBeNull();
    expect(ed().querySelector('[aria-label="Помещение группы"]')).not.toBeNull();
    expect(ed().querySelector('.ed-sub')?.textContent).toContain('дифавтомат 30');
    expect(ed().textContent).toMatch(/дифавтомат 30\u00a0?\s?мА|дифавтомат 30 мА/);
    fireEvent.click(ed().querySelector('input[name^="pt-"][value="rcd"]') as HTMLElement);
    expect(ed().querySelector('[aria-label="Помещение для УЗО"]')).not.toBeNull();
    expect(ed().querySelector('.ed-sub')?.textContent).toContain('УЗО 30');
  });

  it('marks the group device and cable as already installed', () => {
    wide(true);
    seed('rcd');
    render(<App />);
    open('Розетки кухни');
    const box = ed().querySelector('.ed-have') as HTMLElement;
    const [dev, cab] = Array.from(box.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    fireEvent.click(dev);
    fireEvent.click(cab);
    expect(dev.checked).toBe(true);
    expect(cab.checked).toBe(true);
  });
});
