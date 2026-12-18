import type { Locator, Page } from '@playwright/test';

export const drawer = (page: Page): Locator => page.getByRole('dialog', { name: 'Проект', exact: true });

export const openDrawer = async (page: Page): Promise<Locator> => {
  await page.locator('.pj-btn').click();
  const d = drawer(page);
  await d.waitFor();
  return d;
};

export const toolsButton = (page: Page): Locator => page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: /^(Инструменты|Ещё)/ });

export const toolsGo = async (page: Page, name: string | RegExp): Promise<void> => {
  await toolsButton(page).click();
  await page.getByRole('menu', { name: /^Инструменты/ }).getByRole('menuitem', { name }).click();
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
