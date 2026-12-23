import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { KEY } from '../../store/storage';
import { edPop, wide } from './util';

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
    const guard = edPop('Защита от утечки');
    expect(labels(guard)).not.toContain('Условия');
    expect(labels(guard)).toContain('Защита от утечки');
    expect(ed().querySelector('[aria-label="Помещение для УЗО"]')).not.toBeNull();
    fireEvent.click(ed().querySelector('input[name^="t-"][value="socket"]') as HTMLElement);
    expect(labels(edPop('Защита от утечки'))).toContain('Условия');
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
          expect(labels(edPop('Защита от утечки'))).toContain('Защита от утечки');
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
    expect(labels(edPop('Автомат'))).toContain('Реле приоритета нагрузки');
    expect(edPop('Автомат')).toHaveTextContent('Дифавтомат уже стоит, в смету не входит');
    expect(edPop('Кабель')).toHaveTextContent('Кабель уже проложен, в смету не входит');
    expect(labels(edPop('Защита от утечки'))).toContain('Условия');
  });

  it('moves one group from the room RCD to its own RCBO and back', () => {
    wide(true);
    seed('rcd');
    render(<App />);
    open('Плита');
    expect(ed().querySelector('[aria-label="Помещение для УЗО"]')).not.toBeNull();
    edPop('Защита от утечки');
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
    const card = (name: string) => ed().querySelector(`section[aria-label="${name}"]`) as HTMLElement;
    const box = (name: 'Автомат' | 'Кабель') => edPop(name).querySelector('input[type="checkbox"]') as HTMLInputElement;
    fireEvent.click(box('Автомат'));
    expect(box('Автомат').checked).toBe(true);
    fireEvent.click(box('Кабель'));
    expect(box('Кабель').checked).toBe(true);
    expect(card('Автомат').querySelector('.basis')).toHaveTextContent('Уже стоит');
    expect(card('Кабель')).toHaveTextContent('не нужно');
  });
});
