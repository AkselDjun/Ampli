import { describe, expect, it } from 'vitest';
import { newProject, normProject } from '../../core/project';
import { blank } from '../../core/templates';
import { nudgeText, waitInfo, waitLabel } from '../../core/nudge';
import { projNext, projSummary } from '../../core/projlist';
import type { Project } from '../../core/types';

const DAY = 86_400_000;
const now = new Date(2026, 11, 23, 12).getTime();
const sentAgo = (days: number, over: Partial<Project> = {}): Project => ({ ...newProject(blank(), 'Квартира'), stage: 1, sent: { at: now - days * DAY, lines: [], total: 1200 }, ...over });

describe('смета без ответа', () => {
  it('считает календарные дни с отправки сметы', () => {
    expect(waitInfo(sentAgo(5), now)).toEqual({ days: 5, due: true });
    expect(waitInfo(sentAgo(0), now)).toEqual({ days: 0, due: false });
    expect(waitInfo(sentAgo(2), now)?.due).toBe(false);
    expect(waitInfo(sentAgo(3), now)?.due).toBe(true);
  });

  it('молчит на других этапах, в примере, в архиве и без даты отправки', () => {
    expect(waitInfo(sentAgo(5, { stage: 2 }), now)).toBeNull();
    expect(waitInfo(sentAgo(5, { sample: true }), now)).toBeNull();
    expect(waitInfo(sentAgo(5, { archived: now }), now)).toBeNull();
    expect(waitInfo(sentAgo(5, { sent: undefined }), now)).toBeNull();
    expect(waitInfo(sentAgo(5, { sent: { at: 0, lines: [] } }), now)).toBeNull();
  });

  it('не ждёт ответа, когда заказчик уже согласовал эту смету', () => {
    const deal = { tier: 'base' as const, drop: [], total: 1200, at: now - DAY };
    expect(waitInfo(sentAgo(5, { deal }), now)).toBeNull();
    expect(waitInfo(sentAgo(5, { deal: { ...deal, at: now - 9 * DAY } }), now)?.days).toBe(5);
  });

  it('после напоминания снова зовёт через неделю', () => {
    expect(waitInfo(sentAgo(9, { nudged: now - 2 * DAY }), now)).toEqual({ days: 9, due: false, nudged: 2 });
    expect(waitInfo(sentAgo(15, { nudged: now - 7 * DAY }), now)).toEqual({ days: 15, due: true, nudged: 7 });
  });

  it('забывает напоминание о прежней смете', () => {
    expect(waitInfo(sentAgo(4, { nudged: now - 6 * DAY }), now)).toEqual({ days: 4, due: true });
  });

  it('подписывает ожидание числом дней', () => {
    expect(waitLabel({ days: 0, due: false })).toBe('Ждём ответа заказчика');
    expect(waitLabel({ days: 1, due: false })).toBe('Смета без ответа 1 день');
    expect(waitLabel({ days: 5, due: true })).toBe('Смета без ответа 5 дней');
    expect(waitLabel({ days: 9, due: false, nudged: 0 })).toBe('Смета без ответа 9 дней, напомнили сегодня');
    expect(waitLabel({ days: 9, due: false, nudged: 2 })).toBe('Смета без ответа 9 дней, напомнили 2 дня назад');
  });

  it('собирает текст напоминания из данных объекта', () => {
    const p = sentAgo(5, { client: 'Анна', address: 'Минск, Сурганова 1', author: 'Сергей' });
    expect(nudgeText(p)).toBe('Здравствуйте, Анна! Напоминаю о смете на электромонтаж по адресу Минск, Сурганова 1 от 18.12.2026. Если есть вопросы или нужно что-то изменить, напишите. Согласовать смету можно по ссылке из прошлого сообщения. Сергей');
    expect(nudgeText(p, 'https://a.b/#v=1')).toContain('Смета и согласование по ссылке: https://a.b/#v=1');
    expect(nudgeText(sentAgo(1))).toMatch(/^Здравствуйте! Напоминаю о смете на электромонтаж от /);
  });

  it('виден в списке проектов и в сводке', () => {
    expect(projNext(sentAgo(5), now)).toEqual({ text: 'Смета без ответа 5 дней', tone: 'warn' });
    expect(projNext(sentAgo(1), now)).toEqual({ text: 'Смета без ответа 1 день', tone: '' });
    expect(projSummary([sentAgo(5), sentAgo(1)], now).waiting).toMatchObject({ n: 2, late: 1 });
  });

  it('отметка о напоминании переживает сохранение', () => {
    expect(normProject({ ...sentAgo(5), nudged: now }, true)?.nudged).toBe(now);
    expect(normProject({ ...sentAgo(5), nudged: 'x' }, true)).not.toHaveProperty('nudged');
  });
});
