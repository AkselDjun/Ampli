import { expect, test } from '@playwright/test';

test('стрелки листают шаги сборки и после нажатия «Следующий шаг»', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-stats', 'no');
    localStorage.setItem('ampli-section-hint-steps', '1');
  });
  await page.goto('/#panel/steps');
  const panel = page.getByRole('dialog', { name: 'Щиток' }).getByRole('tabpanel', { name: 'Сборка' });
  const step = panel.getByText(/^Шаг \d+ из \d+$/);
  await expect(step).toHaveText(/^Шаг 1 из/);
  await panel.getByRole('region', { name: /^Схема щитка/ }).press('ArrowRight');
  await expect(step).toHaveText(/^Шаг 2 из/);
  await panel.getByRole('button', { name: 'Следующий шаг' }).click();
  await expect(step).toHaveText(/^Шаг 3 из/);
  await page.keyboard.press('ArrowRight');
  await expect(step).toHaveText(/^Шаг 4 из/);
});
