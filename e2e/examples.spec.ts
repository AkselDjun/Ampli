import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SAMPLE_NAME, sampleProject } from '../src/test/demo';
import { go } from './nav';
import { NEW_DEVICE } from './state';

const HOUSE = 'Пример: дом с нуля';
const FLAT = 'Пример: трёхкомнатная квартира с нуля';
const PART = 'Пример: частичный ремонт двушки';

test.use({ storageState: NEW_DEVICE });

const errors = (page: Page): string[] => {
  const list: string[] = [];
  page.on('pageerror', e => list.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') list.push(m.text());
  });
  return list;
};

const quiet = (page: Page, more: Record<string, string> = {}) => page.addInitScript(d => {
  if (window !== window.top || location.protocol === 'about:' || localStorage.getItem('e2e-ready')) return;
  for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v);
}, { 'e2e-ready': '1', 'ampli-onboarding-v1': 'done', 'ampli-stats': 'no', ...Object.fromEntries(['walk', 'estimate', 'steps', 'library'].map(k => ['ampli-section-hint-' + k, '1'])), ...more });

const current = (page: Page, name: string) => expect(page.getByRole('button', { name: new RegExp('^Проект: ' + name) })).toBeVisible();
const hub = async (page: Page) => {
  await go(page, 'Проекты');
  return page.getByRole('dialog', { name: 'Проекты' });
};
const openExample = async (page: Page, name: string) => {
  const sheet = await hub(page);
  await sheet.getByRole('button', { name: 'Действия: ' + name, exact: true }).click();
  await page.getByRole('menuitem', { name: 'Открыть', exact: true }).click();
  await current(page, name);
};
const files = async (page: Page, item: RegExp) => {
  await page.getByRole('button', { name: 'Файл и примеры' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};
const at = async (page: Page, hash: string) => {
  await page.goto('about:blank');
  await page.goto('/' + hash);
};
const clean = async (page: Page, where: string) => {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', ')), where).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), where).toBeLessThanOrEqual(1);
};

test('на новом устройстве лежат три примера и переживают перезагрузку', async ({ page }) => {
  const errs = errors(page);
  await quiet(page);
  await page.goto('/');
  await current(page, FLAT);
  await expect(page.getByText(/^Учебный пример, замечания/).locator('visible=true')).toHaveCount(1);
  await page.reload();
  await current(page, FLAT);
  const sheet = await hub(page);
  for (const name of [HOUSE, FLAT, PART]) await expect(sheet.getByRole('button', { name: 'Действия: ' + name, exact: true })).toBeVisible();
  expect(errs).toEqual([]);
});

test('прежний нетронутый пример заменяется, его копию можно вернуть, свой проект остаётся', async ({ page }) => {
  const old = { ...sampleProject(), id: 'old-flat' };
  const own = { ...sampleProject(), id: 'own', name: 'Моя квартира', sample: false };
  await quiet(page, { 'ampli-v1': JSON.stringify({ cur: own.id, list: [own, old] }) });
  await page.goto('/');
  await current(page, 'Моя квартира');
  const sheet = await hub(page);
  await expect(sheet.getByRole('button', { name: 'Действия: ' + HOUSE, exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Действия: Моя квартира', exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Действия: ' + SAMPLE_NAME, exact: true })).toHaveCount(0);
  await files(page, /^Автокопии/);
  await page.getByRole('button', { name: 'Вернуть прежние примеры' }).click();
  await expect(sheet.getByRole('button', { name: 'Действия: ' + SAMPLE_NAME, exact: true })).toBeAttached();
});

test('примеры удаляются и создаются заново одной кнопкой', async ({ page }) => {
  await quiet(page);
  await page.goto('/');
  const sheet = await hub(page);
  await files(page, /^Удалить примеры/);
  await expect(sheet.getByRole('button', { name: 'Действия: ' + HOUSE, exact: true })).toHaveCount(0);
  await files(page, /^Создать примеры/);
  for (const name of [HOUSE, FLAT, PART]) await expect(sheet.getByRole('button', { name: 'Действия: ' + name, exact: true })).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  for (const [name, hashes] of [
    [HOUSE, ['', '#panel', '#panel/steps', '#panel/meas', '#estimate', '#work/walk', '#work/docs', '#work/calc']],
    [FLAT, ['', '#panel', '#estimate', '#work/docs', '#shop/ask']]
  ] as const) {
    test(`${name}: разделы открываются без ошибок и нарушений доступности, тема ${theme}`, async ({ page }) => {
      test.setTimeout(90000);
      const errs = errors(page);
      await quiet(page, { 'ampli-theme': theme });
      await page.goto('/');
      if (name === FLAT) await current(page, FLAT);
      else await openExample(page, name);
      for (const hash of hashes) {
        await at(page, hash);
        if (hash) await expect(page.getByRole('dialog').first()).toBeVisible();
        else await expect(page.getByRole('region', { name: 'Группы линий' })).toBeVisible();
        await page.waitForFunction(() => !document.getAnimations().some(a => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity));
        await clean(page, hash);
      }
      expect(errs).toEqual([]);
    });
  }

  test(`${PART}: пять вкладок открываются без ошибок и нарушений доступности, тема ${theme}`, async ({ page }) => {
    test.setTimeout(60000);
    const errs = errors(page);
    await quiet(page, { 'ampli-theme': theme });
    await page.goto('/');
    await openExample(page, PART);
    for (const [tab, title] of [['Работы', 'Кухня или комната'], ['Щиток', 'Щиток'], ['Решение', 'Решение'], ['Порядок', 'Порядок работ'], ['Отчёт', 'Отчёт']]) {
      await page.getByRole('navigation').getByRole('button', { name: new RegExp('^' + tab) }).click();
      await expect(page.getByRole('heading', { name: title, exact: true }).first()).toBeVisible();
      await clean(page, tab);
    }
    expect(errs).toEqual([]);
  });
}

test('план и 3D открываются на обоих этажах дома', async ({ page }) => {
  test.setTimeout(90000);
  await quiet(page);
  await page.goto('/');
  await openExample(page, HOUSE);
  await at(page, '#plan');
  const plan = page.getByRole('dialog', { name: 'План дома' });
  await plan.getByRole('radio', { name: '3D' }).click({ force: true });
  await expect(plan.getByRole('radio', { name: '3D' })).toBeChecked();
  await expect(plan.getByText(/^Помещений:/)).toBeVisible();
  await plan.getByRole('button', { name: '2 этаж', exact: true }).click();
  await expect(plan.getByRole('option', { name: 'Гостевая' })).toBeAttached();
});

test('пример ничего не отправляет наружу', async ({ page }) => {
  const out: string[] = [];
  page.on('request', r => {
    if (!r.url().startsWith('http://localhost') && /^https?:/.test(r.url())) out.push(r.url());
  });
  await quiet(page);
  await page.goto('/');
  await current(page, FLAT);
  await at(page, '#shop/ask');
  await expect(page.getByText(/заявки никуда не отправляются/)).toBeVisible();
  await expect(page.getByRole('list').getByText('Учебный магазин «Фаза»')).toBeVisible();
  await expect(page.getByRole('button', { name: /Запросить цены|Создать заявку/ })).toHaveCount(0);
  expect(out).toEqual([]);
});

test('учебные уведомления видны у открытого примера и не дают числа на колокольчике', async ({ page }) => {
  const errs = errors(page);
  await quiet(page);
  await page.goto('/');
  await current(page, FLAT);
  const bell = page.getByRole('button', { name: /^Уведомления/ });
  const lesson = page.getByRole('dialog', { name: 'Уведомления' }).getByRole('region', { name: /Учебные уведомления/ });
  await bell.click();
  await expect(lesson.getByText('Завтра в 10:00 закупка')).toBeVisible();
  await expect(bell).toHaveAccessibleName('Уведомления');
  await clean(page, 'уведомления примера');
  await page.keyboard.press('Escape');
  await openExample(page, HOUSE);
  await bell.click();
  await expect(lesson.getByRole('heading', { name: /Смета устарела$/ })).toBeVisible();
  await lesson.getByRole('button', { name: /^Открыть группу: Проверить коробку/ }).click();
  await expect(page.getByRole('dialog', { name: 'Уведомления' })).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Название группы' })).toHaveValue('Розетки: терраса и двор');
  expect(errs).toEqual([]);
});
