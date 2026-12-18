import { describe, expect, it } from 'vitest';
import { emptyProfile } from '../../core/profile';
import { SIGN_MAX, isSignImage, normSigns, setSign } from '../../core/signs';
import { dueProjects, recheckDate, recheckIcs, recheckLabel, recheckMessage, recheckState } from '../../core/recheck';
import { normActs } from '../../core/acts';
import { docsGaps } from '../../core/ready';
import { sampleProject } from '../../core/project';
import { calcAll } from '../../core/calc';
import type { Project } from '../../core/types';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('signatures', () => {
  it('accepts only small PNG data addresses', () => {
    expect(isSignImage(PNG)).toBe(true);
    expect(isSignImage('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSignImage('javascript:alert(1)')).toBe(false);
    expect(isSignImage('data:image/png;base64,"><img onerror=x>')).toBe(false);
    expect(isSignImage('data:image/png;base64,' + 'A'.repeat(SIGN_MAX))).toBe(false);
    expect(isSignImage('data:image/png;base64,')).toBe(false);
  });

  it('keeps known roles and drops the rest', () => {
    expect(normSigns({ client: PNG, boss: PNG, at: 5 })).toEqual({ client: PNG, at: 5 });
    expect(normSigns({ client: 'x' })).toBeUndefined();
    expect(normSigns([PNG])).toBeUndefined();
  });

  it('sets and clears one role', () => {
    const s = setSign(undefined, 'master', PNG, 10);
    expect(s).toEqual({ master: PNG, at: 10 });
    expect(setSign(s, 'client', PNG, 20)).toEqual({ master: PNG, client: PNG, at: 20 });
    expect(setSign(s, 'master', null, 30)).toBeUndefined();
    expect(setSign(s, 'client', 'bad', 30)).toEqual({ master: PNG, at: 10 });
  });
});

const day = (iso: string): number => new Date(iso + 'T12:00:00').getTime();

describe('periodic check reminder', () => {
  const p = (acts: object, proto?: object) => ({ acts: normActs(acts), proto: proto ? { date: '', device: '', by: '', ...proto } : undefined });

  it('stores the period only when it is set', () => {
    expect(normActs({ recheck: '3' }).recheck).toBe(3);
    expect(normActs({ recheck: 0 })).not.toHaveProperty('recheck');
    expect(normActs({ recheck: 99 }).recheck).toBe(10);
    expect(normActs({ recheck: 'abc' })).not.toHaveProperty('recheck');
  });

  it('counts from the end of works, then from the measurement date', () => {
    expect(recheckDate(p({ end: '2026-12-01', recheck: 3 }))).toBe('2029-12-01');
    expect(recheckDate(p({ recheck: 1 }, { date: '2026-03-15' }))).toBe('2027-03-15');
    expect(recheckDate(p({ end: '2028-02-29', recheck: 1 }))).toBe('2029-02-28');
    expect(recheckDate(p({ end: '2026-12-01' }))).toBe('');
    expect(recheckDate(p({ recheck: 2 }))).toBe('');
  });

  it('marks soon and due projects', () => {
    const x = p({ end: '2025-12-20', recheck: 1 });
    expect(recheckState(x, day('2026-06-01'))).toBe('later');
    expect(recheckState(x, day('2026-11-15'))).toBe('soon');
    expect(recheckState(x, day('2026-12-20'))).toBe('due');
    expect(recheckState(p({}), day('2026-12-20'))).toBe('none');
    expect(recheckLabel(x, day('2027-01-05'))).toBe('Пора проверить, срок 20.12.2026');
    expect(recheckLabel(x, day('2026-11-15'))).toBe('Скоро проверка: 20.12.2026');
  });

  it('lists only real projects that are due or soon', () => {
    const base = sampleProject();
    const list: Project[] = [
      { ...base, id: 'a', sample: false, acts: normActs({ end: '2025-01-10', recheck: 1 }) },
      { ...base, id: 'b', sample: false, acts: normActs({ end: '2026-01-10', recheck: 3 }) },
      { ...base, id: 'c', sample: true, acts: normActs({ end: '2025-01-10', recheck: 1 }) }
    ];
    expect(dueProjects(list, day('2026-12-09')).map(x => x.id)).toEqual(['a']);
  });

  it('builds a calendar file with an all-day event and escaped text', () => {
    const ics = recheckIcs({ id: 'p1', name: 'Квартира', address: 'Минск, ул. Ленина, 5; кв. 2', author: 'ИП Сидоров', ...p({ end: '2026-12-01', recheck: 3 }) }, Date.UTC(2026, 11, 9));
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20291201');
    expect(ics).toContain('DTEND;VALUE=DATE:20291202');
    expect(ics?.replace(/\r\n /g, '')).toContain('LOCATION:Минск\\, ул. Ленина\\, 5\\; кв. 2');
    expect(ics).toContain('TRIGGER:-P14D');
    expect(ics?.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(recheckIcs({ id: 'p1', name: '', address: '', author: '', ...p({}) }, 0)).toBeNull();
  });

  it('writes a polite reminder for the client', () => {
    const t = recheckMessage({ name: 'Квартира', address: 'Минск', client: 'Анна', author: 'Сергей', ...p({ end: '2026-12-01', recheck: 3 }) });
    expect(t).toContain('Здравствуйте, Анна!');
    expect(t).toContain('01.12.2029');
    expect(t).toContain('Сергей');
  });
});

describe('document kit check', () => {
  const brand = emptyProfile();
  const p = (): Project => ({ ...sampleProject(), client: '', address: '', author: '' });

  it('lists empty fields for the chosen documents', () => {
    const x = p();
    const a = calcAll(x.lines, x.cfg);
    const ids = docsGaps(x, a, brand, ['proto', 'accept', 'hidden']).map(g => g.id);
    expect(ids).toEqual(expect.arrayContaining(['client', 'address', 'brand', 'meas', 'pdate', 'pdev', 'dates', 'sclient', 'smaster']));
  });

  it('flags impossible work and measurement dates', () => {
    const x: Project = { ...p(), acts: { start: '2026-12-10', end: '2026-12-01', warranty: 12 }, proto: { date: '2026-12-05', device: 'MPI', by: 'Я' } };
    const g = docsGaps(x, calcAll(x.lines, x.cfg), brand, ['proto', 'accept'], Date.UTC(2026, 11, 18, 12));
    expect(g.find(e => e.id === 'dbad')).toMatchObject({ text: 'Окончание работ раньше начала', hard: true });
    expect(g.find(e => e.id === 'pdbad')).toMatchObject({ text: 'Дата замеров раньше начала работ', hard: true });
    const ok: Project = { ...x, acts: { start: '2026-12-01', end: '2026-12-10', warranty: 12 } };
    expect(docsGaps(ok, calcAll(ok.lines, ok.cfg), brand, ['proto', 'accept'], Date.UTC(2026, 11, 18, 12)).map(e => e.id)).not.toEqual(expect.arrayContaining(['dbad']));
  });

  it('asks nothing for labels only', () => {
    const x = p();
    expect(docsGaps(x, calcAll(x.lines, x.cfg), brand, ['stickers', 'tags'])).toEqual([]);
  });

  it('is quiet when everything is filled', () => {
    const x: Project = {
      ...p(),
      client: 'Анна',
      address: 'Минск',
      proto: { date: '2026-12-01', device: 'MPI-540', by: 'Сергей' },
      acts: { start: '2026-11-01', end: '2026-12-01', warranty: 12 },
      signs: { client: PNG, master: PNG },
      lines: sampleProject().lines.map(l => ({ ...l, meas: { zs: 0.4, ins: 50, leak: 1, rcd: 20 } }))
    };
    const gaps = docsGaps(x, calcAll(x.lines, { ...x.cfg, method: 'open' }), { ...emptyProfile(), kind: 'ip', name: 'Ковалёв', unp: '200988541' }, ['proto', 'accept']);
    expect(gaps).toEqual([]);
  });

  it('flags failed measurements as a hard gap', () => {
    const x: Project = { ...p(), lines: sampleProject().lines.map(l => ({ ...l, meas: { ins: 0.1 } })) };
    const g = docsGaps(x, calcAll(x.lines, x.cfg), brand, ['accept']).find(y => y.id === 'bad');
    expect(g?.hard).toBe(true);
  });

  it('stops the protocol when the verification of the instrument has run out', () => {
    const tool = { id: 't', name: 'MI 3125', serial: '1', until: '2026-12-01' };
    const x: Project = { ...p(), proto: { date: '2026-12-10', device: 'MI 3125, № 1, поверка до 01.12.2026', by: 'К' } };
    const a = calcAll(x.lines, x.cfg);
    const g = docsGaps(x, a, { ...emptyProfile(), tools: [tool] }, ['proto']).find(y => y.id === 'pver');
    expect(g).toMatchObject({ text: 'Поверка прибора истекла 01.12.2026', hard: true });
    expect(docsGaps({ ...x, proto: { ...x.proto!, date: '2026-11-30' } }, a, { ...emptyProfile(), tools: [tool] }, ['proto']).map(y => y.id)).not.toContain('pver');
    expect(docsGaps({ ...x, proto: { ...x.proto!, date: '' } }, a, { ...emptyProfile(), tools: [tool] }, ['proto'], Date.parse('2026-11-01T12:00:00')).map(y => y.id)).not.toContain('pver');
  });

  it('asks for the UNP of an entrepreneur or a company before acts', () => {
    const x: Project = { ...p(), author: 'Ковалёв' };
    const a = calcAll(x.lines, x.cfg);
    expect(docsGaps(x, a, { ...emptyProfile(), kind: 'ip', name: 'Ковалёв' }, ['accept']).map(g => g.id)).toContain('unp');
    expect(docsGaps(x, a, { ...emptyProfile(), kind: 'self', name: 'Ковалёв' }, ['accept']).map(g => g.id)).not.toContain('unp');
    expect(docsGaps(x, a, { ...emptyProfile(), kind: 'ip', name: 'Ковалёв' }, ['proto']).map(g => g.id)).not.toContain('unp');
  });
});
