import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { toolsGo } from './drawer';
import { go } from './nav';

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`accessibility in ${scheme} theme`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
      await page.goto('/');
      await expect(page.locator('.rows .row').first()).toBeVisible();
    });

    test('main screen', async ({ page }) => {
      expect(await scan(page)).toEqual([]);
    });

    test('group editor', async ({ page }) => {
      await page.locator('.rows .row').first().click();
      await expect(page.locator('[aria-label="Редактор группы"]')).toBeVisible();
      expect(await scan(page)).toEqual([]);
    });

    test('estimate and acceptance calculation tabs', async ({ page }) => {
      await go(page, 'Смета: работы и материалы');
      await expect(page.getByRole('dialog', { name: 'Смета' })).toBeVisible();
      expect(await scan(page), 'Смета').toEqual([]);
      await go(page, 'Расчёт групп и основания');
      const sheet = page.getByRole('dialog', { name: 'Приёмка' });
      for (const t of ['Расчёт', 'Схема А3']) {
        await sheet.getByRole('tab', { name: t }).click();
        expect(await scan(page), t).toEqual([]);
      }
    });

    test('measurements on the panel', async ({ page }) => {
      await go(page, 'Замеры на щитке');
      const sheet = page.getByRole('dialog', { name: 'Щиток' });
      await expect(sheet.locator('.pmb-box')).toBeVisible();
      await sheet.locator('summary', { hasText: 'Результаты списком' }).click();
      expect(await scan(page)).toEqual([]);
    });

    test('network settings and my data', async ({ page }) => {
      await go(page, 'Параметры сети');
      await expect(page.getByRole('region', { name: 'Параметры сети' })).toBeVisible();
      expect(await scan(page), 'net').toEqual([]);
      for (const t of ['Щиток', 'Проводка групп']) {
        await page.getByRole('tab', { name: t, exact: true }).click();
        expect(await scan(page), 'net ' + t).toEqual([]);
      }
      await page.keyboard.press('Escape');
      await go(page, 'Мои данные');
      const my = page.getByRole('dialog', { name: 'Мои данные' });
      await my.getByRole('button', { name: /^Вид и версия/ }).click();
      await expect(my.getByRole('radio', { name: 'Тёмная' })).toBeVisible();
      expect(await scan(page), 'lib').toEqual([]);
    });

    test('training with highlighted buttons', async ({ page }) => {
      test.setTimeout(90000);
      await toolsGo(page, 'Обучение');
      const tour = page.locator('.tour [role="dialog"]');
      await expect(tour).toHaveAccessibleName('Что показать?');
      expect(await scan(page), 'menu').toEqual([]);
      for (const [task, count] of [['Посчитать группу', 6], ['Отправить смету', 4]] as const) {
        await tour.getByRole('button', { name: new RegExp(task) }).click();
        for (let i = 1; i <= count; i++) {
          await expect(tour).toContainText(i + ' из ' + count);
          await expect(page.locator('.tour-spot')).toBeVisible();
          expect(await scan(page), task + ' ' + i).toEqual([]);
          await tour.getByRole('button', { name: /^(Дальше|Готово)$/ }).click();
        }
        await expect(tour).toHaveAccessibleName('Готово. Что дальше?');
      }
      await tour.getByRole('button', { name: 'Создать свой проект' }).click();
      await expect(tour).toHaveCount(0);
    });
  });
}
