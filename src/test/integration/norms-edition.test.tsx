import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { calcAll } from '../../core/calc';
import { normProject, sampleProject } from '../../core/project';
import { houseSample } from '../../core/houseSample';
import { deliveredAt } from '../../core/stage';
import { mkLine } from '../../core/templates';
import type { Project } from '../../core/types';
import { APP_VERSION } from '../../core/version';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { PrintDoc } from '../../ui/PrintDoc';
import { NotesTab } from '../../ui/report/NotesTab';

type Mode = Parameters<typeof PrintDoc>[0]['mode'];

const NOW = Date.UTC(2026, 11, 24, 9);
const DELIVERED = { stage: 4, acts: { start: '2026-11-01', end: '2026-12-06', warranty: 24 } };
const base = (o: Partial<Project> = {}): Project => normProject({ ...sampleProject(), sample: false, ...o }, true) as Project;
const calc = (p: Project) => calcAll(p.lines, p.cfg, { ...p, at: deliveredAt(p) });
const plain = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
const print = (p: Project, mode: Mode): string => {
  cleanup();
  render(<LibContext.Provider value={{ lib: emptyLib(), dispatch: () => undefined }}><PrintDoc p={p} a={calc(p)} mode={mode} /></LibContext.Provider>);
  return plain(document.querySelector('.printdoc, .a3-doc, [class*="print"]')?.textContent || document.body.textContent);
};

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: NOW }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('qa-02 document bugs', () => {
  it('prints one edition of the norms in the report of a site delivered on 06.12.2026', () => {
    const text = print(base(DELIVERED), 'report');
    expect(text).toContain('с изм. № 1 (изм. № 2 с 07.12.2026)');
    expect(text).not.toContain('с изм. № 1 и № 2');
  });

  it('does not require hard wiring of a 2 kW water heater on the A3 sheet of a site delivered on 06.12.2026', () => {
    const p = base({ ...DELIVERED, lines: [mkLine('Бойлер', 'power', 8, [['Водонагреватель', 2000, 1]])] });
    expect(calc(p).rows[0].r.notes.join(' ')).not.toContain('неразъёмно');
    expect(print(p, 'a3')).not.toContain('неразъёмно');
  });

  it('prints the app version and the edition of the norms in every calculation document', () => {
    const p = normProject({ ...houseSample(NOW), sample: false }, true) as Project;
    const modes: Mode[] = ['report', 'proto', 'assembly', 'a3', 'hidden', 'accept', 'passport', 'old', 'res', 'gegn', 'walk', 'steps'];
    const missing = modes.filter(m => {
      const text = print(p, m);
      expect(text.length).toBeGreaterThan(50);
      return !text.includes('Ampli ' + APP_VERSION) || !text.includes('СН 4.04.01-2019 с изм. № 1');
    });
    expect(missing).toEqual([]);
  });

  it('names the limit that the protocol really uses for the RCD trip time', () => {
    render(<NotesTab p={base()} />);
    expect(plain(document.body.textContent)).not.toContain('Время отключения УЗО в протоколе сравнивается с табл. 4.4.47 и 4.4.48 ТКП 339-2022');
  });
});
