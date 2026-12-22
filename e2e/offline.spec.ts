import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

const open = async (page: Page, path: string): Promise<void> => {
  await page.goto('about:blank');
  await page.goto(path);
};

test('открывает разделы и калькуляторы без интернета и сохраняет правки', async ({ page, context }) => {
  await page.addInitScript(() => { if (location.protocol !== 'about:') localStorage.setItem('ampli-onboarding-v1', 'done'); });
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await open(page, '/#panel/meas');
  await page.locator('.pm').last().getByLabel(/Петля фаза-нуль, Ом$/).fill('0,6');
  await expect(page.getByRole('tab', { name: 'Замеры 1/14' })).toBeVisible();
  await page.waitForTimeout(800);
  await open(page, '/#estimate');
  await expect(page.getByRole('region', { name: 'Пояснения заказчику' })).toBeVisible();
  await open(page, '/#panel/meas');
  await expect(page.getByRole('tab', { name: 'Замеры 1/14' })).toBeVisible();
  await open(page, '/calc/cable.html');
  await expect(page.getByRole('heading', { name: 'Сечение кабеля и автомат по мощности', level: 1 })).toBeVisible();
  await expect(page.getByText(/Автомат C\d+, кабель/).first()).toBeVisible();
});

test('файлы чтения фото не загружаются заранее', async ({ page }) => {
  const ocr: string[] = [];
  page.context().on('request', r => { if (r.url().includes('/ocr/')) ocr.push(r.url()); });
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  expect(ocr).toEqual([]);
});
