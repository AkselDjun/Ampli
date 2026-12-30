import { describe, expect, it } from 'vitest';
import { TEXT_MAX, actDatesErr, bicErr, dateErr, emailErr, fieldErr, phoneErr, protoDateErr } from '../../core/limits';
import { normProject } from '../../core/project';
import { cur, init, reducer } from '../../store/reducer';
import { sampleProject } from '../demo';

describe('dates', () => {
  it('accept real calendar dates and empty fields', () => {
    expect(dateErr('')).toBeNull();
    expect(dateErr(undefined)).toBeNull();
    expect(dateErr('2026-12-18')).toBeNull();
    expect(dateErr('2028-02-29')).toBeNull();
  });

  it('reject dates that do not exist or have an impossible year', () => {
    expect(dateErr('2026-02-30')?.msg).toBe('Такой даты нет в календаре');
    expect(dateErr('0026-12-18')?.msg).toMatch(/^Год от 2000 до 2099/);
    expect(dateErr('275760-01-01')?.msg).toBe('Выберите дату в календаре');
    expect(dateErr('18.12.2026')?.hard).toBe(true);
  });

  it('do not let works end before they start', () => {
    expect(actDatesErr({ start: '2026-12-10', end: '2026-12-01' }).end?.msg).toBe('Окончание раньше начала работ. Проверьте даты');
    expect(actDatesErr({ start: '2026-12-01', end: '2026-12-01' })).toEqual({ start: null, end: null });
    expect(actDatesErr({ start: '2026-12-01', end: '' })).toEqual({ start: null, end: null });
    expect(actDatesErr({ start: '1900-01-01', end: '2026-12-01' }).start?.hard).toBe(true);
  });

  it('do not let measurements happen before the works or in the future', () => {
    const acts = { start: '2026-12-05', end: '' };
    expect(protoDateErr('2026-12-01', acts, '2026-12-18')?.msg).toBe('Замеры раньше начала работ. Проверьте дату');
    expect(protoDateErr('2026-12-19', acts, '2026-12-18')?.msg).toMatch(/^Дата позже сегодняшней/);
    expect(protoDateErr('2026-12-18', acts, '2026-12-18')).toBeNull();
    expect(protoDateErr('', acts, '2026-12-18')).toBeNull();
  });
});

describe('contacts', () => {
  it('accept Belarusian phone numbers in any usual notation', () => {
    for (const t of ['+375 29 123-45-67', '+375(44)1234567', '80291234567', '8029 123 45 67', '29 123-45-67', '+375 17 200-00-00', '+375 162 12-34-56']) expect(phoneErr(t)).toBeNull();
    expect(phoneErr('')).toBeNull();
  });

  it('accept foreign numbers with a country code', () => {
    expect(phoneErr('+48 512 345 678')).toBeNull();
  });

  it('reject letters, short numbers and unknown codes', () => {
    expect(phoneErr('звоните')?.hard).toBe(true);
    expect(phoneErr('+375 29 123')?.msg).toMatch(/^Номер в Беларуси/);
    expect(phoneErr('+375 99 123-45-67')?.msg).toMatch(/^Код оператора/);
    expect(phoneErr('+1 2')?.msg).toMatch(/от 10 до 15 цифр/);
  });

  it('check the shape of an email', () => {
    expect(emailErr('master@mail.by')).toBeNull();
    expect(emailErr(' ')).toBeNull();
    expect(emailErr('master@mail')?.msg).toBe('Адрес почты вида name@mail.by');
    expect(emailErr('master mail.by')).not.toBeNull();
    expect(emailErr('a@@b.by')).not.toBeNull();
  });

  it('check the shape of a Belarusian BIC', () => {
    expect(bicErr('AKBBBY2X')).toBeNull();
    expect(bicErr('akbbby2x')).toBeNull();
    expect(bicErr('PJCBBY2XXXX')).toBeNull();
    expect(bicErr('AKBBRU2X')).not.toBeNull();
    expect(bicErr('153001')).not.toBeNull();
  });
});

describe('numbers', () => {
  it('ask for a number when letters or extra separators slip in', () => {
    expect(fieldErr('qty', '12abc')?.msg).toBe('Введите число');
    expect(fieldErr('qty', '1,2,3')?.msg).toBe('Введите число');
    expect(fieldErr('qty', '1e5')?.msg).toBe('Введите число');
    expect(fieldErr('qty', '12,5')).toBeNull();
    expect(fieldErr('qty', ' 7 ')).toBeNull();
  });
});

describe('new bounds', () => {
  it('limit wiring age, work quantity and quote area', () => {
    expect(fieldErr('age', 150)?.hard).toBe(true);
    expect(fieldErr('age', '2,5')?.msg).toBe('Только целое число');
    expect(fieldErr('age', 40)).toBeNull();
    expect(fieldErr('qty', 20000)?.hard).toBe(true);
    expect(fieldErr('qty', '12,5')).toBeNull();
    expect(fieldErr('quoteArea', 5)?.hard).toBe(false);
    expect(fieldErr('quoteArea', 5000)?.hard).toBe(true);
  });

  it('limit the length of a low-voltage line', () => {
    expect(fieldErr('wkLen', 120)).toBeNull();
    expect(fieldErr('wkLen', 300)?.hard).toBe(true);
    expect(fieldErr('wkLen', 0)?.hard).toBe(false);
  });
});

describe('text fields', () => {
  it('cut names to the same length the project keeps after reload', () => {
    const p = sampleProject();
    let s = init({ cur: p.id, list: [p] });
    const id = cur(s).lines[0].id;
    const long = 'я'.repeat(500);
    s = reducer(s, { t: 'lineField', id, field: 'name', value: long });
    s = reducer(s, { t: 'lineField', id, field: 'zone', value: long });
    s = reducer(s, { t: 'meta', field: 'address', value: long });
    s = reducer(s, { t: 'meta', field: 'name', value: long });
    s = reducer(s, { t: 'proto', field: 'device', value: long });
    const q = cur(s);
    expect(q.lines[0].name).toHaveLength(TEXT_MAX.line);
    expect(q.lines[0].zone).toHaveLength(TEXT_MAX.zone);
    expect(q.address).toHaveLength(TEXT_MAX.address);
    expect(q.name).toHaveLength(TEXT_MAX.project);
    const back = normProject(JSON.parse(JSON.stringify(q)));
    expect(back?.address).toBe(q.address);
    expect(back?.proto?.device).toBe(q.proto?.device);
    expect(back?.lines[0].name).toBe(q.lines[0].name);
  });
});
