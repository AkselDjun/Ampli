import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const open = async (page: Page, theme = 'light') => {
  await page.addInitScript(t => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '9');
    localStorage.setItem('ampli-theme', t);
    for (const c of ['calc', 'build', 'docs', 'report', 'work']) localStorage.setItem('ampli-chapter-hint-' + c, '1');
  }, theme);
  await page.goto('/#report/groups');
  await expect(page.locator('.rep-kpi')).toBeVisible();
};

test('shows input usage rings and the busiest breakers first', async ({ page }) => {
  await open(page);
  const kpi = page.locator('.rep-kpi');
  await expect(kpi.getByRole('img', { name: /^Расчётная мощность .+ из .+ кВт выделенной$/ })).toBeVisible();
  await expect(kpi.getByRole('img', { name: /^Ток ввода .+ А, вводной / })).toBeVisible();
  const chart = page.getByRole('group', { name: 'Загрузка автоматов групп' });
  const values = (await chart.locator('.bars-t').allTextContents()).map(t => Number(t.replace(/\D/g, '')));
  expect(values.length).toBeGreaterThan(0);
  expect(values.every(v => v > 0)).toBe(true);
  expect(values.length).toBeLessThanOrEqual(8);
  expect([...values].sort((a, b) => b - a)).toEqual(values);
  await page.locator('.rep-chart').getByRole('button', { name: /^Все \d+$/ }).click();
  expect(await chart.getByRole('button').count()).toBe(14);
});

test('picking a bar highlights the group row in the table', async ({ page }) => {
  await open(page);
  await page.locator('.rep-chart').getByRole('button', { name: 'Потеря U', exact: true }).click();
  const bar = page.getByRole('group', { name: 'Потеря напряжения групп от предела' }).getByRole('button').first();
  const no = (await bar.locator('.bars-no').textContent())!.trim();
  await bar.focus();
  await page.keyboard.press('Enter');
  const row = page.locator('.gtab tr.gt-on');
  await expect(row).toHaveCount(1);
  await expect(row.locator('td').first()).toHaveText(no);
  await expect(row).toBeInViewport();
});

test('a room in the chart or above the table filters the groups', async ({ page }) => {
  await open(page);
  const chart = page.locator('.rep-chart');
  await chart.getByRole('button', { name: 'Помещения', exact: true }).click();
  await page.getByRole('group', { name: 'Установленная мощность по помещениям' }).getByRole('button', { name: /^Кухня / }).click();
  await expect(page.locator('.gt-rooms').getByRole('button', { name: /^Кухня/ })).toHaveAttribute('aria-pressed', 'true');
  const rows = page.locator('.gtab tbody tr');
  const n = await rows.count();
  expect(n).toBeGreaterThan(0);
  for (const z of await rows.locator('.gt-z').allTextContents()) expect(z).toBe('Кухня');
  await page.locator('.gt-rooms').getByRole('button', { name: /^Все/ }).click();
  expect(await rows.count()).toBeGreaterThan(n);
});

test('splits power by group type with labels next to the donut', async ({ page }) => {
  await open(page, 'dark');
  await page.locator('.rep-chart').getByRole('button', { name: 'Типы', exact: true }).click();
  await expect(page.getByRole('img', { name: /^Установленная мощность по типам групп: / })).toBeVisible();
  await expect(page.locator('.donut-l li')).toHaveCount(3);
});

test.describe('narrow phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test('keeps the charts inside the screen', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await open(page);
    for (const v of ['Загрузка', 'Потеря U', 'Помещения', 'Типы']) {
      await page.locator('.rep-chart').getByRole('button', { name: v, exact: true }).click();
      const over = await page.locator('.rep-chart').evaluate(el => el.scrollWidth - el.clientWidth);
      expect(over, v).toBeLessThanOrEqual(1);
    }
  });
});
