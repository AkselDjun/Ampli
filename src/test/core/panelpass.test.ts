import { describe, expect, it } from 'vitest';
import type { Project } from '../../core/types';
import { calcAll } from '../../core/calc';
import { emptyProfile } from '../../core/profile';
import { newProject, normProject } from '../../core/project';
import { houseSample } from '../../core/houseSample';
import { sample } from '../../core/templates';
import { newLive, openLive, sealLive } from '../../core/live';
import { packEstimate, packProject, unpackProject } from '../../core/share';
import { LOG_MAX, LOG_TEXT_MAX, logAdd, logDrop, normLog } from '../../core/worklog';
import { CALL_REASONS, callText, masterOf, mailUrl, passMark, packPass, passPage, passUrl, readPassHash, smsUrl, telUrl, telegramChat, unpackPass, viberChat, workHistory } from '../../core/panelpass';

const flat = (over: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, 'Квартира'), address: 'Минск, Сурганова 1', client: 'Иванова А. А.', ...over });
const calcOf = (p: Project) => calcAll(p.lines, p.cfg);
const profile = { ...emptyProfile(), kind: 'ip' as const, name: 'Петров Пётр Петрович', phone: '8 (029) 123-45-67', email: 'p@example.by', iban: 'BY20OLMP31350000001000000933', sign: 'data:image/png;base64,AAAA' };

describe('история работ по щитку', () => {
  it('пустая у нового проекта', () => {
    const p = flat();
    expect(workHistory(p, calcOf(p))).toEqual([]);
  });

  it('собирает монтаж, замеры, изменения и вызов из проекта, новые сверху', () => {
    const p = flat({
      acts: { start: '2026-11-01', end: '2026-11-20', warranty: 24 },
      proto: { date: '2026-11-19', device: 'MZC', by: 'Петров' },
      orders: [{ n: 1, at: Date.parse('2026-11-10T09:00:00Z'), base: 100, total: 150, lines: ['05 Розетки: кухня: автомат B16 → C16'], extras: [{ id: 'x1', name: 'Перенос розетки', qty: 2, unit: 'шт', price: 25 }] }],
      call: { sym: 'rcd', date: '2026-12-01', done: 'Заменён ТЭН водонагревателя' }
    });
    p.lines[0] = { ...p.lines[0], meas: { ...p.lines[0].meas, zs: '0.6' } };
    const h = workHistory(p, calcOf(p));
    expect(h.map(x => [x.date, x.title])).toEqual([
      ['2026-12-01', 'Вызов: отключается УЗО или дифавтомат'],
      ['2026-11-20', 'Монтаж закончен'],
      ['2026-11-19', 'Замеры в щитке'],
      ['2026-11-10', 'Изменения № 1']
    ]);
    expect(h[0].text).toBe('Заменён ТЭН водонагревателя');
    expect(h[1].text).toBe('Гарантия 24 месяца');
    expect(h[2].text).toMatch(/^Измерена 1 группа из \d+, соответствует нормам$/);
    expect(h[3].text).toBe('05 Розетки: кухня: автомат B16 → C16. Перенос розетки, 2 шт');
    expect(JSON.stringify(h)).not.toContain('150');
  });

  it('добавляет записи мастера и не показывает вызов без даты', () => {
    const p = flat({ call: { sym: 'mcb' }, log: [{ id: 'g1', date: '2026-12-05', text: 'Протянуты клеммы' }] });
    expect(workHistory(p, calcOf(p))).toEqual([{ date: '2026-12-05', title: 'Протянуты клеммы', own: 'g1' }]);
  });

  it('замеры вне нормы названы числом групп', () => {
    const p = flat({ proto: { date: '2026-11-19', device: '', by: '' } });
    p.lines[0] = { ...p.lines[0], meas: { ...p.lines[0].meas, zs: '9' } };
    p.lines[1] = { ...p.lines[1], meas: { ...p.lines[1].meas, zs: '0.6' } };
    expect(workHistory(p, calcOf(p))[0].text).toMatch(/^Измерено 2 группы из \d+, не соответствует нормам: 1$/);
  });

  it('запись мастера чистится, пустая и без даты не хранится, старые вытесняются пределом', () => {
    expect(normLog([{ id: 'a', date: '2026-12-05', text: '  Протянуты   клеммы ' }, { id: 'b', date: 'вчера', text: 'x' }, { id: 'c', date: '2026-12-05', text: ' ' }, null, 5])).toEqual([{ id: 'a', date: '2026-12-05', text: 'Протянуты клеммы' }]);
    expect(normLog('x')).toBeUndefined();
    expect(normLog([])).toBeUndefined();
    const many = Array.from({ length: LOG_MAX + 5 }, (_, i) => ({ id: 'i' + i, date: '2026-12-05', text: 'т'.repeat(LOG_TEXT_MAX + 9) }));
    expect(normLog(many)).toHaveLength(LOG_MAX);
    expect(normLog(many)?.[0].text).toHaveLength(LOG_TEXT_MAX);
    expect(normLog([{ id: 'a', date: '2026-12-05', text: 'x' }, { id: 'a', date: '2026-12-06', text: 'y' }])).toHaveLength(1);
  });

  it('запись добавляется, возвращается со своим номером и удаляется', () => {
    const one = logAdd(undefined, { date: '2026-12-05', text: 'Замена автомата' });
    expect(one).toHaveLength(1);
    const back = logAdd(logDrop(one, one?.[0].id ?? ''), one?.[0] ?? { date: '', text: '' });
    expect(back).toEqual(one);
    expect(logDrop(one, one?.[0].id ?? '')).toBeUndefined();
    expect(logAdd(one, { date: '', text: 'x' })).toEqual(one);
  });
});

describe('паспорт щитка по постоянному адресу', () => {
  it('на страницу уходит щиток, история и контакты мастера, без заказчика, цен, подписей и реквизитов', () => {
    const p = flat({ signs: { client: 'data:image/png;base64,AAAA' }, opt: ['Автомат'], proto: { date: '2026-11-19', device: 'MZC-304', by: 'Сидоров' }, work: { socket: 7 }, old: { obs: [{ id: 'o', level: 'now', text: 'Скрутка' }] } as unknown as Project['old'], log: [{ id: 'g1', date: '2026-12-05', text: 'Протянуты клеммы' }] });
    const text = packPass(passPage(p, calcOf(p), profile, 5));
    const got = unpackPass(text);
    expect(got?.p.address).toBe('Минск, Сурганова 1');
    expect(got?.p.lines).toHaveLength(p.lines.length);
    expect(got?.log).toEqual([{ date: '2026-12-05', title: 'Протянуты клеммы' }]);
    expect(got?.master).toEqual({ name: 'ИП Петров Пётр Петрович', phone: '8 (029) 123-45-67', email: 'p@example.by' });
    expect(got?.at).toBe(5);
    const all = JSON.stringify(got);
    for (const secret of ['Иванова', 'OLMP', 'base64', 'MZC-304', 'Сидоров', 'Скрутка']) expect(all).not.toContain(secret);
    expect(got?.p.client).toBe('');
    expect(got?.p.work).toBeUndefined();
    expect(got?.p.opt).toBeUndefined();
  });

  it('расчёт на странице владельца тот же, что у мастера', () => {
    const p = normProject({ ...houseSample(), sample: false }, true) as Project;
    const got = unpackPass(packPass(passPage(p, calcOf(p), profile, 5)));
    const short = (q: Project) => calcOf(q).rows.map(x => [x.l.name, x.r.In, x.r.S, x.r.curve]);
    expect(got && short(got.p)).toEqual(short(p));
    expect(got?.p.acts?.recheck).toBe(p.acts?.recheck);
  });

  it('чужие и испорченные данные не открываются, а длинное обрезается', () => {
    expect(unpackPass('')).toBeNull();
    expect(unpackPass('v1.@@@')).toBeNull();
    expect(unpackPass(packProject(flat()))).toBeNull();
    expect(unpackPass(packEstimate({ p: flat(), prices: {}, labor: {}, company: '', contacts: '', at: 1 }))).toBeNull();
    const p = flat();
    const page = passPage(p, calcOf(p), profile, 5);
    const bad = { ...page, log: [{ date: '2026-12-05', title: 'a'.repeat(5000), text: 7 }, { date: 'x', title: 'b' }, null], master: { name: 'н'.repeat(999), phone: 5 } } as unknown as typeof page;
    const got = unpackPass(packPass(bad));
    expect(got?.log).toHaveLength(1);
    expect(got?.log[0].title.length).toBeLessThanOrEqual(LOG_TEXT_MAX);
    expect(got?.master.name.length).toBeLessThanOrEqual(120);
    expect(got?.master.phone).toBe('');
  });

  it('адрес короткий, читается целиком и не путается с короткой ссылкой на смету', () => {
    const l = newLive();
    const url = passUrl(l, 'https://amplirb.web.app/#work/docs');
    expect(url.length).toBeLessThan(80);
    expect(readPassHash(new URL(url).hash)).toEqual(l);
    for (const h of ['', '#b=', '#b=abc', '#v=' + l.id + '.' + l.key, '#b=' + l.id + '.' + l.key + '.x']) expect(readPassHash(h)).toBeNull();
  });

  it('запись паспорта не читается как смета', async () => {
    const l = newLive();
    const data = await sealLive(l, 'pass', 'текст');
    expect(await openLive(l, 'pass', data)).toBe('текст');
    expect(await openLive(l, 'estimate', data)).toBeNull();
  });

  it('адрес паспорта живёт в проекте, а в ссылку, копию и чужие руки не уходит', () => {
    const pass = { ...newLive(), at: 1000, mark: 'm' };
    const p = flat({ pass, log: [{ id: 'g1', date: '2026-12-05', text: 'Протянуты клеммы' }] });
    expect(normProject(p, true)?.pass).toEqual(pass);
    expect(normProject(p, true)?.log).toHaveLength(1);
    expect(normProject(p)?.pass).toBeUndefined();
    expect(newProject(p, 'Копия').pass).toBeUndefined();
    expect(unpackProject(packProject(p))?.pass).toBeUndefined();
    expect(normProject({ ...p, pass: { ...pass, id: '../x' } }, true)?.pass).toBeUndefined();
  });
});

describe('вызов мастера со страницы паспорта', () => {
  const p = flat();
  const page = passPage(p, calcOf(p), profile, 5);

  it('контакты берутся из реквизитов мастера', () => {
    expect(masterOf(profile)).toEqual({ name: 'ИП Петров Пётр Петрович', phone: '8 (029) 123-45-67', email: 'p@example.by' });
    expect(masterOf(emptyProfile())).toEqual({ name: '', phone: '', email: '' });
  });

  it('текст называет адрес, что случилось, группу и слова владельца', () => {
    expect(callText(page, 'trip', '05 Розетки: кухня', 'После дождя')).toBe('Здравствуйте! Нужен электрик: выключается автомат или УЗО. Группа: 05 Розетки: кухня. После дождя. Адрес: Минск, Сурганова 1. Паспорт щитка от 01.01.1970.');
    expect(callText({ ...page, p: { ...page.p, address: '' }, at: 0 }, 'check', '', '')).toBe('Здравствуйте! Нужен электрик: плановая проверка щитка. Объект: Квартира.');
    expect(CALL_REASONS.map(r => r.id)).toEqual(['trip', 'dead', 'check', 'add', 'other']);
  });

  it('номер в любом белорусском виде открывает звонок, SMS, Viber и Telegram', () => {
    for (const n of ['8 (029) 123-45-67', '+375 29 123 45 67', '375291234567', '80291234567', '291234567']) expect(telUrl(n)).toBe('tel:+375291234567');
    expect(telUrl('+48 600 700 800')).toBe('tel:+48600700800');
    for (const n of ['', 'нет', '123', '+375 (29) доб. 12']) expect(telUrl(n)).toBe('');
    expect(viberChat('80291234567')).toBe('viber://chat?number=%2B375291234567');
    expect(telegramChat('80291234567', 'Привет, мир')).toBe('https://t.me/+375291234567?text=' + encodeURIComponent('Привет, мир'));
    expect(smsUrl('80291234567', 'Привет')).toBe('sms:+375291234567?&body=' + encodeURIComponent('Привет'));
  });

  it('почта мастера открывает письмо, а ошибочный адрес кнопку не даёт', () => {
    expect(mailUrl('p@example.by', 'Привет')).toBe('mailto:p@example.by?subject=' + encodeURIComponent('Вызов электрика') + '&body=' + encodeURIComponent('Привет'));
    expect(mailUrl('p?cc=x@example.by', 'Привет')).not.toContain('?cc');
    for (const m of ['', 'нет', 'a@b']) expect(mailUrl(m, 'Привет')).toBe('');
  });
});

describe('метка изменений паспорта', () => {
  it('меняется от правки щитка, записи и телефона, но не от времени сохранения', () => {
    const p = flat();
    const mark = passMark(p, calcOf(p), profile);
    expect(passMark({ ...p, updated: p.updated + 5000 }, calcOf(p), profile)).toBe(mark);
    expect(passMark({ ...p, client: 'Другой заказчик' }, calcOf(p), profile)).toBe(mark);
    const log = { ...p, log: [{ id: 'g1', date: '2026-12-05', text: 'Осмотр' }] };
    expect(passMark(log, calcOf(log), profile)).not.toBe(mark);
    const more = { ...p, lines: p.lines.slice(1) };
    expect(passMark(more, calcOf(more), profile)).not.toBe(mark);
    expect(passMark(p, calcOf(p), { ...profile, phone: '+375 33 000 00 00' })).not.toBe(mark);
  });
});
