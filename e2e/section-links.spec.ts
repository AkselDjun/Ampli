import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const done = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '9');
    for (const c of ['calc', 'build', 'docs']) localStorage.setItem('ampli-chapter-hint-' + c, '1');
  });
};
const hash = (page: Page) => page.evaluate(() => window.location.hash);
const title = (page: Page) => page.locator('.sheet:not([hidden]) .sheet-head h2');

test('opens a section from its link, follows its tabs and closes with the back button', async ({ page }) => {
  await done(page);
  await page.goto('/#work/check');
  await expect(title(page)).toHaveText('Приёмка');
  await expect(page.getByRole('tab', { name: 'Проверки' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Схема А3' }).click();
  await expect.poll(() => hash(page)).toBe('#work/scheme');
  await page.goBack();
  await expect(title(page)).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe('');
  await expect(page.locator('.rows .row').first()).toBeVisible();
});

test('shows the open section in the address and clears it on close', async ({ page }) => {
  await done(page);
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.getByRole('button', { name: /Приёмка/ }).first().click();
  await expect(title(page)).toHaveText('Приёмка');
  await expect.poll(() => hash(page)).toBe('#work/check');
  await page.reload();
  await expect(title(page)).toHaveText('Приёмка');
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: /^Группы/ }).click();
  await expect(title(page)).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe('');
});

test.describe('landscape phone 740 × 360', () => {
  test.use({ viewport: { width: 740, height: 360 } });

  test('shows a group under a one-line project card and hides the tabs while scrolling down', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await done(page);
    await page.goto('/');
    const row = page.locator('.rows .row').first();
    await expect(row).toBeVisible();
    const tabs = page.locator('nav.tabs');
    const top = (await tabs.boundingBox())!.y;
    expect((await row.boundingBox())!.y).toBeLessThan(top);
    await page.mouse.move(300, 200);
    await page.mouse.wheel(0, 400);
    await expect(tabs).toHaveClass(/hide/);
    await page.mouse.wheel(0, -200);
    await expect(tabs).not.toHaveClass(/hide/);
  });
});

test('switches from one open section to another when the address changes in the same tab', async ({ page }) => {
  await done(page);
  await page.goto('/#work/check');
  await expect(title(page)).toHaveText('Приёмка');
  await page.evaluate(() => { window.location.hash = '#estimate'; });
  await expect(title(page)).toHaveText('Смета');
  await expect.poll(() => hash(page)).toBe('#estimate');
  await page.evaluate(() => { window.location.hash = '#panel/assembly'; });
  await expect(title(page)).toHaveText('Щиток');
  await expect(page.getByRole('tab', { name: 'Сборка' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => hash(page)).toBe('#panel/assembly');
});

test('old links to the assembly and measurements open the board section', async ({ page }) => {
  await done(page);
  await page.goto('/#report/steps');
  await expect(title(page)).toHaveText('Щиток');
  await expect(page.getByRole('navigation', { name: 'Порядок сборки' }).locator('.bv-list [aria-current="step"]')).toContainText('Корпус и DIN-рейки');
  await expect.poll(() => hash(page)).toBe('#panel/steps');
  await page.goto('/#work/meas');
  await expect(title(page)).toHaveText('Щиток');
  await expect(page.getByRole('dialog', { name: 'Щиток' }).getByRole('tab', { name: /^Замеры/ })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => hash(page)).toBe('#panel/meas');
});

test('old report links open the estimate and the acceptance tabs', async ({ page }) => {
  await done(page);
  await page.goto('/#report/estimate');
  await expect(title(page)).toHaveText('Смета');
  await expect.poll(() => hash(page)).toBe('#estimate');
  await page.goto('/#report/scheme');
  await expect(title(page)).toHaveText('Приёмка');
  await expect(page.getByRole('tab', { name: 'Схема А3' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => hash(page)).toBe('#work/scheme');
  await page.goto('/#report/groups');
  await expect(page.getByRole('dialog', { name: 'Приёмка' }).getByRole('tab', { name: 'Расчёт' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => hash(page)).toBe('#work/calc');
});

test('после перезагрузки прокрученной страницы нижние вкладки остаются на экране', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'нижние вкладки есть только на телефоне');
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.reload();
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await expect(page.locator('nav.tabs')).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(500);
  await expect(page.locator('nav.tabs')).toBeInViewport({ ratio: 1 });
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 200);
  await expect(page.locator('nav.tabs')).toHaveClass(/hide/);
});
