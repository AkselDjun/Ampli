import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { editorTab } from './editor';
import { NEW_DEVICE } from './state';

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const known = (page: Page, large = false) => page.addInitScript(on => {
  localStorage.setItem('ampli-onboarding-v1', 'done');
  localStorage.setItem('ampli-onboarding-fresh', '17');
  if (on) localStorage.setItem('ampli-size', 'l');
}, large);

const fresh = async (page: Page) => {
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Добро пожаловать в Ampli' })).toBeVisible();
};

test.describe('новое устройство, дом', () => {
  test.use({ storageState: NEW_DEVICE });

  test('первый запуск: новый дом открывает окно проекта с домом и Ко 0,5', async ({ page }) => {
    await fresh(page);
    await page.getByRole('button', { name: /^Новый дом/ }).click();
    const np = page.getByRole('dialog', { name: 'Новый проект' });
    await expect(np.getByRole('radio', { name: 'Частный дом' })).toBeChecked();
    await expect(np.getByLabel('Коэффициент одновременности')).toHaveValue('0,5');
    await expect(np.getByRole('button', { name: 'Далее' })).toBeVisible();
  });
});

test('удалённая группа возвращается на место кнопкой «Вернуть»', async ({ page }) => {
  await known(page);
  await page.goto('/');
  const rows = page.locator('.rows .row');
  const n = await rows.count();
  const name = await rows.nth(1).textContent();
  await rows.nth(1).click();
  await page.getByRole('button', { name: 'Удалить группу', exact: true }).click();
  await expect(rows).toHaveCount(n - 1);
  await page.locator('.toast').getByRole('button', { name: 'Вернуть' }).click();
  await expect(rows).toHaveCount(n);
  await expect(rows.nth(1)).toHaveText(name ?? '');
});

test.describe('новое устройство, квартира', () => {
  test.use({ storageState: NEW_DEVICE });

  test('шаблон помечает типовую длину, а пустой щиток предлагает начать', async ({ page }) => {
    await fresh(page);
    await page.getByRole('button', { name: /^Новая квартира/ }).click();
    const np = page.getByRole('dialog', { name: 'Новый проект' });
    await np.getByRole('radio', { name: /^Вручную/ }).check();
    await np.getByRole('radio', { name: /Пустой проект/ }).check();
    await np.getByRole('button', { name: 'Создать проект' }).click();
    await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: /^Щиток/ }).click();
    const panel = page.getByRole('dialog', { name: 'Щиток' });
    await expect(panel.locator('.pnl-board')).toHaveCount(0);
    await panel.getByRole('button', { name: 'Добавить группу' }).click();
    await editorTab(page, 'Линия и аппарат');
    await expect(page.getByText('Длина типовая, не измерена')).toBeVisible();
    await page.getByRole('button', { name: /^Подтвердить/ }).click();
    await expect(page.getByText('Длина типовая, не измерена')).toBeHidden();
  });
});

test('смета показывает ориентировочный итог одним нажатием', async ({ page }) => {
  await known(page);
  await page.goto('/#estimate');
  const d = page.getByRole('dialog', { name: 'Смета' });
  await d.getByRole('button', { name: 'Показать ориентировочные цены' }).click();
  await expect(d.locator('.est-ks')).toContainText('ориентировочно, декабрь 2026');
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe('крупный режим, ' + scheme, () => {
    test.use({ colorScheme: scheme });

    test.describe('новое устройство', () => {
      test.use({ storageState: NEW_DEVICE });

      test('приветствие без нарушений доступности', async ({ page }) => {
        await fresh(page);
        await page.waitForTimeout(500);
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        expect(axe.violations.map(v => v.id)).toEqual([]);
      });
    });

    test('крупные кнопки и текст без прокрутки вбок и нарушений доступности', async ({ page }) => {
      test.setTimeout(60000);
      await known(page, true);
      for (const hash of ['', '#panel/meas', '#estimate', '#work/walk']) {
        await page.goto('about:blank');
        await page.goto('/' + hash);
        await expect(page.locator('.rows .row').first()).toBeAttached();
        if (hash) await expect(page.getByRole('dialog').locator('.ks, .walk-sum').first()).toBeVisible();
        expect(await sideways(page), hash).toBeLessThanOrEqual(1);
        const low = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.btn,.step,.seg label')].filter(e => e.checkVisibility() && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 55.5).map(e => e.className + ' ' + (e.textContent ?? '').slice(0, 30)));
        expect(low, hash).toEqual([]);
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        expect(axe.violations.map(v => v.id + ': ' + v.nodes.map(x => x.target.join(' ')).join(', ')), hash).toEqual([]);
      }
    });
  });
}

test('крупный режим включается в «Моих данных» и переживает перезагрузку', async ({ page }) => {
  await known(page);
  await page.goto('/');
  await page.getByRole('button', { name: /^Мои данные/ }).click();
  const my = page.getByRole('dialog', { name: 'Мои данные' });
  await my.getByRole('button', { name: /^Вид и версия/ }).click();
  await my.getByRole('radio', { name: 'Крупно' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-size', 'l');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-size', 'l');
});
