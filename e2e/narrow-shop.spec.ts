import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { houseProject, seed, settled } from './seed';

const sideways = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out: string[] = [];
  const de = document.documentElement;
  if (de.scrollWidth > de.clientWidth + 1) out.push('страница на ' + (de.scrollWidth - de.clientWidth));
  for (const e of document.querySelectorAll<HTMLElement>('.sheet:not([hidden]) .sheet-body')) if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1) out.push('окно на ' + (e.scrollWidth - e.clientWidth));
  return out;
});

for (const [width, size] of [[320, 'm'], [320, 'l'], [360, 'l'], [375, 'l']] as const) test('«Где купить» на экране ' + width + ' px не шире экрана' + (size === 'l' ? ', «Крупно»' : ''), async ({ page, isMobile }) => {
  test.skip(!isMobile, 'ширина телефона');
  await page.setViewportSize({ width, height: 640 });
  await seed(page, [houseProject()], { size });
  await page.goto('/#shop/buy');
  await expect(page.getByRole('dialog', { name: 'Где купить' }).locator('.shop-where').first()).toBeVisible();
  await settled(page);
  expect(await sideways(page)).toEqual([]);
});

test('«Слаботочка» в «Крупно» не прокручивается вбок', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await seed(page, [houseProject()], { size: 'l' });
  await page.goto('/');
  await page.getByRole('button', { name: /^Слаботочка/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'Слаботочка' })).toBeVisible();
  await settled(page);
  expect(await sideways(page)).toEqual([]);
});
