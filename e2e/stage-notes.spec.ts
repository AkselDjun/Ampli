import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { closeDrawer, setStage, stagePill } from './drawer';
import { editorTab } from './editor';

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const ownProject = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  await editorTab(page, 'Линия и аппарат');
  const len = page.getByRole('textbox', { name: 'Длина до распредкоробки, м' });
  await len.fill('30');
  await len.press('Tab');
  const back = page.locator('.ab-back');
  if (await back.isVisible()) await back.click();
  await expect(await stagePill(page, 'Расчёт')).toBeVisible();
  await closeDrawer(page);
};

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });
    test('stage bar and notes pass axe', async ({ page, isMobile }) => {
      await ownProject(page);
      await setStage(page, 'Расчёт', /^Смета отправлена/);
      await page.locator('.rows .row').nth(2).click();
      await editorTab(page, 'Заметки');
      await page.getByRole('textbox', { name: 'Новая заметка' }).fill('Проверить коробку');
      await page.getByRole('textbox', { name: 'Новая заметка' }).press('Enter');
      await expect(page.getByRole('checkbox', { name: 'Проверить коробку' })).toBeVisible();
      expect(await scan(page)).toEqual([]);
      if (isMobile) await page.locator('.ab-back').click();
      await expect(page.getByRole('toolbar', { name: 'Отбор и порядок групп' }).getByRole('button', { name: /^Заметки/ })).toBeVisible();
      expect(await scan(page)).toEqual([]);
    });
  });
}

test('keeps the stage bar inside a 320 px phone with finger-size buttons', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  await page.setViewportSize({ width: 320, height: 640 });
  await ownProject(page);
  for (const b of await page.locator('.hc button').all()) {
    const box = await b.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
