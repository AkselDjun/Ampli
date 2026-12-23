import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { toolsGo } from './drawer';
import { editorTab } from './editor';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-stats', 'no');
  });
});

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const plan = (page: Page) => page.getByRole('dialog', { name: 'План квартиры' });
const sheet = (d: Locator) => d.getByRole('group', { name: /^План: / });
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const quiet = async (page: Page) => {
  for (const x of await page.getByRole('button', { name: 'Закрыть уведомление' }).all()) await x.click().catch(() => undefined);
};

const put = async (d: Locator, x: number, y: number) => {
  const b = await sheet(d).boundingBox();
  if (!b) throw new Error('no plan');
  await sheet(d).click({ position: { x: b.width * x, y: b.height * y } });
};

const drawing = (page: Page) => page.evaluate(async () => {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 900;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 1200, 900);
  g.lineWidth = 12;
  g.strokeRect(100, 100, 1000, 700);
  g.strokeRect(100, 100, 600, 400);
  return c.toDataURL('image/png').split(',')[1];
});

const openPlan = async (page: Page): Promise<Locator> => {
  await toolsGo(page, /^План квартиры/);
  const d = plan(page);
  await expect(d).toBeVisible();
  return d;
};

const byImage = async (page: Page): Promise<Locator> => {
  const d = await openPlan(page);
  await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(await drawing(page), 'base64') });
  await expect(d.getByRole('img', { name: 'Снимок плана: Квартира' })).toBeVisible();
  await put(d, 100 / 1200, 100 / 900);
  await expect(d.getByText('Теперь нажмите на конец отрезка')).toBeVisible();
  await put(d, 1100 / 1200, 100 / 900);
  await d.getByLabel('Длина отрезка, м').fill('10');
  await d.getByRole('button', { name: 'Сохранить масштаб' }).click();
  await expect(d.getByText('Нажмите на место, где стоит главный щиток')).toBeVisible();
  return d;
};

const row = (d: Locator, name: string) => d.getByRole('region', { name: 'Группы на плане' }).getByRole('button', { name });

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`план квартиры, тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('снимок, масштаб, щиток и розетки дают длину линии в расчёт, смету и карточку группы', async ({ page }) => {
      await page.goto('/');
      const start = await openPlan(page);
      expect(await scan(page), 'начало').toEqual([]);
      expect(await wide(page)).toBe(0);
      await start.getByRole('button', { name: 'Закрыть' }).first().click();

      const d = await byImage(page);
      await put(d, 0.12, 0.15);
      await row(d, 'Розетки: кухня').click();
      await put(d, 0.4, 0.3);
      await put(d, 0.5, 0.3);
      await put(d, 0.55, 0.5);
      await expect(d.getByRole('button', { name: /^Розетка, группа 05/ })).toHaveCount(3);
      await expect(d.getByRole('region', { name: 'Выбранная группа' }).getByText('До коробки', { exact: true })).toBeVisible();
      await d.getByLabel('Высота от пола, см').fill('110');
      await expect(d.getByText('Длины по плану: 1 из 14 групп')).toBeVisible();
      await expect(row(d, 'Розетки: кухня')).toContainText(/\d+(,\d)?\sм/);
      await quiet(page);
      expect(await scan(page), 'точки').toEqual([]);
      expect(await wide(page)).toBe(0);
      const total = (await d.getByRole('region', { name: 'Выбранная группа' }).locator('dd').last().innerText()).replace(/\s/g, ' ');
      await d.getByRole('button', { name: 'Готово', exact: true }).last().click();
      await expect(d).toBeHidden();

      await expect(page.getByRole('button', { name: /^План квартиры ?, 1.из.14 длин по плану/ })).toBeVisible();
      await page.locator('.rows').getByRole('button', { name: /^Группа 05/ }).click();
      const line = await editorTab(page, 'Линия и аппарат');
      const note = line.getByText(/^Длина с плана, кабеля с отводами/);
      await expect(note).toBeVisible();
      expect((await note.innerText()).replace(/\s/g, ' ')).toContain(total);
      await page.reload();
      await expect(page.getByRole('button', { name: /^План квартиры ?, 1.из.14 длин по плану/ })).toBeVisible();
    });
  });
}

test('снимок и точки остаются после перезагрузки, адрес #plan открывает план', async ({ page }) => {
  await page.goto('/');
  const d = await byImage(page);
  await put(d, 0.12, 0.15);
  await expect(d.getByRole('button', { name: 'Главный щиток' })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#plan');
  await page.waitForTimeout(600);
  await page.reload();
  await expect(d.getByRole('button', { name: 'Главный щиток' })).toBeVisible();
  await expect(d.getByRole('img', { name: 'Снимок плана: Квартира' })).toBeVisible();
  await page.goBack();
  await expect(d).toBeHidden();
});

test('точка двигается, удаляется и возвращается, коробку можно переставить', async ({ page }) => {
  await page.goto('/');
  const d = await byImage(page);
  await put(d, 0.12, 0.15);
  await row(d, 'Розетки: кухня').click();
  await put(d, 0.4, 0.3);
  await put(d, 0.7, 0.6);
  await d.getByRole('radio', { name: 'Выбор' }).check({ force: true });
  const meters = () => d.getByRole('region', { name: 'Выбранная группа' }).locator('dd').last().innerText();
  const was = await meters();
  const mk = d.getByRole('button', { name: /^Розетка, группа 05/ }).last();
  await mk.click();
  const b = await mk.boundingBox();
  if (!b) throw new Error('no point');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 30, b.y + b.height / 2 + 30, { steps: 6 });
  await expect(d.getByText(/^05: .*м кабеля$/)).toBeVisible();
  await page.mouse.up();
  await expect.poll(meters).not.toBe(was);
  await mk.focus();
  await page.keyboard.press('Delete');
  await expect(d.getByRole('button', { name: /^Розетка, группа 05/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await expect(d.getByRole('button', { name: /^Розетка, группа 05/ })).toHaveCount(2);
  const box = d.getByRole('button', { name: /^Коробка/ });
  await box.focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(d.getByRole('button', { name: 'Коробка, группа 05' })).toBeVisible();
});

test('кнопки поверх плана не перекрываются, цели на телефоне не меньше 44 px', async ({ page, isMobile }) => {
  await page.goto('/');
  const d = await byImage(page);
  await put(d, 0.12, 0.15);
  if (isMobile) {
    for (const b of [d.locator('.fp-tool').nth(1), d.getByRole('button', { name: 'Ближе' }), row(d, 'Свет: кухня'), d.getByRole('button', { name: 'Напечатать план' })]) {
      expect((await b.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  }
  const z = await d.getByRole('group', { name: 'Масштаб просмотра' }).boundingBox();
  const s = await d.locator('.pl-stage').boundingBox();
  if (!z || !s) throw new Error('no stage');
  expect(z.x + z.width).toBeLessThanOrEqual(s.x + s.width);
  expect(z.y + z.height).toBeLessThanOrEqual(s.y + s.height);
  const w = (await sheet(d).boundingBox())?.width ?? 0;
  await d.getByRole('button', { name: 'Ближе' }).click();
  await expect.poll(async () => (await sheet(d).boundingBox())?.width ?? 0).toBeGreaterThan(w * 1.4);
  await d.getByRole('button', { name: 'Весь план' }).click();
  await expect.poll(async () => Math.round((await sheet(d).boundingBox())?.width ?? 0)).toBe(Math.round(w));
});
