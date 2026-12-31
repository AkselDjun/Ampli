import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { go } from './nav';
import { settled } from './seed';

const app = (name: string, w: number) => ({ id: 'a' + w, name, w, n: 1 });
const line = (id: string, name: string, type: string, a: ReturnType<typeof app>) => ({ id, name, type, phase: 'L1', len: 10, apps: [a] });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(([lines]) => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '18');
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const p = { schema: 10, id: 'old', name: 'Квартира на Сурганова', address: 'Минск, Сурганова 24', client: 'Петров', author: '', created: Date.UTC(2026, 10, 20), updated: Date.UTC(2026, 10, 25), sample: false, cfg: { supply: 1, prot: 'rcd' }, lines };
    localStorage.setItem('ampli-v1', JSON.stringify({ cur: 'old', list: [p] }));
  }, [[line('l1', 'Розетки кухни', 'socket', app('Чайник', 2000)), line('l2', 'Бойлер', 'power', app('Водонагреватель', 2100))]]);
});

const openCard = async (page: Page, isMobile: boolean) => {
  await page.goto('/');
  await go(page, 'Проекты');
  if (isMobile) {
    await page.getByRole('button', { name: 'Действия: Квартира на Сурганова', exact: true }).click();
    await page.getByRole('menuitem', { name: /Карточка объекта/ }).click();
  }
  return page.getByRole('region', { name: 'Новая редакция норм' });
};

test('проект, начатый до изменения норм, показывает затронутые группы и отметку «учтено»', async ({ page, isMobile }, info) => {
  const box = await openCard(page, isMobile);
  const sheet = page.getByRole('dialog', { name: 'Проекты' });
  const chip = sheet.locator('.pjh-chips').getByText('Новая редакция норм');
  await expect(chip).toBeVisible();
  await expect(sheet.locator('.pjh-list')).toContainText('Новые нормы');
  await expect(box).toContainText('изменение № 2 к СН 4.04.01-2019, п. 14.4');
  await expect(box.getByRole('listitem')).toHaveText(['02Бойлер']);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await settled(page);
    const r = await new AxeBuilder({ page }).include('.pjh-card').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations).toEqual([]);
    await info.attach(scheme, { body: await page.screenshot({ path: info.outputPath(scheme + '.png') }), contentType: 'image/png' });
  }
  await box.getByRole('button', { name: 'Отметить как учтённое' }).click();
  await expect(box).toBeHidden();
  await expect(chip).toBeHidden();
  await page.waitForTimeout(700);
  await page.reload();
  await go(page, 'Проекты');
  await expect(sheet.getByRole('list', { name: 'Проекты' })).toContainText('Квартира на Сурганова');
  await expect(sheet.getByRole('list', { name: 'Проекты' })).not.toContainText('Новые нормы');
});

test('из карточки объекта открывается затронутая группа', async ({ page, isMobile }) => {
  const box = await openCard(page, isMobile);
  await box.getByRole('button', { name: /Бойлер/ }).click();
  await expect(page.getByRole('dialog', { name: 'Проекты' })).toBeHidden();
  await expect(page.locator('.ed').getByText(/подключают неразъёмно, без вилки и розетки/).first()).toBeVisible();
});
