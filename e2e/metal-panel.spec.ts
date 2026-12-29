import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '12');
  });
});

for (const theme of ['light', 'dark'] as const) {
  test(`на телефоне виден весь щит, а выбранный ряд увеличен, тема ${theme}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'обзор щита только на узком экране');
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/#panel');
    const board = page.getByRole('region', { name: 'Аппараты щитка' });
    const first = board.getByRole('button', { name: /^Ряд 1 из 2: Ввод/ });
    const second = board.getByRole('button', { name: /^Ряд 2 из 2: Ванная/ });
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await expect(board.getByRole('button', { name: /УЗО .*: Комнаты\./ })).toBeAttached();
    await second.click({ position: { x: 4, y: 4 } });
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    await expect(first).toHaveAttribute('aria-pressed', 'false');
    await expect(board.getByRole('button', { name: /УЗО .*: Ванная\./ })).toBeVisible();
    await expect(board.getByRole('button', { name: /УЗО .*: Комнаты\./ })).toHaveCount(0);
  });
}

for (const width of [320, 390]) {
  test(`щит не выходит за край экрана ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#panel');
    await expect(page.getByRole('button', { name: /^Ряд 1 из 2/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}

test('на компьютере все ряды видны сразу без отдельного обзора', async ({ page, isMobile }) => {
  test.skip(isMobile, 'широкий экран');
  await page.goto('/#panel');
  const board = page.getByRole('region', { name: 'Аппараты щитка' });
  await expect(board.getByRole('button', { name: /УЗО .*: Комнаты\./ })).toBeVisible();
  await expect(board.getByRole('button', { name: /УЗО .*: Ванная\./ })).toBeVisible();
  await expect(board.getByRole('button', { name: /^Ряд 1 из/ })).toHaveCount(0);
});
