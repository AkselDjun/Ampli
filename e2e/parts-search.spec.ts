import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PRICES = [
  'Наименование;Цена',
  'Выключатель автоматический IEK ВА 47-29 1Р 10А (С) 4.5кА / MVA20-1-010-C;6,70',
  'Выключатель автоматический EKF ВА 47-63 1P 10А (C) 6kA PROxima / mcb4763-6-1-10C-pro;8,20',
  'Выключатель автоматический IEK ВА 47-29 1Р 16А (С) 4.5кА / MVA20-1-016-C;6,90',
  'Кабель ВВГнг(А)-LS 3х2,5;5,40',
  'Кабель ВВГнг(А)-LS 3х1,5;3,90',
  'Наконечник НШВИ 2,5-8 (100шт);12',
  'Колодка нулевая латунь;7'
].join('\n');

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe('поиск материалов, тема ' + colorScheme, () => {
    test.use({ colorScheme });

    test('находит цены по названиям из магазинов и даёт выбрать позицию вручную', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
      await page.goto('/#shop');
      const d = page.getByRole('dialog', { name: 'Где купить' });
      await expect(d.getByRole('region', { name: 'Кабель и провод' })).toBeVisible();
      await d.getByRole('combobox', { name: 'Производитель' }).selectOption('IEK');
      await expect(d.getByRole('link', { name: /^Найти «Вводной автомат/ })).toHaveAttribute('href', /IEK/);
      await expect(d.getByRole('link', { name: /^Найти «ВВГнг/ }).first()).not.toHaveAttribute('href', /IEK/);

      await d.getByRole('tab', { name: 'Прайсы' }).click();
      await d.getByLabel('Файл прайса').setInputFiles({ name: 'опт.csv', mimeType: 'text/csv', buffer: Buffer.from(PRICES) });
      const tips = d.getByRole('listitem').filter({ hasText: 'Наконечник НШВИ 2,5 мм²' });
      await expect(tips).toContainText('0,12 BYN');
      await expect(tips).toContainText('в прайсе 12,00 BYN за 100 шт');

      const bus = d.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Уточнить поиск «Шина N (нулевая)»' }) });
      await bus.getByRole('button', { name: /^Уточнить/ }).click();
      await bus.getByLabel('Что искать').fill('колодка нулевая');
      await expect(bus.getByRole('link', { name: '21vek' })).toBeVisible();
      await bus.getByRole('button', { name: 'Выбрать: Колодка нулевая латунь' }).click();
      await expect(bus.locator('.shop-offer')).toContainText('7,00 BYN');

      const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]:not([hidden])').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      if (process.env.SHOTS) {
        await d.locator('.shop-top').scrollIntoViewIfNeeded();
        await page.screenshot({ path: process.env.SHOTS + '/top-' + colorScheme + '-' + test.info().project.name + '.png' });
        await bus.scrollIntoViewIfNeeded();
        await page.screenshot({ path: process.env.SHOTS + '/row-' + colorScheme + '-' + test.info().project.name + '.png' });
      }

      await page.reload();
      await expect(bus.locator('.shop-offer')).toContainText('7,00 BYN');
    });
  });
}
