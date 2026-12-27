import { describe, expect, it } from 'vitest';
import { TASK_PLACE, backStep, clampStep, factsFor, newsFor, nextTask, textFor, titleFor } from '../../features/onboarding/model';
import { NEWS } from '../../features/onboarding/news';
import { TASKS } from '../../features/onboarding/tasks';
import { sheetForTask, sheetForTourScene } from '../../app/navigation';
import { sheetTabs } from '../../app/deepLink';
import { APP_SHEET } from '../../app/types';

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const steps = TASKS.flatMap(t => t.steps.map((s, i) => [t.id + ' ' + (i + 1), s] as const));

describe('tour tasks', () => {
  it('follows the work of an electrician from a group to own data', () => {
    expect(TASKS.map(t => [t.id, t.steps.length])).toEqual([['group', 6], ['plan', 10], ['panel', 4], ['estimate', 4], ['work', 6], ['me', 3]]);
  });

  it.each(steps)('says what to press in step %s', (_, s) => {
    expect(s.title.length).toBeLessThanOrEqual(44);
    expect(s.title).not.toMatch(/[.!]$/);
    if (s.act !== 'look') expect(s.title).toMatch(/^(Нажмите|Откройте|Выберите|Впишите|Возьмите|Отправьте|Напечатайте|Проверьте) /);
    if (s.act === 'press') expect(s.title).not.toMatch(/^Проверьте /);
    expect(words(s.text)).toBeLessThanOrEqual(18);
    expect(s.text).toMatch(/\.$/);
  });

  it('keeps printing and links to the person and types only where a sample value is set', () => {
    expect(steps.filter(([, s]) => s.own).map(([id]) => id)).toEqual(['panel 4', 'estimate 4', 'work 6']);
    expect(steps.filter(([, s]) => s.act === 'fill').every(([, s]) => !!s.value)).toBe(true);
    expect(steps.filter(([, s]) => s.at === TASK_PLACE.LIBRARY).some(([, s]) => s.act === 'fill')).toBe(false);
  });

  it('opens existing tabs for every place', () => {
    for (const at of Object.values(TASK_PLACE)) {
      const to = sheetForTask(at);
      if (at === TASK_PLACE.HOME || at === TASK_PLACE.GROUP) expect(to).toBeNull();
      else if (to?.[1]) expect(sheetTabs(to[0]), at).toContain(to[1]);
      else expect(to, at).not.toBeNull();
    }
  });

  it('names the round button of the phone', () => {
    expect(titleFor(TASKS[0].steps[0], true)).toBe('Нажмите «+»');
    expect(titleFor(TASKS[0].steps[0], false)).toBe('Нажмите «Добавить»');
    expect(textFor(TASKS[4].steps[3], true)).toContain('внизу экрана');
    expect(textFor(TASKS[4].steps[3], false)).toBe(TASKS[4].steps[3].text);
  });

  it('goes back over a step that needs an open menu', () => {
    expect(backStep(TASKS[0].steps, 2)).toBe(0);
    expect(backStep(TASKS[0].steps, 3)).toBe(2);
    expect(backStep(TASKS[0].steps, 0)).toBe(0);
  });

  it('suggests the first task that was not done', () => {
    expect(nextTask(TASKS, [])).toBe(0);
    expect(nextTask(TASKS, ['group', 'estimate'])).toBe(1);
    expect(nextTask(TASKS, TASKS.map(t => t.id))).toBe(0);
  });
});

describe('what is new', () => {
  it('goes by the sections of the header with short facts', () => {
    expect(NEWS.map(s => s.id)).toEqual(['groups', 'panel', 'estimate', 'work', 'tools', 'me']);
    expect(NEWS.map(s => sheetForTourScene(s.scene))).toEqual([null, APP_SHEET.PANEL, APP_SHEET.ESTIMATE, APP_SHEET.WORK, null, null]);
    for (const f of NEWS.flatMap(s => s.news)) {
      expect(f.name.length, f.name).toBeLessThanOrEqual(17);
      expect(f.text.length, f.text).toBeLessThanOrEqual(60);
      expect(f.text, f.text).not.toMatch(/\.$/);
    }
  });

  it('names the tools as the tab of the phone does', () => {
    expect(titleFor(NEWS[4], true)).toBe('Ещё');
    expect(titleFor(NEWS[4], false)).toBe('Инструменты');
  });

  it('does not promise an account where there is no sign-in', () => {
    const names = (account: boolean) => newsFor(NEWS, account).flatMap(s => factsFor(s, account)).map(f => f.name);
    expect(names(true)).toEqual(expect.arrayContaining(['Аккаунт', 'Короткая ссылка', 'Паспорт щитка']));
    expect(names(false).filter(n => ['Аккаунт', 'Короткая ссылка', 'Паспорт щитка'].includes(n))).toEqual([]);
    expect(newsFor([{ ...NEWS[0], news: [{ name: 'Аккаунт', text: 'x', account: true }] }], false)).toEqual([]);
  });

  it('clamps any step index', () => {
    expect([-5, 2.7, 999, Number.NaN].map(i => clampStep(NEWS, i))).toEqual([0, 2, NEWS.length - 1, 0]);
    expect(clampStep([], 3)).toBe(0);
  });
});
