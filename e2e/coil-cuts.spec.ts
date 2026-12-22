import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe('раскрой кабеля, тема ' + colorScheme, () => {
    test.use({ colorScheme });

    test('раскладывает линии по бухтам выбранной длины', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
      await page.goto('/#shop');
      const d = page.getByRole('dialog', { name: 'Где купить' });
      await d.getByRole('tab', { name: 'Раскрой' }).click();
      await expect(d.getByText('1 бухта по 100 м и отрез 21 м')).toBeVisible();
      await d.locator('.coil-size label', { hasText: '50 м' }).click();
      await expect(d.getByText('2 бухты по 50 м и отрез 21 м')).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]:not([hidden])').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  });
}
