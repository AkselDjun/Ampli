import { describe, expect, it } from 'vitest';
import { emptyProfile, profileValue, execContacts, execInPerson, execReqs, execShort, execSigner, execTitle, fmtIban, ibanValid, normIban, normProfile, normUnp, profileDocs, profileSteps, unpValid } from '../../core/profile';
import type { Profile } from '../../core/profile';

const me = (o: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), ...o });

describe('УНП', () => {
  it('cleans prefix, spaces and Cyrillic look-alike letters', () => {
    expect(normUnp(' УНП 200 988 541 ')).toBe('200988541');
    expect(normUnp('ма1953684')).toBe('MA1953684');
  });
  it('checks length, format and the check digit', () => {
    expect(unpValid('200988541')).toBe(true);
    expect(unpValid('MA1953684')).toBe(true);
    expect(unpValid('200988542')).toBe(false);
    expect(unpValid('20098854')).toBe(false);
    expect(unpValid('900988541')).toBe(false);
    expect(unpValid('AZ1953684')).toBe(false);
    expect(unpValid('')).toBe(false);
  });
});

describe('IBAN', () => {
  it('cleans and groups by four', () => {
    expect(normIban('by13 nbrb 3600 9000 0000 2z00 ab00')).toBe('BY13NBRB3600900000002Z00AB00');
    expect(fmtIban('BY13NBRB3600900000002Z00AB00')).toBe('BY13 NBRB 3600 9000 0000 2Z00 AB00');
  });
  it('accepts only a Belarusian account with a valid mod 97 checksum', () => {
    expect(ibanValid('BY13NBRB3600900000002Z00AB00')).toBe(true);
    expect(ibanValid('BY14NBRB3600900000002Z00AB00')).toBe(false);
    expect(ibanValid('DE89370400440532013000')).toBe(false);
    expect(ibanValid('BY13NBRB36009')).toBe(false);
  });
});

describe('normProfile', () => {
  it('returns an empty profile for junk', () => {
    expect(normProfile(null)).toEqual(emptyProfile());
    expect(normProfile('x')).toEqual(emptyProfile());
    expect(normProfile({ logo: 'http://x/y.png', kind: 'boss' })).toEqual(emptyProfile());
  });
  it('limits lengths and keeps only image logos', () => {
    const p = normProfile({ kind: 'org', name: 'n'.repeat(200), company: 'c'.repeat(200), unp: '1'.repeat(40), logo: 'data:image/png;base64,AAA' });
    expect(p.kind).toBe('org');
    expect(p.name).toHaveLength(80);
    expect(p.company).toHaveLength(120);
    expect(p.unp).toHaveLength(9);
    expect(p.logo).toBe('data:image/png;base64,AAA');
  });
  it('moves the three old fields into the new ones', () => {
    const p = normProfile({ company: 'ООО «Ток»', contacts: '+375 29 123-45-67, tok@mail.by, @tok_el', signer: 'Иванов Иван Иванович, директор', logo: '' });
    expect(p).toMatchObject({ kind: 'org', company: 'ООО «Ток»', name: 'Иванов Иван Иванович', post: 'директор', phone: '+375 29 123-45-67', email: 'tok@mail.by', msg: '@tok_el' });
    expect(normProfile({ company: 'ИП Петров П. П.', contacts: '', signer: '' })).toMatchObject({ kind: 'ip', name: 'Петров П. П.', company: '' });
    expect(normProfile({ company: 'Сидоров Олег', contacts: '8 029 765 43 21', signer: '' })).toMatchObject({ kind: 'self', name: 'Сидоров Олег', company: '', phone: '8 029 765 43 21' });
  });
  it('does not migrate once the new shape is saved', () => {
    expect(normProfile({ kind: 'ip', name: 'А', company: 'ООО «Х»' })).toMatchObject({ kind: 'ip', name: 'А', company: 'ООО «Х»' });
  });
});

describe('profileValue', () => {
  it('keeps spaces while typing and cleans codes', () => {
    expect(profileValue('name', 'Иван ')).toBe('Иван ');
    expect(profileValue('unp', 'унп 2009885411')).toBe('200988541');
    expect(profileValue('iban', 'by13 nbrb')).toBe('BY13NBRB');
    expect(profileValue('post', 'x'.repeat(100))).toHaveLength(60);
  });
});

describe('names in documents', () => {
  it('builds the title by the form of work', () => {
    expect(execTitle(me({ kind: 'ip', name: 'Ковалёв Андрей Сергеевич' }))).toBe('ИП Ковалёв Андрей Сергеевич');
    expect(execTitle(me({ kind: 'org', company: 'ООО «Ток»', name: 'Иванов' }))).toBe('ООО «Ток»');
    expect(execTitle(me({ kind: 'self', name: 'Сидоров Олег' }))).toBe('Сидоров Олег');
    expect(execTitle(me({ kind: 'ip', company: 'Электрик 24' }))).toBe('Электрик 24');
    expect(execTitle(me())).toBe('');
  });
  it('shortens a full name to initials', () => {
    expect(execShort('Ковалёв Андрей Сергеевич')).toBe('Ковалёв А. С.');
    expect(execShort('Ковалёв А. С.')).toBe('Ковалёв А. С.');
    expect(execShort(' Олег ')).toBe('Олег');
  });
  it('joins signer, contacts and requisites', () => {
    const p = me({ kind: 'org', company: 'ООО «Ток»', name: 'Иванов Иван', post: 'директор', phone: '+375 29 1', email: 'a@b.by', unp: '200988541', address: 'Минск', iban: 'BY13NBRB3600900000002Z00AB00', bank: 'Нацбанк', bic: 'NBRBBY2X' });
    expect(execSigner(p)).toBe('Иванов Иван, директор');
    expect(execContacts(p)).toBe('+375 29 1, a@b.by');
    expect(execReqs(p)).toEqual(['УНП 200988541', 'Минск', 'р/с BY13 NBRB 3600 9000 0000 2Z00 AB00 в Нацбанк, БИК NBRBBY2X']);
    expect(execInPerson(p)).toBe(' (директор Иванов Иван)');
    expect(execInPerson(me({ kind: 'org', name: 'Петрова Анна', post: '' }))).toBe(' (Петрова Анна)');
    expect(execInPerson(me({ kind: 'ip', name: 'Ковалёв Андрей' }))).toBe('');
  });
});

describe('profile progress', () => {
  it('counts what documents need', () => {
    const empty = profileSteps(me());
    expect(empty.map(s => s.id)).toEqual(['who', 'unp', 'contacts', 'address', 'logo']);
    expect(empty.every(s => !s.done)).toBe(true);
    const full = profileSteps(me({ kind: 'ip', name: 'К', unp: '200988541', phone: '1', address: 'Минск', logo: 'data:image/png;base64,A' }));
    expect(full.every(s => s.done)).toBe(true);
    expect(profileSteps(me({ kind: 'self' })).map(s => s.id)).not.toContain('unp');
    expect(profileSteps(me({ unp: '200988542' })).find(s => s.id === 'unp')?.done).toBe(false);
  });
  it('says which documents miss what', () => {
    const docs = profileDocs(me({ kind: 'ip', name: 'К', phone: '1' }));
    expect(docs.map(d => d.id)).toEqual(['estimate', 'acts', 'a3']);
    expect(docs.find(d => d.id === 'estimate')?.missing).toEqual([]);
    expect(docs.find(d => d.id === 'acts')?.missing).toEqual(['УНП', 'адрес']);
    expect(profileDocs(me()).find(d => d.id === 'a3')?.missing).toEqual(['название или ФИО']);
  });
});
