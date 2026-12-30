import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { toolsGo } from './drawer';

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
  await expect(page.getByRole('heading', { name: /^Пояснения заказчику/ })).toBeVisible();
  await open(page, '/#panel/meas');
  await expect(page.getByRole('tab', { name: 'Замеры 1/14' })).toBeVisible();
  await open(page, '/calc/cable.html');
  await expect(page.getByRole('heading', { name: 'Сечение кабеля и автомат по мощности', level: 1 })).toBeVisible();
  await expect(page.getByText(/Автомат C\d+, кабель/).first()).toBeVisible();
});

test('смета собирается в PDF без интернета', async ({ page, context }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); });
  await start(page);
  await context.setOffline(true);
  await open(page, '/#estimate');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Скачать PDF' }).click()]);
  expect(await file.failure()).toBeNull();
  await expect(page.getByText('PDF сохранён в загрузки')).toBeVisible();
});

test('квартира в 3D открывается без интернета', async ({ page, context }) => {
  await start(page);
  await context.setOffline(true);
  await toolsGo(page, /^План квартиры/);
  const d = page.getByRole('dialog', { name: 'План квартиры' });
  await d.getByRole('button', { name: 'Открыть пример плана' }).click();
  await d.getByRole('radio', { name: 'Стены' }).check({ force: true });
  const s = d.getByRole('group', { name: /^План: / });
  await expect(async () => {
    const b = await s.boundingBox();
    if (!b) throw new Error('no plan');
    await s.click({ position: { x: b.width * 305 / 1180, y: b.height * 390 / 900 } });
    await expect(d.getByRole('region', { name: 'Помещения на плане' }).getByRole('listitem')).toHaveCount(1, { timeout: 2000 });
  }).toPass();
  await d.getByRole('radio', { name: '3D' }).check({ force: true });
  await expect(d.getByRole('group', { name: /^Макет квартиры/ })).toBeVisible();
  await expect(d.getByRole('button', { name: /^Войти: / })).toHaveCount(1);
});

test('файлы чтения фото не загружаются заранее', async ({ page }) => {
  const ocr: string[] = [];
  page.context().on('request', r => { if (r.url().includes('/ocr/')) ocr.push(r.url()); });
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  expect(ocr).toEqual([]);
});

const start = async (page: Page): Promise<void> => {
  await page.addInitScript(() => { if (location.protocol !== 'about:') localStorage.setItem('ampli-onboarding-v1', 'done'); });
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
};

const plan = async (page: Page) => {
  await toolsGo(page, /^По фото или описанию/);
  const d = page.getByRole('dialog', { name: 'Черновик по фото или описанию' });
  await expect(d).toBeVisible();
  return d;
};

const drawing = (page: Page): Promise<string> => page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 800;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 1200, 800);
  x.fillStyle = '#000';
  x.font = '48px sans-serif';
  x.fillText('Гостиная', 150, 200);
  x.fillText('Спальня', 750, 200);
  x.fillText('Кухня', 150, 600);
  return c.toDataURL('image/png').split(',')[1];
});

test('без интернета предупреждает только там, где нужна сеть', async ({ page, context }) => {
  await start(page);
  await context.setOffline(true);
  await page.waitForTimeout(2500);
  await expect(page.locator('.need-net:visible')).toHaveCount(0);
  await page.goto('/#shop');
  const note = page.locator('.need-net:visible');
  await expect(note).toContainText('Сайты магазинов не откроются');
  await expect(page.getByRole('button', { name: 'Скопировать заявку' })).toBeEnabled();
  expect((await new AxeBuilder({ page }).include('.sheet:not([hidden])').analyze()).violations.map(v => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await context.setOffline(false);
  await expect(note).toHaveCount(0);
});

test('фото планировки ждёт связи и читается само, когда она появилась', async ({ page, context }) => {
  test.setTimeout(120_000);
  await start(page);
  const buffer = Buffer.from(await drawing(page), 'base64');
  await context.setOffline(true);
  const d = await plan(page);
  await d.locator('.plan-file').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer });
  await expect(d.getByText(/Прочитаем фото, когда появится связь/)).toBeVisible({ timeout: 15_000 });
  await context.setOffline(false);
  await expect(d.getByText('Нашли на фото')).toBeVisible({ timeout: 90_000 });
});

test('загруженное заранее чтение планировок работает без интернета', async ({ page, context }) => {
  test.setTimeout(150_000);
  await start(page);
  const buffer = Buffer.from(await drawing(page), 'base64');
  await page.getByRole('button', { name: /^Мои данные/ }).click();
  const mine = page.getByRole('dialog', { name: 'Мои данные' });
  await mine.getByRole('button', { name: /^Вид и версия/ }).click();
  await mine.getByRole('button', { name: /Загрузить, около/ }).click();
  await expect(mine.getByText(/загружено и работает без интернета/)).toBeVisible({ timeout: 60_000 });
  await context.setOffline(true);
  await page.goto('about:blank');
  await page.goto('/');
  const d = await plan(page);
  await d.locator('.plan-file').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer });
  await expect(d.getByText('Нашли на фото')).toBeVisible({ timeout: 90_000 });
});
