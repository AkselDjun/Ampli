import type { Locator, Page } from '@playwright/test';

export type EditorTab = 'Приборы' | 'Линия и аппарат' | 'Замеры' | 'Заметки' | 'Расчёт';

export const editorTab = async (page: Page, name: EditorTab): Promise<Locator> => {
  const tab = page.locator('#editor').getByRole('tab', { name: new RegExp('^' + name) });
  await tab.click();
  return page.locator('#editor').getByRole('tabpanel', { name: new RegExp('^' + name) });
};
