import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { flatProject, seed } from './seed';

const cut = async (page: Page, file: string) => {
  const rx = new RegExp('/assets/' + file + '-[\\w-]+\\.js');
  await page.route(rx, r => r.abort());
  return () => page.unroute(rx);
};

for (const [file, tab] of [['WorkSheet', 'Приёмка'], ['PanelSheet', 'Щиток'], ['EstimateSheet', 'Смета']] as const) {
  test('связь моргнула, пока открывался раздел «' + tab + '»: повторное нажатие открывает его, как обещает сообщение', async ({ page }) => {
    await seed(page, [flatProject()]);
    const back = await cut(page, file);
    await page.goto('/');
    await expect(page.locator('.rows .row').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    const button = page.locator('.tabs').getByRole('button', { name: new RegExp('^' + tab) });
    await button.click();
    await expect(page.locator('.toast')).toContainText('Проверьте интернет и откройте его ещё раз');
    await back();
    for (let i = 0; i < 3 && !(await page.getByRole('dialog', { name: tab }).isVisible()); i++) {
      await page.locator('.tabs').getByRole('button', { name: /^Группы/ }).click();
      await button.click();
      await page.waitForTimeout(1200);
    }
    await expect(page.getByRole('dialog', { name: tab })).toBeVisible();
  });
}

test('калькулятор: файл для «Собрать щиток» не загрузился, человек видит, что случилось', async ({ page }) => {
  await cut(page, 'share');
  await page.goto('/calc/cable.html');
  await page.getByLabel(/^Мощность/).fill('3,5');
  const go = page.getByRole('button', { name: /^Собрать щиток/ });
  await expect(go).toBeEnabled();
  const before = await page.locator('body').innerText();
  await go.click();
  await page.waitForTimeout(1500);
  expect(page.url()).toContain('/calc/cable.html');
  expect(await page.locator('body').innerText(), 'после нажатия на экране ничего не изменилось').not.toBe(before);
});
