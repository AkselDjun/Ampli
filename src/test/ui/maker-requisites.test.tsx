import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import type { Project } from '../../core/types';
import type { PrintMode } from '../../ui/WorkSheet';
import { PrintDoc } from '../../ui/PrintDoc';
import { LibContext } from '../../store/LibContext';
import { normLib } from '../../store/lib';
import { normProfile } from '../../core/profile';
import type { Profile } from '../../core/profile';
import { calcAll } from '../../core/calc';
import { docsGaps } from '../../core/ready';
import { project } from '../integration/flats';

const ORG = { kind: 'org', company: 'ООО «Ток»', name: 'Иванов Иван Иванович', post: 'директор', unp: '200988541', phone: '+375 29 123-45-67', email: 'tok@example.by', address: 'г. Брест, ул. Ленина 1' };
const done = (): Project => project({ client: 'Петров П. П.', address: 'Минск, Сурганова 24', acts: { start: '2026-11-02', end: '2026-12-01', warranty: 24 }, old: { metal: 'al', sec: 2.5, pe: 'no' } as never });

const print = (mode: PrintMode, brand: Partial<Profile>): string => {
  const p = done();
  const lib = { ...normLib({}), brand: normProfile(brand) };
  const { container } = render(<LibContext.Provider value={{ lib, dispatch: () => undefined }}><PrintDoc p={p} a={calcAll(p.lines, p.cfg, p)} mode={mode} /></LibContext.Provider>);
  return container.textContent ?? '';
};

describe('requisites of the contractor in documents', () => {
  it.each(['report', 'accept', 'proto', 'old', 'walk'] as const)('prints name, tax number, address and contacts in the heading of "%s"', mode => {
    const text = print(mode, ORG as Partial<Profile>);
    for (const s of ['ООО «Ток»', 'УНП 200988541', 'г. Брест, ул. Ленина 1', '+375 29 123-45-67']) expect(text).toContain(s);
  });

  it('prints the tax number and the contacts in the act of hidden works as well', () => {
    const p = done();
    const gaps = docsGaps(p, calcAll(p.lines, p.cfg, p), normProfile({ ...ORG, unp: '' }), ['hidden']);
    expect(gaps.map(g => g.text)).toContain('Нет УНП исполнителя');
    const text = print('hidden', ORG as Partial<Profile>);
    expect(text).toContain('ООО «Ток»');
    expect(text).toContain('200988541');
  });

  it('prints the name for documents that a sole trader has filled in', () => {
    const text = print('accept', { kind: 'ip', name: 'Ковалёв Андрей Сергеевич', company: 'ИП Ковалёв А. С., «Ток-сервис»', unp: '200988541' });
    expect(text).toContain('«Ток-сервис»');
  });
});
