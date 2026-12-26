import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const open = async (page: Page) => {
  await page.addInitScript(() => { localStorage.setItem('ampli-onboarding-v1', 'done'); });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Свет: комнаты/ }).first()).toBeVisible();
};

test('уведомление в «Приёмке» не закрывает нижние вкладки разделов', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'нижние вкладки только на телефоне');
  await open(page);
  const nav = page.getByRole('navigation', { name: 'Разделы' });
  await nav.getByRole('button', { name: /^Приёмка/ }).click();
  await page.getByRole('radio', { name: /^Обход/ }).check({ force: true });
  await page.getByRole('button', { name: /^Все на месте/ }).first().click();
  await expect(page.getByText(/^Отмечено на месте/)).toBeVisible();
  const undo = await page.getByRole('button', { name: 'Отменить', exact: true }).boundingBox();
  const bar = await nav.boundingBox();
  if (!undo || !bar) throw new Error('нет уведомления или вкладок');
  expect(undo.y + undo.height).toBeLessThanOrEqual(bar.y);
});
