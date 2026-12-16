import { describe, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Photo, Project } from '../../core/types';
import { backupWhen, dataStats } from '../../core/exchange';

const now = new Date(2026, 11, 16, 12, 0).getTime();
const day = 86400000;
const photo = (id: string): Photo => ({ id, at: now, tag: 'before', line: '', note: '' });

const make = (name: string, extra: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, name), ...extra });

describe('dataStats', () => {
  it('считает свои проекты и фото без примеров', () => {
    const list = [
      make('А', { photos: [photo('1'), photo('2')], updated: now - day }),
      make('Б', { photos: [photo('3')], updated: now - 2 * day }),
      { ...newProject({ ...sample(), sample: true }, 'Пример'), photos: [photo('4')] }
    ];
    const s = dataStats(list, 0, now);
    expect(s.projects).toBe(2);
    expect(s.photos).toBe(3);
  });

  it('без копии просит сохранить её, если есть свои проекты', () => {
    expect(dataStats([make('А')], 0, now)).toMatchObject({ days: null, due: true });
    expect(dataStats([{ ...newProject({ ...sample(), sample: true }, 'Пример') }], 0, now)).toMatchObject({ projects: 0, due: false });
  });

  it('копия старше недели с изменёнными после неё проектами требует сохранения', () => {
    const list = [make('А', { updated: now - day }), make('Б', { updated: now - 20 * day }), make('В', { updated: now - 2 * day })];
    const s = dataStats(list, now - 9 * day, now);
    expect(s).toMatchObject({ days: 9, changed: 2, due: true });
  });

  it('свежая копия или копия без изменений после неё не требует сохранения', () => {
    expect(dataStats([make('А', { updated: now - day })], now - 3 * day, now)).toMatchObject({ days: 3, changed: 1, due: false });
    expect(dataStats([make('А', { updated: now - 30 * day })], now - 10 * day, now)).toMatchObject({ days: 10, changed: 0, due: false });
  });
});

describe('backupWhen', () => {
  it('называет давность копии словами', () => {
    expect(backupWhen(null)).toBe('ещё не сохранялась');
    expect(backupWhen(0)).toBe('сегодня');
    expect(backupWhen(1)).toBe('вчера');
    expect(backupWhen(2)).toBe('2 дня назад');
    expect(backupWhen(9)).toBe('9 дней назад');
    expect(backupWhen(21)).toBe('21 день назад');
  });
});
