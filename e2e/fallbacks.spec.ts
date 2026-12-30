import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { NEW_DEVICE } from './state';

const open = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '17');
  });
  await page.goto('/');
  await expect(page.locator('#groups .row').first()).toBeVisible();
};

test('a held Enter adds one group', async ({ page, isMobile }) => {
  test.skip(isMobile, 'клавиатура');
  await open(page);
  const rows = page.locator('#groups .row');
  const n = await rows.count();
  await page.locator('[data-tour="add"] button').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu', { name: 'Добавить в проект' })).toBeVisible();
  for (let i = 0; i < 6; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(rows).toHaveCount(n + 1);
  await page.waitForTimeout(300);
  await expect(rows).toHaveCount(n + 1);
});

test.describe('a new device', () => {
  test.use({ storageState: NEW_DEVICE });

  test('a double press creates one project', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^Новая квартира/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Новый проект' });
    await dialog.getByRole('radio', { name: /Вручную/ }).check({ force: true });
    await dialog.getByLabel('Название').fill('Одна квартира');
    await dialog.getByRole('button', { name: 'Создать проект' }).dblclick();
    await expect(dialog).toBeHidden();
    await page.waitForTimeout(800);
    const names = await page.evaluate(() => new Promise<string[]>(done => {
      const open = indexedDB.open('ampli-projects');
      open.onsuccess = () => {
        const all = open.result.transaction(open.result.objectStoreNames[0]).objectStore(open.result.objectStoreNames[0]).getAll();
        all.onsuccess = () => done((all.result as { name: string }[]).map(p => p.name));
      };
    }));
    expect(names.filter(n => n.startsWith('Одна квартира'))).toHaveLength(1);
  });
});

test('the application works and keeps the project when the browser database does not answer', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => ({}) as IDBOpenDBRequest;
  });
  await open(page);
  await page.waitForTimeout(10_500);
  await page.locator('#groups .row').first().click();
  const name = page.getByRole('textbox', { name: 'Название группы' });
  await name.fill('Свет без базы');
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.locator('#groups').getByText('Свет без базы')).toBeVisible();
});
