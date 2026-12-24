import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe('пояснения заказчику, тема ' + colorScheme, () => {
    test.use({ colorScheme });

    test('показывают числа проекта и копируются', async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem('ampli-onboarding-v1', 'done');
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t: string) => { (window as unknown as { copied: string }).copied = t; return Promise.resolve(); } } });
      });
      await page.goto('/#estimate');
      const box = page.locator('details.cn');
      await box.getByRole('heading', { name: /^Пояснения заказчику/ }).click();
      await box.getByText('Зачем УЗО и дифавтоматы').click();
      await expect(box.getByText('В щитке 3 УЗО и 2 дифавтомата.')).toBeVisible();
      await box.getByRole('button', { name: 'Скопировать: Зачем УЗО и дифавтоматы' }).click();
      expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toContain('п. 4.3.18.5');
      await box.getByRole('button', { name: 'Скопировать все' }).click();
      expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toContain('Почему такой кабель');
      const { violations } = await new AxeBuilder({ page }).include('.cn').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  });
}
