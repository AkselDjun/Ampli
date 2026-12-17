import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { drawer, openDrawer } from './drawer';

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const start = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '9');
  });
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
};

const tabs = (page: Page) => page.getByRole('navigation', { name: 'Разделы' });

test('на компьютере шапка в одну строку: разделы внутри шапки, поиска нет', async ({ page, isMobile }) => {
  test.skip(isMobile, 'компьютер');
  await start(page);
  const bar = (await page.locator('.appbar').boundingBox())!;
  const nav = (await tabs(page).boundingBox())!;
  expect(nav.y).toBeGreaterThanOrEqual(bar.y);
  expect(nav.y + nav.height).toBeLessThanOrEqual(bar.y + bar.height + 1);
  await expect(page.locator('.appbar').getByRole('searchbox')).toHaveCount(0);
  await expect(tabs(page).getByRole('button', { name: /^Ещё/ })).toBeHidden();
  await expect(page.getByRole('button', { name: /^Объект и инструменты/ })).toBeVisible();
});

test('на телефоне разделы внизу, панель открывает вкладка «Ещё» и название проекта', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'телефон');
  await start(page);
  const vp = page.viewportSize()!;
  const nav = (await tabs(page).boundingBox())!;
  expect(nav.y + nav.height).toBeGreaterThan(vp.height - 2);
  await expect(page.getByRole('button', { name: /^Объект и инструменты/ })).toBeHidden();
  await tabs(page).getByRole('button', { name: /^Ещё: объект и инструменты/ }).click();
  await expect(drawer(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toBeHidden();
  await openDrawer(page);
  const box = (await drawer(page).boundingBox())!;
  expect(box.x).toBeLessThanOrEqual(1);
  expect(box.width).toBeLessThanOrEqual(vp.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('панель закрывается щелчком мимо и возвращает фокус', async ({ page }) => {
  await start(page);
  const d = await openDrawer(page);
  await expect(d.getByRole('heading', { name: 'Объект и инструменты' })).toBeFocused();
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width - 5, vp.height / 2);
  await expect(drawer(page)).toBeHidden();
  await expect(page.locator('.pj-btn')).toBeFocused();
});

test('инструмент из панели открывает своё окно', async ({ page }) => {
  await start(page);
  await (await openDrawer(page)).getByRole('button', { name: 'Тёплый пол' }).click();
  await expect(drawer(page)).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Тёплый пол' })).toBeVisible();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`шапка и панель без нарушений доступности, тема ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await start(page);
    expect(await scan(page), 'header').toEqual([]);
    await openDrawer(page);
    expect(await scan(page), 'drawer').toEqual([]);
  });
}
