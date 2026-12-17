import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ONBOARDING_STEPS } from '../src/features/onboarding/steps';

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const palette = async (page: Page, text: string) => {
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill(text);
  await page.keyboard.press('Enter');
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
      await palette(page, 'Смета: работы и материалы');
      await expect(page.getByRole('dialog', { name: 'Смета' })).toBeVisible();
      expect(await scan(page), 'Смета').toEqual([]);
      await palette(page, 'Расчёт групп и основания');
      const sheet = page.getByRole('dialog', { name: 'Приёмка' });
      for (const t of ['Расчёт', 'Схема А3']) {
        await sheet.getByRole('tab', { name: t }).click();
        expect(await scan(page), t).toEqual([]);
      }
    });

    test('measurements on the panel', async ({ page }) => {
      await palette(page, 'Замеры на щитке');
      const sheet = page.getByRole('dialog', { name: 'Щиток' });
      await expect(sheet.locator('.pmb-box')).toBeVisible();
      await sheet.locator('summary', { hasText: 'Результаты списком' }).click();
      expect(await scan(page)).toEqual([]);
    });

    test('network settings and my data', async ({ page }) => {
      await palette(page, 'Параметры сети');
      await expect(page.getByRole('dialog', { name: 'Параметры сети' })).toBeVisible();
      expect(await scan(page), 'net').toEqual([]);
      await page.keyboard.press('Escape');
      await palette(page, 'Мои данные');
      const my = page.getByRole('dialog', { name: 'Мои данные' });
      await my.getByRole('button', { name: /^Тема и версия/ }).click();
      await expect(my.getByRole('radio', { name: 'Тёмная' })).toBeVisible();
      expect(await scan(page), 'lib').toEqual([]);
    });

    test('guided onboarding from welcome to finish', async ({ page }) => {
      test.setTimeout(90000);
      await page.getByRole('button', { name: 'Настройки и обучение' }).click();
      await page.getByRole('menuitem', { name: /^Обучение/ }).click();
      const tour = page.locator('.tour [role="dialog"]');
      await expect(tour).toHaveAccessibleName('Добро пожаловать в Ampli');
      expect(await scan(page), 'welcome').toEqual([]);
      await tour.getByRole('button', { name: /^Начать ·/ }).click();
      await expect(page.locator('.tour-spot')).toBeVisible();
      expect(await scan(page), 'summary').toEqual([]);
      for (const s of ONBOARDING_STEPS.slice(1)) {
        await tour.getByRole('button', { name: 'Далее' }).click();
        await expect(tour).toHaveAccessibleName(s.title);
        if (s.fresh) {
          await expect(page.locator('.tour-spot')).toBeVisible();
          expect(await scan(page), s.id).toEqual([]);
        }
      }
      await tour.getByRole('button', { name: 'Завершить' }).click();
      await expect(tour).toHaveAccessibleName('Готово, основное вы знаете');
      expect(await scan(page), 'finish').toEqual([]);
    });
  });
}
