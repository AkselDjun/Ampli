import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

for (const theme of ['light', 'dark'] as const) {
  test(`аппарат группы и УЗО помещения задаются вручную и проверяются по ТКП 339-2022, ${theme === 'dark' ? 'тёмная' : 'светлая'} тема`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/');
    await page.getByText('Посудомойка').first().click();
    const fold = page.getByRole('button', { name: /^Аппарат/ });
    await fold.scrollIntoViewIfNeeded();
    await fold.click();
    const group = page.getByRole('group', { name: /Автомат группы/ });
    await group.getByLabel('Кривая').selectOption('B');
    await expect(group.getByText('Задано вами')).toBeVisible();
    await expect(fold).toContainText('1P B16');
    const uzo = page.getByRole('group', { name: /УЗО помещения «Кухня»/ });
    await uzo.getByLabel('Тип по току утечки').selectOption('AC');
    await expect(page.getByText(/УЗО «Кухня» тип AC, заданный вами/).filter({ visible: true }).first()).toBeVisible();
    const axe = await new AxeBuilder({ page }).include('.dv').analyze();
    expect(axe.violations).toEqual([]);
    await uzo.getByRole('button', { name: 'Вернуть подобранные' }).click();
    await expect(page.getByText(/УЗО «Кухня» тип AC, заданный вами/).filter({ visible: true })).toHaveCount(0);
  });
}
