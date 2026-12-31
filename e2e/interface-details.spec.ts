import { expect, test } from '@playwright/test';
import { go } from './nav';
import { flatProject, houseProject, seed, settled } from './seed';

test.describe('на компьютере', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'раскладка компьютера');
  });

  test('длинное слово в названии группы не рвётся', async ({ page }) => {
    const p = flatProject();
    p.lines = p.lines.map(l => (l.name === 'Водонагреватель' ? { ...l, lenTyp: true } : l));
    await seed(page, [p]);
    await page.goto('/');
    const name = page.locator('.row-name', { hasText: 'Водонагреватель' }).first();
    await expect(name).toBeVisible();
    await settled(page);
    const lines = await name.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    });
    expect(lines).toBe(1);
  });

  test('карточка при наведении закрывается вместе со сменой раздела', async ({ page }) => {
    await seed(page, [flatProject()]);
    await page.goto('/');
    await page.locator('.rows .row').nth(1).hover();
    await expect(page.locator('.peek')).toBeVisible();
    await page.evaluate(() => { window.location.hash = '#estimate'; });
    await expect(page.getByRole('dialog', { name: 'Смета' })).toBeVisible();
    await expect(page.locator('.peek')).toHaveCount(0);
  });

  test('сообщение не закрывает подвал раздела', async ({ page }) => {
    await seed(page, [flatProject()]);
    await page.goto('/');
    await page.locator('.rows .row').first().click();
    await page.getByRole('button', { name: 'Удалить группу', exact: true }).click();
    await go(page, 'Смета: работы и материалы');
    const toast = page.locator('.toast');
    await expect(toast).toBeVisible();
    await expect.poll(async () => {
      const [t, f] = [await toast.boundingBox(), await page.getByRole('dialog', { name: 'Смета' }).locator('.sheet-foot').boundingBox()];
      return !!t && !!f && t.y + t.height <= f.y;
    }).toBe(true);
  });
});

test('у полей слаботочки на телефоне видны границы и кнопки', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'раскладка телефона');
  await seed(page, [houseProject()]);
  await page.goto('/');
  await page.getByRole('button', { name: /^Слаботочка/ }).first().click();
  const row = page.locator('.wk-row').first();
  await expect(row).toBeVisible();
  const clear = 'rgba(0, 0, 0, 0)';
  await expect(row.getByLabel('Длина от щитка, м')).not.toHaveCSS('border-top-color', clear);
  await expect(row.locator('.wk-k')).not.toHaveCSS('border-top-color', clear);
  await expect(row.getByRole('button', { name: 'Удалить точку' })).toHaveCSS('opacity', '1');
});

test('переключатель под сообщением срабатывает с первого нажатия', async ({ page }) => {
  await seed(page, [flatProject()]);
  await page.goto('/');
  await go(page, 'Проекты');
  await page.getByRole('button', { name: /^Действия: / }).first().click();
  await page.getByRole('menuitem', { name: 'Копировать проект' }).click();
  await expect(page.locator('.toast')).toBeVisible();
  await page.getByRole('radio', { name: 'Сроки' }).click();
  await expect(page.getByRole('radio', { name: 'Сроки' })).toBeChecked();
});
