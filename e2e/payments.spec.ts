import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { unfold } from './nav';
import { sendAs } from './send';

const SHOTS = process.env.PAY_SHOTS;

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};
const plain = async (page: Page, sel: string) => (await page.locator(sel).first().innerText()).replace(/[\u00a0\u202f]/g, ' ');
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
};

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('электрик составляет график, записывает аванс, а заказчик видит тот же остаток', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.addInitScript(() => {
        localStorage.setItem('ampli-onboarding-v1', 'done');
        localStorage.setItem('ampli-section-hint-estimate', '1');
        Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      });
      await page.goto('/#estimate');
      const r = page.getByRole('dialog', { name: 'Смета' });
      await r.getByRole('button', { name: 'Показать ориентировочные цены' }).click();
      await unfold(page, 'Оплата');
      const card = r.getByRole('region', { name: 'Оплата' });
      await card.scrollIntoViewIfNeeded();
      await shot(page, scheme + '-1-empty');
      await card.getByRole('button', { name: 'Составить график' }).click();
      const plan = page.getByRole('dialog', { name: 'График оплаты' });
      await expect(plan.getByRole('listitem')).toHaveCount(3);
      const share = plan.getByRole('textbox', { name: 'Доля, %' });
      await share.nth(1).fill('50');
      await expect(plan.getByRole('status').filter({ hasText: 'Части дают' })).toContainText('это больше на 10 %');
      await shot(page, scheme + '-2-plan');
      expect(await scan(page)).toEqual([]);
      await plan.getByRole('button', { name: 'Убавить у последней' }).click();
      await expect(share.nth(2)).toHaveValue('20');
      await plan.getByRole('button', { name: 'Готово' }).click();
      await card.getByRole('button', { name: 'Записать платёж' }).click();
      const got = page.getByRole('dialog', { name: 'Записать платёж' });
      await expect(got.getByRole('textbox', { name: 'Сумма' })).not.toHaveValue('');
      await got.getByRole('textbox', { name: 'Примечание' }).fill('на карту');
      await shot(page, scheme + '-3-form');
      expect(await scan(page)).toEqual([]);
      await got.getByRole('button', { name: 'Записать' }).click();
      await expect(page.getByText(/Платёж записан\. Осталось/)).toBeVisible();
      await expect(card.getByRole('list', { name: 'Платежи' })).toContainText('на карту');
      const left = await plain(page, '.pay-big');
      expect(left).toContain('Осталось');
      await card.scrollIntoViewIfNeeded();
      await shot(page, scheme + '-4-card');
      expect(await wide(page)).toBeLessThanOrEqual(0);
      expect(await scan(page)).toEqual([]);

      await card.getByRole('button', { name: /^Удалить: платёж/ }).click();
      await expect(card.getByRole('list', { name: 'Платежи' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Вернуть' }).click();
      expect(await plain(page, '.pay-big')).toBe(left);

      await page.waitForTimeout(600);
      await page.reload();
      await unfold(page, 'Оплата');
      expect(await plain(page, '.pay-big')).toBe(left);

      await sendAs(page, r, 'Скопировать ссылку');
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('#e=');
      await page.goto(await page.evaluate(() => navigator.clipboard.readText()));
      await page.getByRole('tab', { name: 'Оплата' }).click();
      expect(await plain(page, '.pay-big')).toBe(left);
      await expect(page.getByRole('main')).not.toContainText('на карту');
      await shot(page, scheme + '-5-client');
      expect(await wide(page)).toBeLessThanOrEqual(0);
      expect(await scan(page)).toEqual([]);
    });
  });
}
