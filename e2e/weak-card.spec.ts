import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { houseProject, seed } from './seed';

const card = (page: Page) => page.getByRole('region', { name: 'Слаботочка' });

const open = async (page: Page) => {
  await seed(page, [houseProject()]);
  await page.goto('/');
  await page.getByRole('button', { name: /^Слаботочка/ }).first().click();
  await expect(card(page)).toBeVisible();
};

test('слаботочка открывается карточкой, правка сразу видна в результате', async ({ page, isMobile }) => {
  await open(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  if (!isMobile) await expect(page.locator('.wrow')).toHaveAttribute('aria-current', 'true');
  await card(page).getByLabel('Длина от щитка, м').first().fill('120');
  await expect(card(page).locator('.notes.bad')).toContainText('длиннее 90 м');
  await expect(card(page).getByRole('status')).toHaveText('Нарушение');
  const rows = card(page).getByRole('list', { name: 'Слаботочные точки' }).getByRole('listitem');
  const n = await rows.count();
  await rows.first().getByLabel('Помещение').focus();
  await rows.first().getByRole('button', { name: 'Удалить точку' }).click();
  await expect(rows).toHaveCount(n - 1);
  await page.getByRole('button', { name: 'Вернуть' }).click();
  await expect(rows).toHaveCount(n);
  await page.goBack();
  await expect(card(page)).toBeHidden();
  await expect(page.locator('.rows .row').first()).toBeVisible();
});

for (const width of [320, 390, 820, 1024, 1440]) test(`карточка слаботочки не выходит за экран на ${width} px`, async ({ page, isMobile }) => {
  test.skip(isMobile !== width < 761, 'ширина другого профиля');
  await page.setViewportSize({ width, height: 860 });
  await open(page);
  for (const t of ['Точки', 'Материалы', 'Советы']) {
    await card(page).getByRole('tab', { name: new RegExp('^' + t) }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const cut = await card(page).evaluate(el => [...el.querySelectorAll<HTMLElement>('.tile .lbl, .tile-s, .tv, .nc-l small, .chip')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
    expect(cut).toEqual([]);
  }
});

for (const scheme of ['light', 'dark'] as const) test(`карточка слаботочки доступна, тема ${scheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await open(page);
  for (const t of ['Точки', 'Материалы', 'Советы']) {
    await card(page).getByRole('tab', { name: new RegExp('^' + t) }).click();
    const { violations } = await new AxeBuilder({ page }).include('#editor').analyze();
    expect(violations.map(v => v.id + ': ' + v.nodes.map(x => x.target).join())).toEqual([]);
  }
});
