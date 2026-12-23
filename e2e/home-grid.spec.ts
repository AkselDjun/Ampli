import { expect, test, type Locator, type Page } from '@playwright/test';

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, 'колонки главной только на компьютере');
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('нет размеров');
  return b;
};

const open = async (page: Page, width: number, height: number) => {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Группа \d+/ }).nth(8)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Сводка проекта' })).toBeVisible();
};

for (const [width, height] of [[1200, 760], [1280, 800], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]]) {
  test(`главная ${width}×${height}: сводка стоит по линиям колонок, щиток и «Что сделать» видны без прокрутки`, async ({ page }) => {
    await open(page, width, height);
    const list = await box(page.getByRole('region', { name: 'Группы линий' }));
    const ed = await box(page.getByRole('region', { name: 'Редактор группы' }));
    const res = page.getByRole('complementary', { name: 'Итоги расчёта' });
    const side = await box(res);
    const cells = page.getByRole('region', { name: 'Сводка проекта' }).locator('.ks-c');
    await expect(cells).toHaveCount(4);

    expect(ed.x).toBeGreaterThanOrEqual(list.x + list.width);
    expect(side.x).toBeGreaterThanOrEqual(ed.x + ed.width);
    expect(Math.abs((await box(cells.nth(1))).x - ed.x)).toBeLessThanOrEqual(2);
    expect(Math.abs((await box(cells.nth(3))).x - side.x)).toBeLessThanOrEqual(2);
    await expect(res.getByRole('heading', { name: 'Щиток' })).toBeInViewport();
    await expect(res.getByRole('heading', { name: 'Что сделать' })).toBeInViewport();

    const cut = await cells.evaluateAll(els => els.flatMap(e => [e, ...e.querySelectorAll('.cp-h, .cp-v, .cp-checks > span')]).filter(e => e.scrollWidth > e.clientWidth + 1).length);
    expect(cut).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('главная 2560×1440: «Что сделать» занимает всю ширину под щитком', async ({ page }) => {
  await open(page, 2560, 1440);
  const res = page.getByRole('complementary', { name: 'Итоги расчёта' });
  await expect(res.locator('.todo')).toBeVisible();
  expect(Math.abs((await box(res.locator('.todo'))).width - (await box(res.locator('.pane-panel'))).width)).toBeLessThanOrEqual(1);
});

test('главная 1100×760: проверки в сводке открывают «Что сделать»', async ({ page }) => {
  await open(page, 1100, 760);
  await page.getByRole('region', { name: 'Сводка проекта' }).getByRole('button', { name: /Открыть «Что сделать»/ }).click();
  await expect(page.getByRole('dialog', { name: 'Что сделать' })).toBeVisible();
});
