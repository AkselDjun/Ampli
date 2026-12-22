import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { toolsGo } from './drawer';

for (const scheme of ['light', 'dark'] as const) {
  test('ответ по нормам показывает пункт и открывает группу, тема ' + scheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
    await page.goto('/');
    await toolsGo(page, 'Вопрос по нормам');
    const box = page.getByRole('dialog', { name: 'Вопрос по нормам' });
    await box.getByRole('searchbox').fill('бойлер через вилку');
    await expect(box.getByText('СН 4.04.01-2019, п. 14.4')).toBeVisible();
    await expect(box.getByRole('link', { name: /pravo\.by/ })).toBeVisible();
    expect(await box.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include('.nq').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([]);
    await box.getByRole('group', { name: 'Группы проекта по этому вопросу' }).getByRole('button').first().click();
    await expect(box).toBeHidden();
  });
}
