import { readFileSync } from 'node:fs';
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

    test('подбирает лучшие цены магазинов и считает покупку в одном месте', async ({ page }) => {
      const at = new Date().toISOString().slice(0, 10);
      const shops = process.env.PRICES ? JSON.parse(readFileSync(process.env.PRICES, 'utf8')) : { v: 1, shops: [
        { id: 'wsd', at, goods: [['Кабель ВВГнг(А)-LS 3x2,5', 4.9, '/k1'], ['Кабель ВВГнг(А)-LS 3x1,5', 3.2, '/k2'], ['Выключатель автоматический ВА47-29 1Р 16А хар.C 4,5 кА', 7, '/a1']] },
        { id: 'ankron', at, goods: [['Выключатель автоматический 1п C 16А 4.5кА DEKraft', 5, '/a2'], ['Наконечник НШВИ 2,5-8 синий (100шт)', 2.4, '/n']] },
        { id: 'setlight', at, goods: [['ВВГнг-LS 3х2,5', 4.1, '/s1']] }
      ] };
      await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
      await page.route('**/prices/shops.json', route => route.fulfill({ json: shops }));
      await page.goto('/#shop');
      const d = page.getByRole('dialog', { name: 'Где купить' });
      const plans = d.getByRole('group', { name: 'Как покупать' });
      await expect(plans.getByRole('button')).toHaveCount(3);
      const open = d.getByRole('link', { name: /^Открыть «/ });
      await expect(open.first()).toHaveAttribute('href', /^https:\/\//);
      if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/plans-' + colorScheme + '-' + test.info().project.name + '.png' });
      await plans.getByRole('button', { name: /В одном магазине/ }).click();
      await expect(plans.getByRole('button', { name: /В одном магазине/ })).toHaveAttribute('aria-pressed', 'true');
      const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]:not([hidden])').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });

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
      await expect(tips).toContainText('упаковка 100 шт за 12,00 BYN');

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
        await d.locator('.shop-set').scrollIntoViewIfNeeded();
        await page.screenshot({ path: process.env.SHOTS + '/top-' + colorScheme + '-' + test.info().project.name + '.png' });
        await bus.scrollIntoViewIfNeeded();
        await page.screenshot({ path: process.env.SHOTS + '/row-' + colorScheme + '-' + test.info().project.name + '.png' });
      }

      await page.reload();
      await expect(bus.locator('.shop-offer')).toContainText('7,00 BYN');
    });
  });
}

test('список покупок ищется по сечению и сужается до раздела', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/#shop');
  const d = page.getByRole('dialog', { name: 'Где купить' });
  const items = d.locator('.shop-i');
  await expect(items.first()).toBeVisible();
  const all = await items.count();
  await d.getByRole('searchbox', { name: 'Найти позицию' }).fill('3x2,5');
  await expect(items.first()).toContainText('3×2,5');
  expect(await items.count()).toBeLessThan(all);
  await d.getByRole('searchbox', { name: 'Найти позицию' }).fill('насос');
  await d.getByRole('button', { name: 'Показать все' }).click();
  await expect(items).toHaveCount(all);
  await d.getByRole('combobox', { name: 'Раздел списка' }).selectOption('Кабель и провод');
  await expect(d.getByRole('region')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
