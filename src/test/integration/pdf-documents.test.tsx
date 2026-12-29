import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { calcAll } from '../../core/calc';
import { houseSample } from '../../core/houseSample';
import type { Block, Piece, Run } from '../../core/pdflayout';
import { layout } from '../../core/pdflayout';
import { PdfDoc } from '../../core/pdf';
import { normProject, sampleProject } from '../../core/project';
import type { Project } from '../../core/types';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { PrintDoc } from '../../ui/PrintDoc';
import { blocksOf, imagesOf } from '../../ui/pdfBlocks';
import { bold, reg } from '../pdffaces';
import { SIGN, fullProject } from './full';

const lib = () => {
  const l = emptyLib();
  return { ...l, brand: { ...l.brand, name: 'Иванов Иван Иванович', phone: '+375 29 111-22-33', stamp: SIGN } };
};
const doc = (p: Project, mode: 'estimate' | 'accept' | 'proto'): HTMLElement => {
  render(<LibContext.Provider value={{ lib: lib(), dispatch: () => undefined }}><PrintDoc p={p} a={calcAll(p.lines, p.cfg, p)} mode={mode} /></LibContext.Provider>);
  return document.querySelector('.printdoc') as HTMLElement;
};
const say = (list: readonly (Run | Piece)[]): string => list.map(q => ('t' in q ? q.t : '')).join('');
const words = (b: Block): string => b.k === 'text' ? say(b.runs) : b.k === 'item' ? (/[☑☐]/.test(b.mark) ? b.mark : '') + say(b.runs) : b.k === 'table' ? [...b.head, ...b.body, ...b.foot].flat().map(c => c.t).join('') : b.k === 'row' ? b.cols.map(say).join('') : b.k === 'photo' ? b.note : '';
const bare = (s: string | null): string => (s ?? '').replace(/\s/g, '');

const house = normProject(houseSample(), true) as Project;
const flat = normProject({ ...sampleProject(), sample: false, market: { ref: true, region: 'minsk' } }, true) as Project;
const full = fullProject();

afterEach(cleanup);

describe('PDF собран из печатного документа', () => {
  for (const mode of ['estimate', 'accept', 'proto'] as const) {
    for (const [name, p] of [['дом', house], ['квартира', flat], ['проект со всеми функциями', full]] as const) {
      it(`${mode}, ${name}: весь текст печати есть в файле, по порядку и без добавлений`, () => {
        const el = doc(p, mode);
        const got = blocksOf(el).map(words).join('');
        expect(bare(got).split('(фотоненайденонаэтомустройстве)').join('')).toBe(bare(el.textContent));
      });
    }
  }

  it('подпись и печать исполнителя попадают в смету, акт и протокол', () => {
    for (const mode of ['estimate', 'accept', 'proto'] as const) {
      const rows = blocksOf(doc(full, mode)).filter(b => b.k === 'row').flatMap(b => b.cols.flat()).filter(q => 'img' in q);
      expect(rows.map(q => q.h)).toEqual(expect.arrayContaining([34, 85]));
      expect(imagesOf(blocksOf(document.querySelector('.printdoc') as HTMLElement))).toEqual([SIGN]);
      cleanup();
    }
  });

  it('смета содержит спецификацию, работы и тот же итог, что и отчёт', () => {
    const sum = (el: HTMLElement) => Array.from(el.querySelectorAll('tfoot tr')).pop()?.textContent;
    const est = sum(doc(house, 'estimate'));
    cleanup();
    render(<LibContext.Provider value={{ lib: lib(), dispatch: () => undefined }}><PrintDoc p={house} a={calcAll(house.lines, house.cfg, house)} mode="report" /></LibContext.Provider>);
    expect(est).toMatch(/^Итого: работы и материалы/);
    expect(sum(document.querySelector('.printdoc') as HTMLElement)).toBe(est);
  });

  it('смета без цен и протокол без замеров собираются', () => {
    const p = normProject({ ...sampleProject(), sample: false }, true) as Project;
    for (const mode of ['estimate', 'proto'] as const) {
      const d = new PdfDoc(reg, bold, 'x');
      layout(d, reg, bold, blocksOf(doc(p, mode)), new Map());
      expect(d.bytes().length).toBeGreaterThan(20_000);
      cleanup();
    }
  });
});
