import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { go } from './nav';

const SHOTS = process.env.DATE_SHOTS;

const scan = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` }); };
const day = (n: number) => { const d = new Date(Date.UTC(2026, 11, 29 + n)); return d.toISOString().slice(0, 10); };

const open = async (page: Page): Promise<Locator> => {
  await page.clock.setFixedTime(new Date('2026-12-29T09:00:00Z'));
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '18');
  });
  await page.goto('/');
  await go(page, 'Проекты');
  const hub = page.getByRole('dialog', { name: 'Проекты' });
  await page.getByRole('button', { name: 'Действия: Пример: двухкомнатная квартира', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Копировать проект' }).click();
  await expect(hub.getByRole('radio', { name: 'Сроки' })).toBeAttached();
  return hub;
};
const add = async (page: Page, hub: Locator, o: { kind?: string; name?: string; at: number; time?: string; note?: string }) => {
  await hub.getByRole('button', { name: 'Добавить дату' }).first().click();
  const d = page.getByRole('dialog', { name: 'Добавить дату' });
  if (o.kind) await d.getByLabel('Что').selectOption({ label: o.kind });
  if (o.name) await d.getByLabel('Название').fill(o.name);
  await d.getByLabel('День').fill(day(o.at));
  if (o.time) await d.getByLabel('Время').fill(o.time);
  if (o.note) await d.getByLabel('Примечание').fill(o.note);
  return d;
};

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce', timezoneId: 'Europe/Minsk' });

    test('даты объекта видны в «Сроках», отмечаются и переживают перезагрузку', async ({ page }) => {
      const hub = await open(page);
      await hub.getByRole('radio', { name: 'Сроки' }).click();
      await expect(hub.getByRole('heading', { name: 'Дат пока нет' })).toBeVisible();
      await shot(page, scheme + '-1-empty');
      expect(await scan(page)).toEqual([]);

      const d = await add(page, hub, { kind: 'Своё напоминание', name: 'Привезти щит', at: -1, note: 'Домофон 12' });
      await shot(page, scheme + '-2-form');
      expect(await scan(page)).toEqual([]);
      await d.getByRole('button', { name: 'Добавить', exact: true }).click();
      await expect(hub.getByRole('region', { name: 'Просрочено' })).toContainText('Вчера');
      await (await add(page, hub, { at: 0, time: '15:30' })).getByRole('button', { name: 'Добавить', exact: true }).click();
      await (await add(page, hub, { kind: 'Черновые работы', at: 3 })).getByRole('button', { name: 'Добавить', exact: true }).click();
      await (await add(page, hub, { kind: 'Сдача', at: 20 })).getByRole('button', { name: 'Добавить', exact: true }).click();
      await expect(hub.getByRole('region', { name: 'Сегодня' })).toContainText('Сегодня, 15:30');
      await expect(hub.getByRole('region', { name: 'Ближайшие 7 дней' })).toContainText('Черновые работы');
      await expect(hub.getByRole('region', { name: 'Позже' })).toContainText('Сдача');
      await expect(hub.getByText('Просрочено: 1')).toBeVisible();
      await page.getByRole('button', { name: 'Закрыть уведомление' }).click();
      await shot(page, scheme + '-3-dates');
      expect(await scan(page)).toEqual([]);
      expect(await wide(page)).toBeLessThanOrEqual(0);

      await hub.getByRole('checkbox', { name: /^Выполнено: Привезти щит/ }).click();
      await expect(hub.getByText('Просрочено: 1')).toHaveCount(0);
      await page.getByRole('button', { name: 'Вернуть' }).click();
      await expect(hub.getByText('Просрочено: 1')).toBeVisible();

      await hub.getByRole('button', { name: /^Замер, .*открыть карточку/ }).click();
      const box = page.getByRole('region', { name: 'Даты' });
      await expect(box.getByRole('listitem')).toHaveCount(4);
      await box.scrollIntoViewIfNeeded();
      await shot(page, scheme + '-4-card');
      expect(await scan(page)).toEqual([]);
      expect(await wide(page)).toBeLessThanOrEqual(0);

      await page.waitForTimeout(900);
      await page.reload();
      await go(page, 'Проекты');
      await expect(hub.getByText('Просрочено: 1')).toBeVisible();
    });
  });
}

for (const [zone, utc] of [['Europe/Minsk', '20261230T060000Z'], ['America/New_York', '20261230T140000Z']] as const) {
  test.describe(zone, () => {
    test.use({ timezoneId: zone });

    test('день в файле календаря не сдвигается', async ({ page }) => {
      const hub = await open(page);
      await hub.getByRole('radio', { name: 'Сроки' }).click();
      await (await add(page, hub, { at: 1 })).getByRole('button', { name: 'Добавить', exact: true }).click();
      await (await add(page, hub, { kind: 'Сдача', at: 1, time: '09:00' })).getByRole('button', { name: 'Добавить', exact: true }).click();
      const file = async (name: RegExp) => {
        const [f] = await Promise.all([page.waitForEvent('download'), hub.getByRole('button', { name }).click()]);
        expect(f.suggestedFilename()).toMatch(/-daty\.ics$/);
        return readFile(await f.path(), 'utf8');
      };
      expect(await file(/^В календарь: Замер, /)).toContain('DTSTART;VALUE=DATE:20261230\r\n');
      expect(await file(/^В календарь: Сдача, /)).toContain('DTSTART:' + utc);
    });
  });
}
