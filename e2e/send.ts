import type { Locator, Page } from '@playwright/test';

export const sendAs = async (page: Page, root: Locator, item: string) => {
  await root.locator('.send-b').first().click();
  await page.getByRole('menuitem', { name: new RegExp('^' + item) }).click();
};
