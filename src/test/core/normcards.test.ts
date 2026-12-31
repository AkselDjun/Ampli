import { describe, expect, it } from 'vitest';
import { cardGroups, findCards, NORM_CARDS, NORM_DOCS, sourceText } from '../../core/normcards';
import { calcAll } from '../../core/calc';
import type { Line } from '../../core/types';
import { sample } from '../demo';

const ids = (q: string) => findCards(q).exact.map(c => c.id);
describe('карточки норм', () => {
  it('у каждой карточки есть документ со ссылкой, пункт и дата сверки', () => {
    expect(new Set(NORM_CARDS.map(c => c.id)).size).toBe(NORM_CARDS.length);
    NORM_CARDS.forEach(c => {
      expect(NORM_DOCS[c.doc].url).toMatch(/^https:\/\//);
      expect(c.clause).toMatch(/^п\. \d+(\.\d+)+/);
      expect(c.q.endsWith('?')).toBe(true);
      expect(c.checked).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
    });
  });

  it('в источнике названы документ, пункт и редакция текста', () => {
    const c = NORM_CARDS.find(x => x.id === 'pe-size');
    expect(c && sourceText(c)).toBe('СН 4.04.01-2019, п. 16.1.7');
  });
});

describe('поиск по нормам', () => {
  it('находит карточку по словам в разных формах', () => {
    expect(ids('розетка в ванной')[0]).toBe('bath-socket');
    expect(ids('Розетки ванная')).toContain('bath-socket');
    expect(ids('какая потеря напряжения допустима?')[0]).toBe('drop');
    expect(ids('сечение РЕ')[0]).toBe('pe-size');
    expect(ids('сечение PE')[0]).toBe('pe-size');
  });

  it('понимает разговорные слова и номер пункта', () => {
    expect(ids('бойлер через вилку')).toContain('heater-line');
    expect(ids('земля и ноль под один болт')).toContain('n-pe-clamp');
    expect(ids('п. 11.19')).toEqual(['stove-line']);
    expect(ids('16.1')).toEqual([]);
    expect(ids('узо на освещение ванной')[0]).toBe('rcd-light');
    expect(ids('узо на розетки')).toContain('rcd');
    expect(ids('узо 10 мА')).toContain('rcd');
    expect(ids('4.3.18.5')).toEqual(['rcd-light', 'rcd-outdoor']);
    expect(ids('4.3.18')).toEqual(expect.arrayContaining(['rcd-light', 'rcd-outdoor']));
  });

  it('без точного ответа говорит об этом и показывает похожие карточки отдельно', () => {
    const r = findCards('высота розетки над полом');
    expect(r.exact).toEqual([]);
    expect(r.near.length).toBeGreaterThan(0);
    expect(findCards('молниезащита')).toEqual({ exact: [], near: [] });
  });

  it('пустой запрос и одни служебные слова показывают все карточки', () => {
    expect(findCards('  ').exact).toHaveLength(NORM_CARDS.length);
    expect(findCards('можно ли').exact).toHaveLength(NORM_CARDS.length);
  });
});

describe('группы проекта у карточки', () => {
  const s = sample();
  const groups = (id: string, lines: Line[] = s.lines) => cardGroups(NORM_CARDS.find(c => c.id === id)!, calcAll(lines, s.cfg)).map(g => g.name);

  it('водонагреватель и плита находят свои группы', () => {
    const lines = [{ ...s.lines[0], id: 'boiler', name: 'Бойлер', apps: [{ id: 'z', name: 'Водонагреватель', w: 2000, n: 1 }] }, ...s.lines.slice(1)];
    expect(groups('heater-line', lines)).toEqual(['Бойлер', 'Водонагреватель', 'Тёплый пол']);
    expect(groups('stove-line', lines)).not.toContain('Бойлер');
  });

  it('карточка без связи с группами ничего не показывает', () => {
    expect(groups('meter')).toEqual([]);
  });
});
