import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const card = (page: Page) => page.getByRole('region', { name: 'Старая проводка' });
const net = (page: Page) => page.getByRole('region', { name: 'Параметры сети' });
const spill = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

const openOld = async (page: Page) => {
  await page.locator('.nrow').first().click();
  await net(page).getByRole('tab', { name: 'Проводка групп' }).click();
  await net(page).getByRole('button', { name: /^Старая проводка/ }).click();
  await expect(card(page)).toBeVisible();
};

const listTop = (page: Page) => page.evaluate(() => (document.querySelector('.rows')?.getBoundingClientRect().top ?? 0) - (document.querySelector('.nrow')?.getBoundingClientRect().top ?? 0));

const answer = async (page: Page) => {
  await card(page).getByRole('radio', { name: 'Алюминий' }).check();
  await card(page).getByRole('radio', { name: '2,5' }).check();
  await card(page).getByRole('radio', { name: 'Перемычка' }).check();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
});

test('старая проводка открывается карточкой рядом со списком и щитком', async ({ page, isMobile }) => {
  test.skip(isMobile, 'три колонки только на компьютере');
  await openOld(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.col-res .rail').first()).toBeVisible();
  const row = page.locator('.orow');
  await expect(row).toContainText('Не обследована');
  const y = await listTop(page);
  await answer(page);
  await expect(row).toContainText('Заменить');
  expect(await listTop(page)).toBe(y);
  await page.locator('.rows .row').nth(2).click();
  await expect(card(page)).toBeHidden();
  await expect(row).toBeVisible();
});

test('кнопка «Назад» браузера ведёт в параметры сети, затем к списку', async ({ page }) => {
  await openOld(page);
  await page.goBack();
  await expect(net(page).getByRole('tab', { name: 'Проводка групп' })).toHaveAttribute('aria-selected', 'true');
  await page.waitForFunction(() => (window.history.state as { ampliLayer?: boolean } | null)?.ampliLayer);
  await page.goBack();
  await expect(net(page)).toBeHidden();
  await expect(page.locator('.rows .row').first()).toBeVisible();
});

for (const width of [320, 390, 820, 1024, 1440]) {
  test(`карточка старой проводки не выходит за экран на ${width} px`, async ({ page, isMobile }) => {
    test.skip(isMobile !== width < 761, 'ширина другого профиля');
    await page.setViewportSize({ width, height: 860 });
    await page.evaluate(() => { document.body.style.letterSpacing = '.02em'; });
    await openOld(page);
    await answer(page);
    await card(page).getByRole('tab', { name: 'Замечания' }).click();
    await card(page).getByRole('button', { name: /Оплавление изоляции/ }).click();
    for (const t of ['Осмотр', 'Замечания', 'Вывод']) {
      await card(page).getByRole('tab', { name: t }).click();
      expect(await spill(page)).toBeLessThanOrEqual(0);
      const cut = await card(page).evaluate(el => [...el.querySelectorAll<HTMLElement>('.seg span, .tile .lbl, .tile-s, .tv, .nc-l small, .btn')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
      expect(cut).toEqual([]);
    }
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`карточка старой проводки доступна, тема ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await openOld(page);
    await answer(page);
    await card(page).getByRole('tab', { name: 'Замечания' }).click();
    await card(page).getByRole('button', { name: /Оплавление изоляции/ }).click();
    for (const t of ['Осмотр', 'Замечания', 'Вывод']) {
      await card(page).getByRole('tab', { name: t }).click();
      const { violations } = await new AxeBuilder({ page }).include('#editor').include('.orow').analyze();
      expect(violations.map(v => v.id + ': ' + v.nodes.map(n => n.target).join())).toEqual([]);
    }
  });
}
