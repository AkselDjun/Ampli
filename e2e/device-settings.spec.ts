import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { editorTab, groupMessages, lineCard } from './editor';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

for (const theme of ['light', 'dark'] as const) {
  test(`аппарат группы и УЗО помещения задаются вручную и проверяются по ТКП 339-2022, ${theme === 'dark' ? 'тёмная' : 'светлая'} тема`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/');
    await page.getByText('Посудомойка').first().click();
    await editorTab(page, 'Линия и аппарат');
    await lineCard(page, 'Автомат');
    const group = page.getByRole('group', { name: /Автомат группы/ });
    await group.getByLabel('Кривая').selectOption('B');
    await expect(group.getByText('Задано вами')).toBeVisible();
    await expect(page.locator('#editor .ed-res')).toContainText('B16');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Изменить: Автомат' })).toBeFocused();
    await lineCard(page, 'Защита от утечки');
    const uzo = page.getByRole('group', { name: /УЗО помещения «Кухня»/ });
    await uzo.getByLabel('Тип по току утечки').selectOption('AC');
    const axe = await new AxeBuilder({ page }).include('.dv').analyze();
    expect(axe.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect((await groupMessages(page)).getByText(/УЗО «Кухня» тип AC, заданный вами/).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await lineCard(page, 'Защита от утечки');
    await uzo.getByRole('button', { name: 'Вернуть подобранные' }).click();
    await expect(page.getByText(/УЗО «Кухня» тип AC, заданный вами/).filter({ visible: true })).toHaveCount(0);
  });
}
