import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import type { Project } from '../../core/types';
import { PrintDoc } from '../../ui/PrintDoc';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { roomLine, tplLines } from '../../core/templates';
import { sample } from '../demo';

const kw = (s: string | null | undefined): number => Number((s ?? '').replace(/[^\d,]/g, '').replace(',', '.'));

const print = (p: Project, mode: 'res' | 'report'): HTMLElement => {
  render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode={mode} />);
  return document.querySelector('.printdoc') as HTMLElement;
};

const house = (): Project => newProject({ ...sample(), sample: false, lines: tplLines('house', true), cfg: { ...sample().cfg, obj: 'house', supply: 3, ko: 0.5 } }, 'Дом');

it('строка «Прочие приборы» в обращении в РЭС равна сумме мощностей остальных приборов', () => {
  const p = house();
  const rows = Array.from(print(p, 'res').querySelectorAll('table')[1].querySelectorAll('tbody tr')).map(r => Array.from(r.querySelectorAll('td')).map(c => c.textContent ?? ''));
  const named = new Set(rows.map(r => r[0].toLowerCase()));
  const others = p.lines.flatMap(l => l.apps).filter(x => !named.has(x.name.toLowerCase()));
  const exact = others.reduce((s, x) => s + Number(x.w) * Number(x.n ?? 1), 0) / 1000;
  expect(others.length).toBeGreaterThan(5);
  expect(kw(rows.find(r => r[0].startsWith('Прочие'))?.[2])).toBeCloseTo(exact, 1);
});

it('в отчёте об автомате питания подщитка слово «автомат» стоит один раз', () => {
  const p = house();
  const feed = { ...roomLine('Баня', 'power', 30, '', []), phase: '3' as const, feed: {} };
  const bath = { ...roomLine('Каменка', 'power', 6, 'Парилка', [['Электрокаменка', 6000, 1]]), phase: '3' as const, board: feed.id };
  const text = print({ ...p, lines: [...p.lines, feed, bath] }, 'report').textContent ?? '';
  expect(/питание от Г\d+, (.*?), кабель/.exec(text)?.[1]).toBe('автомат C20');
});
