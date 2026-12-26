import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { flatProject, seed } from './seed';

test.skip(({ isMobile }) => isMobile, 'путь с клавиатуры проверяется на компьютере');

const focused = (page: Page): Promise<string> => page.evaluate(() => {
  const e = document.activeElement as HTMLElement;
  return e === document.body ? 'фокус потерян' : 'фокус на элементе';
});

test('после добавления прибора из поиска фокус остаётся в карточке группы', async ({ page }) => {
  await seed(page, [flatProject()]);
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  await page.getByLabel('Найти прибор').fill('телевизор');
  await page.locator('#editor .found').getByRole('button', { name: /Телевизор/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('list', { name: 'Найденные приборы' })).toBeHidden();
  await expect.poll(() => focused(page)).toBe('фокус на элементе');
});

test('после «Показать ориентировочные цены» фокус остаётся в смете', async ({ page }) => {
  await seed(page, [flatProject()]);
  await page.goto('/#estimate');
  await page.getByRole('button', { name: 'Показать ориентировочные цены' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Показать ориентировочные цены' })).toBeHidden();
  await expect.poll(() => focused(page)).toBe('фокус на элементе');
});

test('после удаления прибора фокус остаётся в карточке группы', async ({ page }) => {
  await seed(page, [flatProject()]);
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  await page.locator('#editor').getByRole('button', { name: 'Удалить прибор' }).first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^Прибор удалён/)).toBeVisible();
  await expect.poll(() => focused(page)).toBe('фокус на элементе');
});

test('после удаления группы и «Вернуть» фокус не теряется', async ({ page }) => {
  await seed(page, [flatProject()]);
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  await page.locator('#editor').getByRole('button', { name: 'Удалить группу' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^Группа удалена/)).toBeVisible();
  await expect.poll(() => focused(page), { message: 'после удаления' }).toBe('фокус на элементе');
  await page.locator('.toast').getByRole('button', { name: 'Вернуть' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Группа возвращена')).toBeVisible();
  await expect.poll(() => focused(page), { message: 'после «Вернуть»' }).toBe('фокус на элементе');
});
