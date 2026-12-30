import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { drawer, openDrawer, toolsButton, toolsGo } from './drawer';
import { unfold } from './nav';

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const start = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '18');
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
  await expect(toolsButton(page)).toContainText('Инструменты');
  const tools = (await toolsButton(page).boundingBox())!;
  expect(tools.y + tools.height).toBeLessThanOrEqual(bar.y + bar.height + 1);
});

test('на телефоне разделы внизу, «Ещё» открывает инструменты шторкой, название проекта открывает панель', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'телефон');
  await start(page);
  const vp = page.viewportSize()!;
  const nav = (await tabs(page).boundingBox())!;
  expect(nav.y + nav.height).toBeGreaterThan(vp.height - 2);
  await expect(toolsButton(page)).toContainText('Ещё');
  await toolsButton(page).click();
  const menu = page.getByRole('menu', { name: /^Инструменты/ });
  await expect(menu).toBeVisible();
  expect(await menu.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  const m = (await menu.boundingBox())!;
  expect(m.x).toBeLessThanOrEqual(1);
  expect(Math.round(m.y + m.height)).toBeGreaterThanOrEqual(vp.height - 1);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await openDrawer(page);
  const box = (await drawer(page).boundingBox())!;
  expect(box.x).toBeLessThanOrEqual(1);
  expect(box.width).toBeLessThanOrEqual(vp.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('панель закрывается щелчком мимо и возвращает фокус', async ({ page }) => {
  await start(page);
  const d = await openDrawer(page);
  await expect(d.getByRole('heading', { name: 'Проект', exact: true })).toBeFocused();
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width - 5, vp.height / 2);
  await expect(drawer(page)).toBeHidden();
  await expect(page.locator('.pj-btn')).toBeFocused();
});

test('инструмент из меню «Инструменты» открывает своё окно', async ({ page }) => {
  await start(page);
  await toolsGo(page, 'Прикинуть цену');
  await expect(page.getByRole('menu', { name: /^Инструменты/ })).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Прикинуть цену' })).toBeVisible();
});

test('из «Сметы» открываются сравнение и закупка, стрелка возвращает в «Смету»', async ({ page }) => {
  await start(page);
  await tabs(page).getByRole('button', { name: /^Смета/ }).click();
  const estimate = page.getByRole('dialog', { name: 'Смета' });
  for (const [button, title] of [['Сравнить состав щитка', 'Сравнение вариантов'], ['Где купить', 'Где купить']]) {
    if (button.startsWith('Сравнить')) await unfold(page, 'Варианты для заказчика');
    await estimate.getByRole('button', { name: button, exact: true }).click();
    await expect(page.getByRole('dialog', { name: title })).toBeVisible();
    await page.getByRole('button', { name: 'Назад: Смета' }).click();
    await expect(estimate).toBeVisible();
  }
});

for (const scheme of ['light', 'dark'] as const) {
  test(`шапка, меню и панель без нарушений доступности, тема ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await start(page);
    expect(await scan(page), 'header').toEqual([]);
    await toolsButton(page).click();
    await expect(page.getByRole('menu', { name: /^Инструменты/ })).toBeVisible();
    expect(await scan(page), 'tools').toEqual([]);
    await page.keyboard.press('Escape');
    await openDrawer(page);
    expect(await scan(page), 'drawer').toEqual([]);
  });
}
