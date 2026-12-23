import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const back = async (page: Page) => {
  const done = page.getByRole('button', { name: 'Готово', exact: true });
  if (await done.isVisible()) await done.click();
};

const add = async (page: Page, kind: string) => {
  await back(page);
  await page.getByRole('button', { name: 'Добавить группу' }).click();
  await page.getByRole('menuitem', { name: kind }).click();
};

const power = async (page: Page, name: string, watts: string) => {
  await add(page, 'Силовая');
  await page.getByRole('textbox', { name: 'Название группы' }).fill(name);
  await page.getByRole('button', { name: /свой прибор/i }).click();
  await page.getByLabel(/^Мощность/).first().fill(watts);
};

const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`подщиток, тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('баня получает свой щиток, питание от главного и свои листы документов', async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem('ampli-onboarding-v1', 'done');
        localStorage.setItem('ampli-stats', 'no');
      });
      await page.goto('/');
      await add(page, 'Подщиток');
      await page.getByRole('textbox', { name: 'Название подщитка' }).fill('Баня');
      await expect(page.getByText('Добавьте в подщиток группы с приборами')).toBeVisible();
      await power(page, 'Каменка', '6000');
      await power(page, 'Насос', '900');
      await back(page);

      const picker = page.getByRole('group', { name: 'Щитки проекта' });
      await expect(picker.getByRole('button', { name: /^Баня/ })).toHaveAttribute('aria-pressed', 'true');
      expect(await scan(page), 'список').toEqual([]);
      expect(await wide(page)).toBe(0);

      await page.getByRole('button', { name: /^Питание подщитка/ }).click();
      const card = page.getByRole('region', { name: 'Питание подщитка' });
      await expect(card.getByText('в главном щитке')).toBeVisible();
      await expect(card.getByText('предел 2 %')).toBeVisible();
      expect(await scan(page), 'питание').toEqual([]);
      await card.getByRole('tab', { name: 'Щиток' }).click();
      await expect(card.getByRole('checkbox', { name: /^УЗИП тип 2/ })).toBeVisible();
      expect(await scan(page), 'щиток подщитка').toEqual([]);
      expect(await wide(page)).toBe(0);

      await page.goto('/#panel');
      const panel = page.getByRole('dialog', { name: 'Щиток' });
      const sub = panel.getByRole('group', { name: 'Щитки проекта' }).getByRole('button', { name: /^Баня/ });
      await sub.click();
      await expect(sub).toHaveAttribute('aria-pressed', 'true');
      await expect(panel.getByText('Каменка').first()).toBeVisible();
      expect(await scan(page), 'страница «Щиток»').toEqual([]);

      await page.goto('/#work/scheme');
      const work = page.getByRole('dialog', { name: 'Приёмка' });
      await work.getByRole('group', { name: 'Щитки проекта' }).getByRole('button', { name: /^Баня/ }).click();
      await expect(work.getByText('Насос').first()).toBeVisible();
      expect(await wide(page)).toBe(0);
    });
  });
}
