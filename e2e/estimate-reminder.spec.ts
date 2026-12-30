import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { setStage } from './drawer';
import { editorTab } from './editor';

test('через три дня без ответа Ampli предлагает напомнить о смете и после отправки ждёт неделю', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-stats', 'no');
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
  const start = Date.parse('2026-12-14T09:00:00Z');
  const day = 86_400_000;
  await page.clock.setFixedTime(start);
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  await editorTab(page, 'Линия и аппарат');
  const len = page.getByRole('textbox', { name: 'Длина до распредкоробки, м' });
  await len.fill('30');
  await len.press('Tab');
  const back = page.locator('.ab-back');
  if (await back.isVisible()) await back.click();
  await setStage(page, 'Расчёт', /^Смета отправлена/);
  await expect(page.getByRole('button', { name: 'Напомнить', exact: true })).toHaveCount(0);

  await page.clock.setFixedTime(start + 3 * day);
  await page.reload();
  await page.getByRole('button', { name: 'Напомнить', exact: true }).first().click();
  const d = page.getByRole('dialog', { name: 'Напомнить о смете' });
  await expect(d.getByRole('textbox').first()).toHaveValue(/Здравствуйте/);
  expect((await new AxeBuilder({ page }).include('.sheet').analyze()).violations.map(v => v.id)).toEqual([]);
  await d.getByRole('button', { name: 'Копировать текст' }).click();
  await d.getByRole('button', { name: 'Готово' }).click();
  await expect(d).toBeHidden();
  await expect(page.getByRole('button', { name: 'Напомнить', exact: true })).toHaveCount(0);

  await page.clock.setFixedTime(start + 10 * day);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Напомнить', exact: true }).first()).toBeVisible();
});
