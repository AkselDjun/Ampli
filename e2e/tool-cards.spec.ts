import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { toolsGo } from './drawer';
import { houseProject, seed } from './seed';

const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

const start = async (page: Page) => {
  await seed(page, [houseProject()]);
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
};

const warm = async (page: Page) => {
  await start(page);
  await page.getByRole('button', { name: /^Тёплый пол ?,/ }).click();
  await expect(card(page, 'Тёплый пол')).toBeVisible();
};

const grid = async (page: Page) => {
  await start(page);
  await page.getByRole('button', { name: /^Параметры сети/ }).first().click();
  await page.getByRole('button', { name: /^Подключение к сети/ }).click();
  await expect(card(page, 'Подключение к сети')).toBeVisible();
};

const spill = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const cut = (page: Page, box: string) => page.locator(box).evaluate(el => [...el.querySelectorAll<HTMLElement>('.tile .lbl, .tile-s, .tv, .chip, .seg span')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));

test('тёплый пол: помещение возвращается после удаления, мощность записывается в группу', async ({ page }) => {
  await warm(page);
  const d = card(page, 'Тёплый пол');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await d.getByLabel('Свободная площадь, м²').first().fill('3,2');
  await expect(d.locator('.fl-prod').first()).toContainText('3 м²');
  await d.getByRole('button', { name: 'Записать', exact: true }).first().click();
  await expect(d.getByText('Записано', { exact: true })).toBeVisible();
  const rooms = d.getByLabel('Название помещения');
  const n = await rooms.count();
  await d.getByRole('button', { name: /^Удалить помещение/ }).first().click();
  await expect(rooms).toHaveCount(n - 1);
  await page.getByRole('button', { name: 'Вернуть' }).click();
  await expect(rooms).toHaveCount(n);
  await page.goBack();
  await expect(d).toBeHidden();
});

test('поиск неисправности: группа находится по номеру, проверенные уходят из «Не проверены»', async ({ page }) => {
  await start(page);
  await toolsGo(page, 'Поиск неисправности');
  const d = page.getByRole('dialog', { name: 'Поиск неисправности' });
  const rows = d.getByRole('list', { name: 'Группы щитка' }).getByRole('listitem');
  await expect(rows.first()).toBeVisible();
  const all = await rows.count();
  await d.getByRole('searchbox', { name: 'Найти группу' }).fill('кухня');
  await expect.poll(() => rows.count()).toBeLessThan(all);
  await rows.first().getByRole('radio', { name: 'Отключает без приборов' }).check();
  await expect(rows.first().getByLabel('Изоляция, МОм')).toBeVisible();
  await d.getByRole('searchbox', { name: 'Найти группу' }).fill('');
  await d.getByRole('button', { name: /^Не проверены/ }).click();
  await expect(rows).toHaveCount(all - 1);
  await d.getByRole('button', { name: /^С неисправностью/ }).click();
  await expect(rows).toHaveCount(1);
});

for (const width of [320, 390, 820, 1024, 1440]) test(`карточки и окна инструментов не выходят за экран на ${width} px`, async ({ page, isMobile }) => {
  test.skip(isMobile !== width < 761, 'ширина другого профиля');
  await page.setViewportSize({ width, height: 860 });
  await warm(page);
  for (const t of ['Помещения', 'Материалы', 'Проверки']) {
    await card(page, 'Тёплый пол').getByRole('tab', { name: new RegExp('^' + t) }).click();
    expect(await spill(page)).toBeLessThanOrEqual(0);
    expect(await cut(page, '#editor')).toEqual([]);
  }
  await grid(page);
  for (const t of ['Шаги', 'Данные']) {
    await card(page, 'Подключение к сети').getByRole('tab', { name: new RegExp('^' + t) }).click();
    expect(await spill(page)).toBeLessThanOrEqual(0);
    expect(await cut(page, '#editor')).toEqual([]);
  }
  await start(page);
  await toolsGo(page, 'Прикинуть цену');
  await expect(page.getByRole('dialog', { name: 'Прикинуть цену' }).getByRole('status')).toBeInViewport();
  expect(await cut(page, '.sheet:not([hidden])')).toEqual([]);
  await start(page);
  await toolsGo(page, 'Поиск неисправности');
  await expect(page.getByRole('searchbox', { name: 'Найти группу' })).toBeInViewport();
  expect(await cut(page, '.sheet:not([hidden])')).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) test(`карточки инструментов доступны, тема ${scheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  const scan = async (box: string) => (await new AxeBuilder({ page }).include(box).analyze()).violations.map(v => v.id + ': ' + v.nodes.map(x => x.target).join());
  await warm(page);
  for (const t of ['Помещения', 'Материалы', 'Проверки']) {
    await card(page, 'Тёплый пол').getByRole('tab', { name: new RegExp('^' + t) }).click();
    expect(await scan('#editor')).toEqual([]);
  }
  await grid(page);
  expect(await scan('#editor')).toEqual([]);
  await start(page);
  await toolsGo(page, 'Поиск неисправности');
  await expect(page.getByRole('searchbox', { name: 'Найти группу' })).toBeVisible();
  expect(await scan('.sheet:not([hidden])')).toEqual([]);
});

test('в замерах группа находится по названию, а «Дальше» не нужна', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/#panel/meas');
  await page.getByRole('searchbox', { name: 'Найти группу' }).fill('кухня');
  await page.getByRole('list', { name: 'Найденные группы' }).getByRole('button').first().click();
  await expect(page.locator('.pm-in input').first()).toBeFocused();
  await expect(page.locator('.pmb-dev.sel')).toBeVisible();
});

test('сравнение вариантов показывает изменённое, а остальное сворачивает', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/#estimate');
  await expect(page.locator('.est-ks')).toBeVisible();
  if (isMobile) await page.locator('details.est-f > summary').filter({ hasText: 'Варианты для заказчика' }).click();
  await page.getByRole('button', { name: 'Сравнить состав щитка' }).click();
  const d = page.getByRole('dialog', { name: 'Сравнение вариантов' });
  await d.getByRole('checkbox', { name: /Электроплита 7 кВт/ }).check();
  await expect(d.getByRole('region', { name: 'Сравнение вариантов', exact: true })).toContainText('Расчётная мощность');
  await expect(d.getByText(/^Без изменений/)).toBeVisible();
  await d.getByRole('button', { name: 'Сбросить' }).click();
  await expect(d.getByRole('checkbox', { name: /Электроплита 7 кВт/ })).not.toBeChecked();
});
