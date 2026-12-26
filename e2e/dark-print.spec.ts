import { expect, test } from '@playwright/test';
import { houseProject, seed } from './seed';

test('в тёмной теме в документах нет тёмных заливок: с печатью фона текст на них не читается', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { prints: number };
    w.prints = 0;
    window.print = () => { w.prints++; };
  });
  await seed(page, [houseProject()], { theme: 'dark' });
  await page.goto('/#work/docs');
  await page.getByRole('dialog', { name: 'Приёмка' }).getByRole('button', { name: /^Печать комплекта/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { prints: number }).prints)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => { window.dispatchEvent(new Event('beforeprint')); });
  await expect(page.locator('.printdoc').first()).toBeVisible();
  const dark = await page.evaluate(() => [...new Set([...document.querySelectorAll<HTMLElement>('.printdoc *')].filter(e => {
    const [r, g, b, a = 1] = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
    return !e.closest('svg') && a > 0.5 && !!e.textContent?.trim() && 0.2126 * r + 0.7152 * g + 0.0722 * b < 100;
  }).map(e => e.tagName.toLowerCase() + '.' + e.className + ' ' + getComputedStyle(e).backgroundColor))]);
  expect(dark).toEqual([]);
});
