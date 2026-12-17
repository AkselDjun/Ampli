import type { Locator, Page } from '@playwright/test';

export const drawer = (page: Page): Locator => page.getByRole('dialog', { name: 'Объект и инструменты' });

export const openDrawer = async (page: Page): Promise<Locator> => {
  await page.locator('.pj-btn').click();
  const d = drawer(page);
  await d.waitFor();
  return d;
};

export const closeDrawer = async (page: Page): Promise<void> => {
  if (await drawer(page).isVisible()) {
    await page.keyboard.press('Escape');
    await drawer(page).waitFor({ state: 'hidden' });
  }
};

export const stagePill = async (page: Page, name: string): Promise<Locator> => {
  const pill = page.getByRole('button', { name: 'Этап: ' + name + '. Сменить этап' });
  if (!(await pill.first().isVisible())) await openDrawer(page);
  return pill.first();
};

export const setStage = async (page: Page, from: string, to: RegExp): Promise<void> => {
  await (await stagePill(page, from)).click();
  await page.getByRole('menuitem', { name: to }).click();
  await closeDrawer(page);
};
