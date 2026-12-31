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

test('уведомление не закрывает вкладки страницы, и по ним можно нажать', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'на компьютере уведомление стоит внизу');
  await open(page);
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: /^Приёмка/ }).click();
  await page.getByRole('radio', { name: /^Обход/ }).check({ force: true });
  await page.getByRole('button', { name: /^Все на месте/ }).first().click();
  await expect(page.getByText(/^Отмечено на месте/)).toBeVisible();
  const toast = await page.locator('.toast').boundingBox();
  const tabs = await page.getByRole('dialog', { name: 'Приёмка' }).getByRole('tablist').boundingBox();
  if (!toast || !tabs) throw new Error('нет уведомления или вкладок страницы');
  expect(toast.y).toBeGreaterThanOrEqual(tabs.y + tabs.height);
  await page.getByRole('tab', { name: /^Документы/ }).click({ timeout: 2000 });
  await expect(page.getByRole('tab', { name: /^Документы/ })).toHaveAttribute('aria-selected', 'true');
});
