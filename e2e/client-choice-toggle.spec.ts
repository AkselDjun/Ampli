import { expect, test } from '@playwright/test';
import { unfold } from './nav';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '18');
  });
  await page.goto('/#estimate');
  await unfold(page, 'Материалы');
});

test('кнопки «по выбору заказчика» появляются в смете только по одной кнопке над спецификацией', async ({ page }) => {
  const spec = page.getByRole('region', { name: 'Спецификация' });
  const chips = spec.getByRole('button', { name: /^По выбору заказчика: / });
  await expect(spec).toBeVisible();
  await expect(chips).toHaveCount(0);

  const start = page.getByRole('button', { name: 'Отметить позиции по выбору заказчика' });
  await start.click();
  await expect(chips.first()).toBeVisible();
  expect(await chips.count()).toBeGreaterThan(3);

  const first = chips.first();
  const name = (await first.getAttribute('aria-label'))!;
  await first.click();
  await expect(spec.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Готово', exact: true }).click();
  await expect(chips).toHaveCount(1);
  await expect(spec.getByRole('button', { name })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Позиции по выбору заказчика: 1' })).toBeVisible();
});
