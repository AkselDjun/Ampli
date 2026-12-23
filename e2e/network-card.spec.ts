import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const row = (page: Page) => page.locator('.nrow');
const card = (page: Page) => page.getByRole('region', { name: 'Параметры сети' });
const spill = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
});

test('параметры сети открываются карточкой рядом со списком и щитком', async ({ page, isMobile }) => {
  test.skip(isMobile, 'три колонки только на компьютере');
  await row(page).click();
  await expect(card(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.col-res .rail').first()).toBeVisible();
  await card(page).getByRole('radio', { name: '3 фазы' }).check();
  await expect(page.locator('.pj-net')).toContainText('3 фазы');
  await page.locator('.rows .row').nth(2).click();
  await expect(card(page)).toBeHidden();
  await expect(page.getByRole('region', { name: 'Редактор группы' })).toBeVisible();
});

test('с телефона карточка открывается экраном, «Назад» возвращает на место в списке', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'отдельный экран только на телефоне');
  await page.evaluate(() => window.scrollTo(0, 160));
  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(120);
  await row(page).click();
  await expect(card(page)).toBeVisible();
  await expect(row(page)).toBeHidden();
  await expect(card(page).getByRole('heading', { name: 'Параметры сети' })).toBeFocused();
  await page.goBack();
  await expect(row(page)).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
  await expect(page.locator('nav.tabs')).toBeInViewport({ ratio: 1 });
});

for (const width of [320, 390, 820, 1024, 1440]) {
  test(`карточка сети не выходит за экран на ${width} px`, async ({ page, isMobile }) => {
    test.skip(isMobile !== width < 761, 'ширина другого профиля');
    await page.setViewportSize({ width, height: 860 });
    await page.evaluate(() => { document.body.style.letterSpacing = '.02em'; });
    await row(page).click();
    await card(page).getByRole('radio', { name: 'Дом' }).check();
    await card(page).getByRole('textbox', { name: 'Выделенная мощность, кВт' }).fill('5');
    await expect(card(page).locator('.pfit')).toBeVisible();
    for (const t of ['Ввод', 'Щиток', 'Проводка групп']) {
      await card(page).getByRole('tab', { name: t }).click();
      expect(await spill(page)).toBeLessThanOrEqual(0);
      const cut = await card(page).evaluate(el => [...el.querySelectorAll<HTMLElement>('.nc-r .seg span, .nc-l small')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
      expect(cut).toEqual([]);
    }
  });
}

test('подключение дома к сети возвращает в параметры сети', async ({ page }) => {
  await row(page).click();
  await card(page).getByRole('radio', { name: 'Дом' }).check();
  await card(page).getByRole('button', { name: /^Подключение к сети/ }).click();
  await page.getByRole('button', { name: 'Назад: Параметры сети' }).click();
  await expect(card(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
