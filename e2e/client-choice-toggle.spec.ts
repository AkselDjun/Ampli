import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '9');
    for (const c of ['calc', 'build', 'docs']) localStorage.setItem('ampli-chapter-hint-' + c, '1');
  });
  await page.goto('/#report/estimate');
});

test('кнопки «по выбору клиента» появляются в смете только по одной кнопке над спецификацией', async ({ page }) => {
  const spec = page.getByRole('region', { name: 'Спецификация' });
  const chips = spec.getByRole('button', { name: /^По выбору клиента: / });
  await expect(spec).toBeVisible();
  await expect(chips).toHaveCount(0);

  const start = page.getByRole('button', { name: 'Отметить позиции по выбору клиента' });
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
  await expect(page.getByRole('button', { name: 'Позиции по выбору клиента: 1' })).toBeVisible();
});
