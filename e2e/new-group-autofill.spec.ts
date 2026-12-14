import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

const addGroup = async (page: Page, kind: string) => {
  await page.getByRole('button', { name: 'Добавить группу' }).locator('visible=true').first().click();
  await page.getByRole('menuitem', { name: kind, exact: true }).click();
};

test('новая группа берёт помещение выбранной и называется по водонагревателю', async ({ page, isMobile }) => {
  test.skip(isMobile, 'карточка рядом со списком только на компьютере');
  await page.goto('/');
  const ed = page.getByRole('region', { name: 'Редактор группы' });

  await addGroup(page, 'Розетки');
  await ed.getByRole('combobox', { name: /^Помещение/ }).fill('Постирочная');
  await addGroup(page, 'Розетки');
  await expect(page.getByRole('status').filter({ hasText: 'Добавлена группа' })).toContainText('Добавлена группа: Розетки · Постирочная');
  await expect(ed.getByRole('combobox', { name: /^Помещение/ })).toHaveValue('Постирочная');

  await ed.getByRole('searchbox', { name: 'Найти прибор' }).fill('Водонагр');
  await ed.getByRole('list', { name: 'Найденные приборы' }).getByRole('button', { name: /Водонагреватель/ }).click();
  await expect(ed.getByRole('textbox', { name: 'Название группы' })).toHaveValue('Водонагреватель');
});
