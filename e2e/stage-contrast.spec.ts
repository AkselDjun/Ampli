import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { houseProject, seed, settled } from './seed';

test('открытая кнопка этапа читается в светлой теме', async ({ page }) => {
  await seed(page, [houseProject()], { theme: 'light' });
  await page.goto('/');
  await page.locator('.pj-btn').click();
  const pill = page.locator('.sheet-panel .stg-pill');
  await expect(pill).toBeVisible();
  const contrast = async () => {
    await settled(page);
    const r = await new AxeBuilder({ page }).include('.stg-pill').withRules(['color-contrast']).analyze();
    return r.violations.flatMap(v => v.nodes.map(n => n.any[0]?.message));
  };
  expect(await contrast()).toEqual([]);
  await pill.click();
  await expect(pill).toHaveAttribute('aria-expanded', 'true');
  expect(await contrast()).toEqual([]);
});
