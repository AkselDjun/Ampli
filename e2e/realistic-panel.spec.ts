import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

const openPanel = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Щиток' }).click();
  const pane = page.getByRole('region', { name: 'Аппараты щитка' });
  await expect(pane.getByRole('button', { name: /УЗО .*: Кухня\./ })).toBeVisible();
  return pane;
};

for (const theme of ['light', 'dark'] as const) {
  test(`без крышки видны шины N каждого УЗО и шина PE с запасом отверстий 20 %, ${theme === 'dark' ? 'тёмная' : 'светлая'} тема`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    const pane = await openPanel(page);
    await expect(pane.getByRole('img', { name: 'Шина N · Кухня: занято 6 из 8 отверстий' })).toBeVisible();
    await expect(pane.getByRole('img', { name: /^Шина N ввода: занято/ })).toBeVisible();
    await expect(pane.getByRole('img', { name: /^Шина N · Ванная: занято/ })).toBeVisible();
    await expect(pane.getByRole('img', { name: /^Шина PE: занято 15 из 20 отверстий$/ })).toBeVisible();
    await pane.getByRole('button', { name: 'Поставить крышку' }).click();
    await expect(pane.getByRole('img', { name: /^Шина/ })).toHaveCount(0);
    await pane.getByRole('button', { name: 'Снять крышку' }).click();
    await expect(pane.getByRole('img', { name: /^Шина PE/ })).toBeVisible();
  });

  test(`щиток с аппаратами, проводами и шинами проходит axe, ${theme === 'dark' ? 'тёмная' : 'светлая'} тема`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const pane = await openPanel(page);
    await expect(pane.getByRole('img', { name: /^Шина PE/ })).toBeVisible();
    const res = await new AxeBuilder({ page }).include('.pane-panel:not(.mini)').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(res.violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).slice(0, 3).join(', '))).toEqual([]);
  });
}

test('кнопка автомата называет номинал и группу для чтения с экрана', async ({ page }) => {
  const pane = await openPanel(page);
  await expect(pane.getByRole('button', { name: /^C16 \. 03 Розетки: гостиная, .*Открыть группу/ })).toBeVisible();
  await expect(pane.getByRole('button', { name: /^C50 Ввод\. Вводной автомат C50\. Показать связанные аппараты$/ })).toBeVisible();
});
