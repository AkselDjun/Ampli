import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'Europe/Minsk', viewport: { width: 1366, height: 860 } });

test('резервная копия, сохранённая в 00:30 по Минску, названа сегодняшним днём', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-stats', 'no');
  });
  await page.clock.setFixedTime(new Date('2026-12-25T00:30:00+03:00'));
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  const name = page.getByRole('textbox', { name: 'Название группы' });
  await name.fill('Розетки у окна');
  await name.press('Tab');
  await page.goto('/#projects');
  await page.getByRole('button', { name: /^Проект/ }).first().click();
  await page.getByRole('button', { name: 'Все проекты' }).click();
  const load = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Файл и примеры' }).click();
  await page.getByRole('menuitem', { name: /^Сохранить резервную копию/ }).click();
  expect((await load).suggestedFilename()).toBe('ampli-backup-2026-12-25.json');
});
