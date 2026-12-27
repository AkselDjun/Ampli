import { expect, test } from '@playwright/test';
import { toolsGo } from './drawer';
import { go } from './nav';
import { flatProject, houseProject, seed, settled } from './seed';

test('окно подписи открывается поверх шапки страницы', async ({ page }) => {
  await seed(page, [flatProject()]);
  await page.goto('/');
  await go(page, 'Приёмка');
  await page.getByRole('tab', { name: /^Документы/ }).click();
  await page.locator('summary', { hasText: 'Подписи на экране' }).click();
  await page.getByRole('button', { name: 'Подписать', exact: true }).first().click();
  const pad = page.getByRole('dialog', { name: /^Подпись: / });
  await settled(page);
  const close = pad.getByRole('button', { name: 'Закрыть' }).first();
  await expect(close).toBeVisible();
  const top = await close.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  });
  expect(top).toBe(true);
});

test('повреждённая короткая ссылка объясняет, что случилось', async ({ page }) => {
  await seed(page, [flatProject()]);
  await page.goto('/#v=broken');
  await expect(page.getByText(/^Ссылка повреждена или обрезана/)).toBeVisible();
});

test.describe('на телефоне', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(!isMobile, 'раскладка телефона');
  });

  test('карточка замеров закрывается и открывается нажатием на автомат', async ({ page }) => {
    await seed(page, [houseProject()]);
    await page.goto('/');
    await go(page, 'Замеры на щитке');
    const card = page.locator('.pm');
    await expect(card).toBeVisible();
    await page.getByRole('button', { name: 'Скрыть замеры группы' }).click();
    await expect(card).toBeHidden();
    await page.locator('button.pmb-dev').first().click();
    await expect(card).toBeVisible();
  });

  test('настройки плана сворачиваются и отдают место плану', async ({ page }) => {
    await seed(page, [flatProject()]);
    await page.goto('/');
    await toolsGo(page, /^План квартиры/);
    const d = page.getByRole('dialog', { name: 'План квартиры' });
    await d.getByLabel('Ширина, м').fill('8');
    await d.getByLabel('Длина, м').fill('6');
    await d.getByRole('button', { name: 'Открыть чистый лист' }).click();
    const grip = d.locator('.fp-grip');
    await expect(grip).toBeVisible();
    const height = () => d.locator('.fp-side').evaluate(el => el.getBoundingClientRect().height);
    if (await grip.getAttribute('aria-expanded') === 'true') await grip.click();
    await expect(grip).toHaveAttribute('aria-expanded', 'false');
    await settled(page);
    const small = await height();
    await grip.click();
    await expect(grip).toHaveAttribute('aria-expanded', 'true');
    await settled(page);
    expect(await height()).toBeGreaterThan(small + 80);
  });

  test('«Проекты» начинаются со списка, сводка стоит под ним', async ({ page }) => {
    await seed(page, [flatProject(), houseProject()]);
    await page.goto('/');
    await go(page, 'Проекты');
    const list = await page.getByRole('list', { name: 'Проекты' }).boundingBox();
    const sum = await page.getByRole('region', { name: 'Сводка по объектам' }).boundingBox();
    expect(list && sum && list.y < sum.y).toBe(true);
  });
});
