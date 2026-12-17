import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const holdLazy = async (page: Page) => {
  const html = await (await page.request.get('/')).text();
  const first = new Set([...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map(m => '/' + m[1]));
  let open!: () => void;
  const gate = new Promise<void>(r => { open = r; });
  await page.route('**/assets/*.js', async route => {
    if (!first.has(new URL(route.request().url()).pathname)) await gate;
    await route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    const w = window as unknown as { shift: number };
    w.shift = 0;
    new PerformanceObserver(l => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.shift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  return open;
};

const shift = (page: Page) => page.evaluate(() => (window as unknown as { shift: number }).shift);

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`тема ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test('пока разделы главного экрана грузятся, на их месте заглушки, и вёрстка не прыгает', async ({ page, isMobile }) => {
      const open = await holdLazy(page);
      await page.goto('/');
      await expect(page.getByRole('button', { name: /Свет: комнаты/ }).first()).toBeVisible();
      const busy = page.locator('[aria-busy="true"]');
      if (isMobile) {
        await expect(page.locator('.home [aria-hidden="true"]').first()).toBeVisible();
        await expect(page.getByText('Ток ввода', { exact: true })).toHaveCount(0);
      } else {
        await expect(page.getByRole('region', { name: 'Редактор группы' })).toHaveAttribute('aria-busy', 'true');
        await expect(page.getByRole('complementary', { name: 'Итоги расчёта' }).locator('[aria-hidden="true"]').first()).toBeVisible();
      }
      open();
      await expect(page.getByText('Ток ввода', { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(busy).toHaveCount(0);
      expect(await shift(page)).toBeLessThan(0.01);
    });
  });
}

test('без анимации заглушки стоят неподвижно', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const open = await holdLazy(page);
  await page.goto('/');
  const hidden = page.locator('[aria-hidden="true"] i:visible').first();
  await expect(hidden).toBeVisible();
  expect(await hidden.evaluate(e => getComputedStyle(e).animationName)).toBe('none');
  open();
  await expect(page.getByText('Ток ввода', { exact: true }).filter({ visible: true }).first()).toBeVisible();
});
