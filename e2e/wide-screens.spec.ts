import { expect, test, type Locator, type Page } from '@playwright/test';
import { go } from './nav';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('нет размеров');
  return b;
};

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

const sizes = [
  { width: 1920, height: 1080, listMax: 900 },
  { width: 2560, height: 1440, listMax: 1060 },
  { width: 3440, height: 1440, listMax: 1060 }
];

for (const theme of ['light', 'dark'] as const) {
  for (const size of sizes) {
    test(`широкий экран ${size.width}×${size.height}, ${theme === 'dark' ? 'тёмная' : 'светлая'} тема: список групп не растягивается, карточка и щиток получают место`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'широкие мониторы только на компьютере');
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/');
      await page.getByRole('button', { name: /^Группа \d+/ }).nth(2).click();

      const list = await box(page.getByRole('region', { name: 'Группы линий' }));
      const ed = await box(page.getByRole('region', { name: 'Редактор группы' }));
      const res = page.getByRole('complementary', { name: 'Итоги расчёта' });
      const side = await box(res);

      expect(list.width).toBeLessThanOrEqual(size.listMax);
      expect(ed.width).toBeGreaterThanOrEqual(470);
      expect(side.width).toBeGreaterThanOrEqual(400);
      expect(ed.x).toBeGreaterThanOrEqual(list.x + list.width);
      expect(side.x).toBeGreaterThanOrEqual(ed.x + ed.width);
      await expect(res.getByRole('heading', { name: 'Щиток' })).toBeVisible();
      await expect(res.getByRole('heading', { name: 'Что сделать' })).toBeVisible();
      expect(await noSideScroll(page)).toBe(true);
    });
  }
}

test('щиток на широком экране: состав щитка стоит справа от рейки, а не под ней', async ({ page, isMobile }) => {
  test.skip(isMobile, 'широкие мониторы только на компьютере');
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Щиток' }).click();
  const res = page.getByRole('dialog', { name: 'Щиток' });
  const rail = await box(res.getByRole('button', { name: /Открыть группу/ }).first());
  const list = await box(res.getByRole('list', { name: 'Состав щитка' }));
  expect(list.x).toBeGreaterThan(rail.x + rail.width);
  expect(list.y).toBeLessThan(rail.y + rail.height);
  expect(await noSideScroll(page)).toBe(true);
});

test('щиток на 1440 px: состав щитка свёрнут под рейкой', async ({ page, isMobile }) => {
  test.skip(isMobile, 'раскладка компьютера');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Щиток' }).click();
  const res = page.getByRole('dialog', { name: 'Щиток' });
  const rail = await box(res.getByRole('button', { name: /Открыть группу/ }).first());
  await expect(res.getByRole('list', { name: 'Состав щитка' })).toBeHidden();
  await res.getByText(/^Состав щитка: \d+/).click();
  const list = await box(res.getByRole('list', { name: 'Состав щитка' }));
  expect(list.y).toBeGreaterThan(rail.y + rail.height);
});

test('кнопка «Старая проводка» в параметрах сети с иконкой обычного размера', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto('/');
  await go(page, 'Параметры сети');
  const net = page.getByRole('region', { name: 'Параметры сети' });
  await net.getByRole('tab', { name: 'Проводка групп' }).click();
  const old = net.getByRole('button', { name: /Старая проводка/ });
  await expect(old).toBeVisible();
  expect((await box(old)).height).toBeLessThanOrEqual(96);
});
