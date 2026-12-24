import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { go } from './nav';

const chartView = async (page: Page) => {
  const view = page.getByRole('radio', { name: 'График' });
  if (await view.count()) await view.check();
};

const open = async (page: Page, theme = 'light') => {
  await page.addInitScript(t => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '10');
    localStorage.setItem('ampli-theme', t);
  }, theme);
  await page.goto('/#work/calc');
  await expect(page.locator('.rep-kpi')).toBeVisible();
  await chartView(page);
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

const openHouseSample = async (page: Page) => {
  await page.goto('/');
  await go(page, 'Проекты');
  await page.getByRole('button', { name: /Файл и примеры/ }).click();
  await page.getByRole('menuitem', { name: /частного дома/ }).click();
  await expect(page.getByRole('button', { name: /^Проект: Пример: частный дом/ })).toBeVisible();
};

const span = async (page: Page, selector: string) => {
  const b = (await page.locator(selector).boundingBox())!;
  return { left: Math.round(b.x), right: Math.round(b.x + b.width), top: b.y, bottom: b.y + b.height };
};

for (const width of [1000, 1024, 1199, 1200, 1280, 1440, 1920]) {
  test(`keeps the calculation page on one grid at ${width} px`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop layout');
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    for (const sample of ['flat', 'house']) {
      if (sample === 'house') {
        await openHouseSample(page);
        await page.evaluate(() => { location.hash = '#work/calc'; });
        await expect(page.locator('.rep-kpi')).toBeVisible();
      }
      const table = page.getByRole('region', { name: 'Таблица групп' });
      const cut = await table.evaluate(el => el.querySelector('table')!.getBoundingClientRect().right - el.getBoundingClientRect().right);
      expect(cut, sample).toBeLessThanOrEqual(0);
      const main = await span(page, '.rep-groups .rep-main');
      const box = (await table.boundingBox())!;
      expect(Math.round(box.x + box.width), sample).toBe(main.right);
      const chart = await span(page, '.rep-chart');
      const bases = await span(page, '.rep-bases');
      expect(chart.right, sample).toBe(bases.right);
      expect(main.left, sample).toBe(bases.left);
      if (width >= 1200) {
        expect(main.right, sample).toBeLessThan(chart.left);
      } else {
        expect(chart.left, sample).toBe(main.left);
        expect(chart.bottom, sample).toBeLessThan(main.top);
      }
    }
  });
}
