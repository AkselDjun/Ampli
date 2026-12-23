import type { Locator, Page } from '@playwright/test';

export type EditorTab = 'Приборы' | 'Линия и аппарат' | 'Замеры' | 'Заметки' | 'Расчёт';

export const editorTab = async (page: Page, name: EditorTab): Promise<Locator> => {
  const tab = page.locator('#editor').getByRole('tab', { name: new RegExp('^' + name) });
  await tab.click();
  return page.locator('#editor').getByRole('tabpanel', { name: new RegExp('^' + name) });
};

export const lineCard = async (page: Page, name: 'Автомат' | 'Защита от утечки' | 'Кабель'): Promise<Locator> => {
  const pop = page.getByRole('dialog', { name: 'Изменить: ' + name });
  if (!(await pop.isVisible())) await page.locator('#editor').getByRole('button', { name: 'Изменить: ' + name }).click();
  await pop.waitFor();
  return pop;
};

export const groupMessages = async (page: Page): Promise<Locator> => {
  const pop = page.getByRole('dialog', { name: 'Замечания и советы' });
  if (!(await pop.isVisible())) await page.locator('#editor').getByRole('button', { name: /^Замечания и советы/ }).click();
  await pop.waitFor();
  return pop;
};
