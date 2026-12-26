import { expect, test } from '@playwright/test';
import { houseProject, seed } from './seed';

test('меню длиннее экрана прокручивается до последнего пункта', async ({ page, isMobile }) => {
  test.skip(isMobile, 'прокрутка колесом на ноутбуке');
  await page.setViewportSize({ width: 1366, height: 460 });
  await seed(page, [houseProject()]);
  await page.goto('/#work/docs');
  await page.getByRole('button', { name: 'Напечатать один документ' }).click();
  const menu = page.getByRole('menu', { name: 'Напечатать один документ' });
  const last = menu.getByRole('menuitem').last();
  await expect(menu.getByRole('menuitem').first()).toBeInViewport({ ratio: 0.9 });
  await expect(last).not.toBeInViewport();
  await menu.hover();
  await expect(async () => {
    await page.mouse.wheel(0, 400);
    await expect(last).toBeInViewport({ ratio: 0.9, timeout: 300 });
  }).toPass({ timeout: 5000 });
});
