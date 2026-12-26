import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { editorTab } from './editor';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '10');
  });
});

const wall = async (page: Page, color: string) => {
  const data = await page.evaluate(c => {
    const el = document.createElement('canvas');
    el.width = 64;
    el.height = 48;
    const g = el.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = c;
    g.fillRect(0, 0, 64, 48);
    return el.toDataURL('image/png').split(',')[1];
  }, color);
  return { name: color + '.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
};

const group = async (page: Page, n: number) => {
  await expect(page.locator('.save-indicator')).toContainText('Сохранено');
  await page.locator('.rows .row').nth(n).click();
  await editorTab(page, 'Замеры');
};

const seen = (page: Page) => page.locator('.photo-list img').first().evaluate(async el => {
  const img = el as HTMLImageElement;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(img, 0, 0, 1, 1);
  const [r, , b] = g.getImageData(0, 0, 1, 1).data;
  return r > b ? 'красная стена' : 'синяя стена';
});

test('фото, добавленное на другой день, не заменяет прежнее', async ({ page }) => {
  await page.goto('/');
  await group(page, 0);
  await page.getByRole('textbox', { name: 'Название группы' }).fill('Свет в зале');
  await page.waitForTimeout(700);
  await page.reload();
  await group(page, 0);
  await page.getByTestId('photo-input-line').setInputFiles(await wall(page, 'red'));
  await expect(page.locator('.photo-list img')).toHaveCount(1);
  expect(await seen(page)).toBe('красная стена');
  await page.waitForTimeout(700);
  await page.reload();
  await group(page, 1);
  await page.getByTestId('photo-input-line').setInputFiles(await wall(page, 'blue'));
  await expect(page.locator('.photo-list img')).toHaveCount(1);
  await page.waitForTimeout(700);
  await page.reload();
  await group(page, 0);
  await expect(page.locator('.photo-list img')).toHaveCount(1);
  expect(await seen(page)).toBe('красная стена');
});
