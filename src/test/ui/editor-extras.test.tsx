import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { KEY } from '../../store/storage';
import { wide } from './util';

const ed = () => document.querySelector('[aria-label="Редактор группы"]') as HTMLElement;

const folds = (): string[] => Array.from(ed().querySelectorAll('.fold-in > .why-t')).map(x => x.firstElementChild?.textContent ?? '');

const extras = (): HTMLElement | null => {
  const b = Array.from(ed().querySelectorAll<HTMLElement>('.fold-in > .why-t')).find(x => x.firstElementChild?.textContent === 'Дополнительно');
  return b ? (b.nextElementSibling as HTMLElement) : null;
};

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
  it('holds only the protection choice for a lighting group when the room sits next to the length', () => {
    wide(true);
    seed('rcd');
    render(<App />);
    open('Свет кухни');
    expect(labels(extras() as HTMLElement)).toEqual(['Защита от утечки', 'Уже стоит, в смету не входит']);
    expect(folds()).toContain('Замеры и фото');
    expect(ed().querySelector('[aria-label="Помещение для УЗО"]')).not.toBeNull();
  });

  it('appears again when the group type gets its own fields', () => {
    wide(true);
    seed('rcd');
    render(<App />);
    open('Свет кухни');
    fireEvent.click(ed().querySelector('input[name^="t-"][value="socket"]') as HTMLElement);
    const b = extras();
    expect(b).not.toBeNull();
    expect(labels(b as HTMLElement)).toEqual(['Защита от утечки', 'Условия', 'Уже стоит, в смету не входит']);
  });

  it('never opens empty in any group type, protection or object', () => {
    for (const prot of ['rcd', 'rcbo']) {
      for (const obj of ['', 'house']) {
        for (const name of ['Свет кухни', 'Розетки кухни', 'Плита']) {
          localStorage.clear();
          document.body.innerHTML = '';
          wide(true);
          seed(prot, obj);
          const { unmount } = render(<App />);
          open(name);
          const b = extras();
          expect(b).not.toBeNull();
          expect(labels(b as HTMLElement)[0]).toBe('Защита от утечки');
          unmount();
        }
      }
    }
  });

  it('keeps the room, relay and conditions inside for a power group with per-group RCBO', () => {
    wide(true);
    seed('rcbo');
    render(<App />);
    open('Плита');
    expect(labels(extras() as HTMLElement)).toEqual(['Защита от утечки', 'Помещение', 'Реле приоритета нагрузки', 'Условия', 'Уже стоит, в смету не входит']);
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
    expect(ed().textContent).toContain('свой дифавтомат');
    expect(ed().textContent).toMatch(/дифавтомат 30\u00a0?\s?мА|дифавтомат 30 мА/);
    fireEvent.click(ed().querySelector('input[name^="pt-"][value="rcd"]') as HTMLElement);
    expect(ed().querySelector('[aria-label="Помещение для УЗО"]')).not.toBeNull();
    expect(ed().textContent).not.toContain('свой дифавтомат');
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
    expect(extras()?.previousElementSibling?.textContent).toContain('уже стоит: аппарат и кабель');
  });
});
