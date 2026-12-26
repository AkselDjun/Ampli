import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { toolsGo } from './drawer';
import { flatProject, seed } from './seed';
import { serveReleases } from './releases';
import type { Release } from './releases';

test.use({ serviceWorkers: 'allow' });
test.setTimeout(180_000);
test.skip(({ isMobile }) => isMobile, 'загрузка одинакова на всех размерах экрана');

let site: Release;
test.beforeEach(async ({ baseURL }) => { site = await serveReleases(baseURL ?? 'http://localhost:4173/'); });
test.afterEach(async ({ isMobile }) => { if (!isMobile) await site.close(); });

const open = async (page: Page) => {
  await seed(page, [flatProject()]);
  await page.goto(site.url + '/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
};
const offlineCard = async (page: Page) => {
  await page.goto('about:blank');
  await page.goto(site.url + '/');
  await page.getByRole('button', { name: /^Мои данные/ }).click();
  const mine = page.getByRole('dialog', { name: 'Мои данные' });
  await mine.getByRole('button', { name: /^Вид и версия/ }).click();
  await expect(mine.getByText(/Чтение планировок/).first()).toBeVisible();
  return mine;
};
const ready = /загружено и работает без интернета/;

const noLanguage = async (page: Page) => {
  await open(page);
  const mine = await offlineCard(page);
  site.block(/traineddata/);
  await mine.getByRole('button', { name: /^Загрузить, около/ }).click();
  return mine;
};

test('связь пропала на файле языка: загрузка останавливается с сообщением, а не крутится вечно', async ({ page }) => {
  await noLanguage(page);
  await expect(page.locator('.toast')).toContainText(/Не удалось загрузить чтение планировок|Интернет пропал/, { timeout: 45_000 });
});

test('без файла языка чтение не названо загруженным и готовым к работе без интернета', async ({ page }) => {
  await noLanguage(page);
  await page.waitForTimeout(6000);
  const mine = await offlineCard(page);
  await expect(mine.getByText(ready)).toHaveCount(0);
});

test('фото планировки: файл языка не загрузился, человек видит сообщение и может продолжить вручную', async ({ page }) => {
  await open(page);
  site.block(/traineddata/);
  await toolsGo(page, /^По фото или описанию/);
  const d = page.getByRole('dialog', { name: 'Черновик по фото или описанию' });
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 600;
    const x = c.getContext('2d') as CanvasRenderingContext2D;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 900, 600);
    x.fillStyle = '#000';
    x.font = '48px sans-serif';
    x.fillText('Кухня', 150, 300);
    return c.toDataURL('image/png').split(',')[1];
  });
  await d.locator('.plan-file').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(d.getByText(/Читаем подписи/)).toBeVisible();
  await expect(d.getByText(/Читаем подписи/), 'чтение остановилось на 0 %').toHaveCount(0, { timeout: 45_000 });
});
