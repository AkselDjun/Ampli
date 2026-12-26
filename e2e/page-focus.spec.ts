import { expect, test } from '@playwright/test';
import { flatProject, seed } from './seed';

test.skip(({ isMobile }) => isMobile, 'путь с клавиатуры проверяется на компьютере');

test('на страницах разделов фокус не уходит на невидимую кнопку «Закрыть»', async ({ page }) => {
  await seed(page, [flatProject()]);
  const hidden: string[] = [];
  for (const hash of ['#panel/board', '#estimate', '#work/check']) {
    await page.goto('about:blank');
    await page.goto('/' + hash);
    await expect(page.getByRole('dialog').first()).toBeVisible();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      const s = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement;
        const r = e.getBoundingClientRect();
        const hit = document.elementFromPoint(Math.max(1, r.left + r.width * 0.75), r.top + r.height / 2);
        return e.getAttribute('aria-label') === 'Закрыть' ? { seen: r.left >= 0 && !!hit && e.contains(hit), left: r.left } : null;
      });
      if (s && !s.seen) hidden.push(hash + ' «Закрыть» x=' + s.left);
    }
  }
  expect([...new Set(hidden)]).toEqual([]);
});
