import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Щиток' });
const panel = (page: Page) => sheet(page).getByRole('tabpanel', { name: 'Сборка' });
const stage = (page: Page) => panel(page).getByRole('region', { name: /^Схема щитка/ });
const counter = (page: Page) => panel(page).getByText(/^Шаг \d+ из \d+$/);
const title = (page: Page) => panel(page).locator('.bv-tt');
const toc = (page: Page) => panel(page).getByRole('navigation', { name: 'Порядок сборки' });

const pick = async (page: Page, name: RegExp) => {
  await expect(toc(page)).toBeVisible();
  const btn = toc(page).locator('.bv-toc-btn');
  if (await btn.isVisible()) await btn.click();
  const list = toc(page).locator('.bv-list');
  const grp = list.getByRole('button', { name: /Кабели групп/ });
  if (/Г\d+ · /.test(name.source) && await grp.getAttribute('aria-expanded') === 'false') await grp.click();
  await list.getByRole('button', { name }).click();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '7');
    for (const c of ['calc', 'build', 'docs']) localStorage.setItem('ampli-chapter-hint-' + c, '1');
    localStorage.setItem('ampli-section-hint-steps', '1');
    const w = window as unknown as { printed: number };
    w.printed = 0;
    window.print = () => { w.printed += 1; };
  });
});

const total = async (page: Page): Promise<number> => Number((await counter(page).textContent())?.split(' из ')[1]);

const swipe = async (el: Locator, dx: number) => {
  const box = await el.boundingBox();
  if (!box) throw new Error('no box');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await el.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: y });
  await el.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x + dx, clientY: y + 4 });
};

test('шаги сборки идут от корпуса к кабелям групп и листаются кнопками, стрелками и пальцем', async ({ page }) => {
  await page.goto('/#panel/steps');
  await expect(counter(page)).toHaveText(/^Шаг 1 из \d+$/);
  await expect(title(page)).toHaveText('Корпус и DIN-рейки');
  await sheet(page).getByRole('button', { name: 'Назад' }).click();
  await expect(title(page)).toHaveText('Весь щиток');
  await sheet(page).getByRole('button', { name: 'Собрать по шагам' }).click();
  await sheet(page).getByRole('button', { name: 'Следующий шаг' }).click();
  await expect(title(page)).toHaveText('Вводной автомат');
  await expect(panel(page)).toContainText('Поставьте вводной автомат C');
  await stage(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText(/^Шаг 3 из/);
  await page.keyboard.press('ArrowLeft');
  await expect(counter(page)).toHaveText(/^Шаг 2 из/);
  await swipe(stage(page), -120);
  await expect(counter(page)).toHaveText(/^Шаг 3 из/);
  await swipe(stage(page), 120);
  await expect(counter(page)).toHaveText(/^Шаг 2 из/);
  await page.keyboard.press('End');
  await expect(title(page)).toHaveText('Проверка перед включением');
  await expect(sheet(page).getByRole('button', { name: 'К обзору щитка' })).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
});

test('шаг группы называет сечение, автомат и шины N и PE и подсвечивает новое', async ({ page }) => {
  await page.goto('/#panel/steps');
  await pick(page, /Г1 · /);
  await expect(title(page)).toHaveText(/^Г1 · /);
  await expect(panel(page)).toContainText(/Провод \d+(,\d+)? мм², L на автомат [BCD]\d+ Г1, N на шину N · .+, PE на шину PE\./);
  await expect(panel(page).getByRole('listitem').filter({ hasText: 'PE жёлто-зелёный: шина PE' })).toBeVisible();
  const svg = stage(page).getByRole('img');
  await expect(svg).toHaveAccessibleName(/^Шаг \d+ из \d+: Г1 · /);
  const framed = await svg.getAttribute('viewBox');
  const whole = panel(page).getByRole('button', { name: 'Показать целиком' });
  await whole.click();
  await expect(whole).toHaveAttribute('aria-pressed', 'true');
  await expect(svg).not.toHaveAttribute('viewBox', framed ?? '');
});

test('оглавление отмечает сделанные шаги, а «Весь щиток» возвращает к схеме и таблицам', async ({ page }) => {
  await page.goto('/#panel/assembly');
  await expect(title(page)).toHaveText('Весь щиток');
  await expect(panel(page).locator('summary').filter({ hasText: 'Подключение групп' })).toBeVisible();
  await pick(page, /Шины N и PE/);
  await expect(title(page)).toHaveText('Шины N и PE');
  await expect(panel(page).getByRole('region', { name: 'Шины N и PE', exact: true })).toContainText('Шина PE');
  await expect(toc(page).locator('.bv-list').getByRole('button', { name: /сделано/, includeHidden: true })).toHaveCount(await counter(page).textContent().then(t => Number(t?.match(/Шаг (\d+)/)?.[1]) - 1));
  await pick(page, /^Весь щиток$/);
  await expect(title(page)).toHaveText('Весь щиток');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
});

test('шаги печатаются по листу на шаг', async ({ page }) => {
  await page.goto('/#panel/steps');
  const n = await total(page);
  await sheet(page).getByRole('button', { name: 'Печать шагов' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  const pages = page.locator('.printdoc .bs-page');
  await expect(pages).toHaveCount(n);
  await expect(pages.first().locator('h2')).toHaveText('Шаг 1 из ' + n + '. Корпус и DIN-рейки');
  await expect(pages.last().locator('h2')).toHaveText('Шаг ' + n + ' из ' + n + '. Проверка перед включением');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`сборка по шагам доступна, тема ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/#panel/steps');
    await expect(counter(page)).toBeVisible();
    await sheet(page).getByRole('button', { name: 'Следующий шаг' }).click();
    const res = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(res.violations.map(v => v.id + ': ' + v.nodes.map(x => x.target.join(' ')).join(', '))).toEqual([]);
  });
}
