import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { flatProject, houseProject, seed, settled } from './seed';

const VIEWS = ['Внешний вид', 'Монтаж', 'Схема'] as const;

const open = async (page: Page, house = true, theme: 'light' | 'dark' = 'light') => {
  await seed(page, [house ? houseProject() : flatProject()], { theme });
  await page.addInitScript(() => localStorage.setItem('ampli-backup-at', String(Date.now())));
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.goto('/#panel');
  await expect(page.getByRole('radio', { name: 'Внешний вид' })).toBeChecked();
  await settled(page);
};

const find = async (page: Page, q: string) => {
  await page.getByRole('searchbox', { name: 'Найти линию или аппарат' }).fill(q);
  await page.keyboard.press('Enter');
};

const card = (page: Page) => page.getByRole('region', { name: 'Табло щитка' });

test('выбранный аппарат остаётся выбранным во внешнем виде, монтаже и схеме', async ({ page }) => {
  await open(page);
  await find(page, '03');
  await expect(card(page).getByRole('region', { name: 'Розетки: спальни' })).toBeVisible();
  for (const v of VIEWS) {
    await page.getByRole('radio', { name: v }).check();
    await expect(card(page).getByRole('region', { name: 'Розетки: спальни' })).toBeVisible();
  }
  await expect(page.getByRole('region', { name: 'Однолинейная схема, прокручивается' })).toBeInViewport();
});

test('цепь в карточке ведёт от группы к УЗО и вводному автомату', async ({ page }) => {
  await open(page);
  await find(page, '03');
  await card(page).getByRole('button', { name: 'УЗО «Комнаты»' }).click();
  await expect(card(page).getByText(/^Защищает \d+ групп/)).toBeVisible();
  await card(page).getByRole('button', { name: /^Ввод C/ }).click();
  await expect(card(page).getByRole('region', { name: 'Вводной автомат' })).toBeVisible();
  await expect(card(page).getByText('Это не показания приборов')).toBeVisible();
});

test('поиск находит линию по прибору и говорит, если ничего нет', async ({ page }) => {
  await open(page, false);
  const box = page.getByRole('searchbox', { name: 'Найти линию или аппарат' });
  await box.fill('кофемашина');
  await page.getByRole('list', { name: 'Найденные аппараты' }).getByRole('button', { name: /Розетки: кухня/ }).click();
  await expect(card(page).getByText('Чайник, Кофемашина, Тостер')).toBeVisible();
  await box.fill('экскаватор');
  await expect(page.getByText('Ничего не нашлось. Попробуйте помещение, прибор или номер группы.')).toBeVisible();
});

test('масштаб меняется кнопками и возвращается к целому щитку', async ({ page }) => {
  await open(page);
  for (const v of VIEWS) {
    await page.getByRole('radio', { name: v }).check();
    const now = page.getByRole('button', { name: /^Масштаб \d+ %/ });
    await now.click();
    await expect(now).toHaveText('100%');
    await page.getByRole('button', { name: 'Увеличить', exact: true }).click();
    await expect(now).toHaveText('135%');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('монтажная схема двигается мышью', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'на телефоне схему двигает палец');
  await open(page);
  await page.getByRole('radio', { name: 'Монтаж' }).check();
  await page.getByRole('button', { name: 'Увеличить', exact: true }).click();
  const box = page.getByRole('region', { name: 'Монтажная схема, прокручивается' });
  const r = await box.boundingBox();
  if (!r) throw new Error('no box');
  const at = await box.evaluate(e => e.scrollTop);
  await page.mouse.move(r.x + 200, r.y + 300);
  await page.mouse.down();
  await page.mouse.move(r.x + 200, r.y + 150, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => box.evaluate(e => e.scrollTop)).toBeGreaterThan(at + 100);
});

test('Ctrl и колесо меняют масштаб щитка', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'колесо есть только на компьютере');
  await open(page);
  const pane = await page.getByRole('button', { name: /01 .*Открыть группу/ }).first().boundingBox();
  if (!pane) throw new Error('no device');
  await page.mouse.move(pane.x + 10, pane.y + 40);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await expect(page.getByRole('button', { name: /^Масштаб 1[5-7]\d %/ })).toBeVisible();
});

test('перестановку групп можно вернуть', async ({ page }) => {
  await open(page, false);
  const order = () => page.evaluate(() => Array.from(document.querySelectorAll('.pv button[data-lid]')).map(e => (e as HTMLElement).dataset.lid).join());
  await find(page, 'кофемашина');
  const was = await order();
  await page.locator('.pv button[data-lid][data-tip*="Розетки: кухня"]').first().focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(order).not.toBe(was);
  await page.getByRole('button', { name: 'Вернуть' }).click();
  await expect.poll(order).toBe(was);
});

for (const theme of ['light', 'dark'] as const) {
  test('режимы щитка доступны с клавиатуры и чтения с экрана, тема ' + theme, async ({ page }) => {
    await open(page, true, theme);
    await find(page, '03');
    for (const v of VIEWS) {
      await page.getByRole('radio', { name: v }).check();
      await settled(page);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(r.violations.map(x => x.id + ': ' + x.nodes.map(n => n.target.join(' ')).join(', '))).toEqual([]);
    }
  });
}
