import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { toolsGo } from './drawer';
import { editorTab } from './editor';
import { sendAs } from './send';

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

const settled = (d: Locator) => sheet(d).evaluate(el => new Promise<void>(done => {
  let was = '';
  let same = 0;
  const look = () => {
    const r = el.getBoundingClientRect();
    const now = [r.x, r.y, r.width, r.height].join();
    same = now === was ? same + 1 : 0;
    was = now;
    if (same < 6) requestAnimationFrame(look);
    else done();
  };
  requestAnimationFrame(look);
}));

const put = async (d: Locator, x: number, y: number) => {
  await settled(d);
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

const unfoldSide = async (d: Locator) => {
  const grip = d.locator('.fp-grip');
  if (await grip.isVisible() && await grip.getAttribute('aria-expanded') === 'false') await grip.click();
};

const openPlan = async (page: Page): Promise<Locator> => {
  await toolsGo(page, /^План квартиры/);
  const d = plan(page);
  await expect(d).toBeVisible();
  return d;
};

const byHand = async (d: Locator) => {
  await d.getByRole('button', { name: 'Остановить' }).click();
  await expect(d.locator('.fp-read')).toHaveCount(0);
  await d.getByRole('radio', { name: 'Точки' }).check({ force: true });
};

const byImage = async (page: Page): Promise<Locator> => {
  const d = await openPlan(page);
  await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(await drawing(page), 'base64') });
  await byHand(d);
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
      await expect(d.getByText('Длины по плану: 0 из 14 групп')).toBeVisible();
      await expect(row(d, 'Розетки: кухня')).toContainText('вручную');
      await d.getByRole('region', { name: 'Выбранная группа' }).getByRole('button', { name: 'Взять с плана', exact: true }).click();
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

const DEMO = { w: 1180, h: 900, pad: 90 };
const room = (d: Locator, x: number, y: number) => put(d, (x + DEMO.pad) / DEMO.w, (y + DEMO.pad) / DEMO.h);
const rooms = (d: Locator) => d.getByRole('region', { name: 'Помещения на плане' });
const picked = (d: Locator) => d.getByRole('region', { name: 'Выбранное помещение' });

const example = async (page: Page): Promise<Locator> => {
  const d = await openPlan(page);
  await d.getByRole('button', { name: 'Открыть пример плана' }).click();
  await expect(d.getByRole('img', { name: 'Снимок плана: Квартира' })).toBeVisible();
  await d.getByRole('radio', { name: 'Стены' }).check({ force: true });
  await expect(d.getByText('Нажмите внутрь помещения', { exact: false })).toBeVisible();
  return d;
};

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`стены, тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('нажатие внутрь комнаты находит стены, проёмы встают на стену, всё остаётся после перезагрузки', async ({ page }) => {
      await page.goto('/');
      const d = await example(page);
      await room(d, 580, 270);
      await expect(picked(d)).toContainText(/10,[89]\sм²/);
      await expect(picked(d).getByLabel('Название')).toHaveValue('Кухня');
      await expect(picked(d)).toContainText('Название прочитано со снимка');
      await room(d, 215, 300);
      await expect(rooms(d).getByRole('listitem')).toHaveCount(2);
      await expect(picked(d)).toContainText(/15,[3-6]\sм²/);
      await picked(d).getByLabel('Название').fill('Зал');
      await d.getByRole('radio', { name: 'Дверь' }).check({ force: true });
      await room(d, 580, 396);
      const gap = d.getByRole('region', { name: 'Выбранный проём' });
      await expect(gap.getByLabel('Ширина, м')).toHaveValue(/^0,[78]\d?$/);
      await d.getByRole('radio', { name: 'Окно', exact: true }).first().check({ force: true });
      await room(d, 215, 14);
      await expect(gap.getByRole('heading')).toHaveText('Окно');
      await quiet(page);
      expect(await scan(page), 'стены').toEqual([]);
      expect(await wide(page)).toBe(0);
      await page.waitForTimeout(600);
      await page.reload();
      await settled(d);
      await d.getByRole('radio', { name: 'Стены' }).check({ force: true });
      await expect(rooms(d).getByRole('button', { name: /^Кухня/ })).toBeVisible();
      await expect(rooms(d).getByRole('button', { name: /^Зал/ })).toBeVisible();
      await expect(rooms(d).getByRole('listitem')).toHaveCount(2);
      await expect(d.getByRole('button', { name: /^(Дверь|Окно), / })).toHaveCount(2);
    });
  });
}

test('подпись читается со снимка, вписанное название остаётся, остальные комнаты подписываются одной кнопкой', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  const d = await openPlan(page);
  const shot = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 900;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 1200, 900);
    g.lineWidth = 14;
    g.strokeRect(100, 100, 1000, 700);
    g.strokeRect(100, 100, 500, 700);
    g.fillStyle = '#000';
    g.font = '30px sans-serif';
    g.textAlign = 'center';
    g.fillText('Спальня', 350, 440);
    g.fillText('17,5', 350, 480);
    g.fillText('Детская', 850, 440);
    g.fillText('17,5', 850, 480);
    return c.toDataURL('image/png').split(',')[1];
  });
  await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(shot, 'base64') });
  await byHand(d);
  await expect(d.getByRole('img', { name: 'Снимок плана: Квартира' })).toBeVisible();
  await put(d, 100 / 1200, 100 / 900);
  await expect(d.getByText('Теперь нажмите на конец отрезка')).toBeVisible();
  await put(d, 1100 / 1200, 100 / 900);
  await d.getByLabel('Длина отрезка, м').fill('10');
  await d.getByRole('button', { name: 'Сохранить масштаб' }).click();
  await d.getByRole('radio', { name: 'Стены' }).check({ force: true });
  const name = picked(d).getByLabel('Название');
  await put(d, 250 / 1200, 250 / 900);
  await expect(name).toHaveValue('Спальня', { timeout: 40_000 });
  await put(d, 950 / 1200, 250 / 900);
  await expect(name).toHaveValue('Детская', { timeout: 20_000 });
  await name.fill('Кабинет');
  await picked(d).getByRole('button', { name: 'Взять со снимка: Детская' }).click();
  await expect(name).toHaveValue('Детская');
  await name.fill('');
  await rooms(d).getByRole('button', { name: 'Подписать по снимку' }).waitFor({ state: 'detached' });
  await page.waitForTimeout(600);
  await page.reload();
  await settled(d);
  await d.getByRole('radio', { name: 'Стены' }).check({ force: true });
  await rooms(d).getByRole('button', { name: 'Подписать по снимку' }).click();
  await expect(rooms(d).getByRole('button', { name: /^Детская/ })).toBeVisible({ timeout: 40_000 });
  await expect(rooms(d).getByRole('button', { name: /^Спальня/ })).toBeVisible();
  await page.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await expect(rooms(d).getByRole('button', { name: /^Детская/ })).toHaveCount(0);
});

test('коридор буквой Г находится одним нажатием или собирается из двух частей, комната меняется размером, удаляется и возвращается', async ({ page }) => {
  await page.goto('/');
  const d = await example(page);
  await room(d, 820, 480);
  await expect(picked(d)).toContainText(/13,[7-9]\sм²/);
  await expect(d.getByRole('button', { name: /^Угол \d/ })).toHaveCount(6);
  await picked(d).getByRole('button', { name: 'Удалить помещение' }).click();
  await quiet(page);
  const drag = async (x: number, y: number, x2: number, y2: number) => {
    await settled(d);
    const b = await sheet(d).boundingBox();
    if (!b) throw new Error('no plan');
    const at = (px: number, py: number) => [b.x + (b.width * (px + DEMO.pad)) / DEMO.w, b.y + (b.height * (py + DEMO.pad)) / DEMO.h] as const;
    await page.mouse.move(...at(x, y));
    await page.mouse.down();
    await page.mouse.move(...at(x2, y2), { steps: 8 });
    await page.mouse.up();
  };
  await drag(648, 408, 983, 703);
  await expect(picked(d)).toContainText(/(9,[7-9]|10,[0-3])\sм²/);
  await expect(d.getByRole('button', { name: /^Угол \d/ })).toHaveCount(4);
  await picked(d).getByRole('button', { name: 'Добавить часть' }).click();
  await expect(d.getByText('он присоединится к', { exact: false })).toBeVisible();
  await drag(308, 408, 640, 512);
  await expect(picked(d)).toContainText(/13,\d\sм²/);
  await expect(d.getByRole('button', { name: /^Угол \d/ })).toHaveCount(6);
  await expect(rooms(d).getByRole('listitem')).toHaveCount(1);
  await room(d, 580, 270);
  await picked(d).getByLabel('Ширина, м').fill('3');
  await expect(picked(d)).toContainText(/11,[0-4]\sм²|10,\d\sм²/);
  const corner = d.getByRole('button', { name: /^Угол 1/ });
  await corner.focus();
  const was = await picked(d).getByLabel('Ширина, м').inputValue();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(picked(d).getByLabel('Ширина, м')).not.toHaveValue(was);
  await picked(d).getByRole('button', { name: 'Удалить помещение' }).click();
  await expect(rooms(d).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await expect(rooms(d).getByRole('listitem')).toHaveCount(2);
});

const SLANTED = [[607, 107], [1093, 107], [1093, 497], [797, 793], [607, 793]] as const;

const slanted = async (page: Page): Promise<Locator> => {
  const d = await openPlan(page);
  const shot = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 900;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 1200, 900);
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(100, 100);
    g.lineTo(1100, 100);
    g.lineTo(1100, 500);
    g.lineTo(800, 800);
    g.lineTo(100, 800);
    g.closePath();
    g.moveTo(600, 100);
    g.lineTo(600, 800);
    g.stroke();
    return c.toDataURL('image/png').split(',')[1];
  });
  await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(shot, 'base64') });
  await byHand(d);
  await expect(d.getByRole('img', { name: 'Снимок плана: Квартира' })).toBeVisible();
  await put(d, 100 / 1200, 100 / 900);
  await expect(d.getByText('Теперь нажмите на конец отрезка')).toBeVisible();
  await put(d, 1100 / 1200, 100 / 900);
  await d.getByLabel('Длина отрезка, м').fill('10');
  await d.getByRole('button', { name: 'Сохранить масштаб' }).click();
  await d.getByRole('radio', { name: 'Стены' }).check({ force: true });
  return d;
};

test('комната с косой стеной находится нажатием, дверь встаёт на косую стену, всё остаётся после перезагрузки', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const d = await slanted(page);
  await put(d, 850 / 1200, 350 / 900);
  await expect(picked(d)).toContainText(/(28,[5-9]|29,[0-4])\sм²/);
  await expect(d.getByRole('button', { name: /^Угол \d/ })).toHaveCount(5);
  await picked(d).getByLabel('Название').fill('Кухня');
  await d.getByRole('radio', { name: 'Дверь' }).check({ force: true });
  await put(d, 945 / 1200, 645 / 900);
  await expect(d.getByRole('region', { name: 'Выбранный проём' }).getByRole('heading')).toHaveText('Дверь');
  await quiet(page);
  expect(await scan(page), 'косая стена').toEqual([]);
  expect(await wide(page)).toBe(0);
  await expect(d.getByRole('button', { name: /^Дверь, / })).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some(v => /"k":"door"[^}]*"a":-?\d/.test(v)))).toBe(true);
  await page.reload();
  await expect(d.getByRole('img', { name: 'Снимок плана: Квартира' })).toBeVisible();
  await settled(d);
  await d.getByRole('radio', { name: 'Стены' }).check({ force: true });
  await rooms(d).getByRole('button', { name: /^Кухня/ }).click();
  await expect(picked(d)).toContainText(/(28,[5-9]|29,[0-4])\sм²/);
  await expect(d.getByRole('button', { name: /^Дверь, / })).toHaveCount(1);
});

test('комната обводится по углам, лишний угол убирается, новый добавляется в середине стены с клавиатуры', async ({ page }) => {
  await page.goto('/');
  const d = await slanted(page);
  await d.getByRole('radio', { name: 'По углам' }).check({ force: true });
  const path = d.getByRole('region', { name: 'Контур помещения' });
  await put(d, SLANTED[0][0] / 1200, SLANTED[0][1] / 900);
  await expect(path.getByRole('button', { name: 'Замкнуть контур' })).toBeDisabled();
  for (const [x, y] of SLANTED.slice(1)) await put(d, x / 1200, y / 900);
  await expect(path).toContainText('5 углов');
  await put(d, 700 / 1200, 400 / 900);
  await expect(path).toContainText('6 углов');
  await path.getByRole('button', { name: 'Убрать последний угол' }).click();
  await expect(path).toContainText('5 углов');
  await path.getByRole('button', { name: 'Замкнуть контур' }).click();
  await expect(picked(d)).toContainText(/(28,[4-9]|29,[0-5])\sм²/);
  await expect(d.getByRole('button', { name: /^Угол \d/ })).toHaveCount(5);
  await d.getByRole('button', { name: /^Добавить угол/ }).first().press('Enter');
  await expect(d.getByRole('button', { name: /^Угол \d/ })).toHaveCount(6);
  await picked(d).getByRole('button', { name: 'Удалить угол' }).click();
  await expect(d.getByRole('button', { name: /^Угол \d/ })).toHaveCount(5);
  await expect(picked(d)).toContainText(/(28,[4-9]|29,[0-5])\sм²/);
});

test('наклонённый снимок выравнивается, после этого стены находятся', async ({ page }) => {
  await page.goto('/');
  const data = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 900;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 1200, 900);
    g.translate(600, 450);
    g.rotate((2 * Math.PI) / 180);
    g.translate(-600, -450);
    g.lineWidth = 14;
    g.strokeRect(150, 130, 900, 640);
    g.strokeRect(150, 130, 540, 360);
    return c.toDataURL('image/png').split(',')[1];
  });
  const d = await openPlan(page);
  await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await byHand(d);
  await d.getByRole('radio', { name: 'Стены' }).check({ force: true });
  await expect(d.getByText(/Снимок наклонён на \d(,\d)?°/)).toBeVisible();
  await d.getByRole('button', { name: 'Выровнять снимок' }).click();
  await expect(d.getByText(/Снимок наклонён/)).toBeHidden();
  await put(d, 0.15, 0.17);
  await put(d, 0.85, 0.17);
  await d.getByLabel('Длина отрезка, м').fill('9');
  await d.getByRole('button', { name: 'Сохранить масштаб' }).click();
  await put(d, 0.35, 0.35);
  await expect(rooms(d).getByRole('listitem')).toHaveCount(1);
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`прокладка кабеля, тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('точки расставляются по обведённым комнатам одной кнопкой и возвращаются', async ({ page }) => {
      await page.goto('/');
      const d = await example(page);
      await room(d, 215, 300);
      await expect(rooms(d).getByRole('listitem')).toHaveCount(1);
      await picked(d).getByLabel('Название').fill('Гостиная');
      await room(d, 580, 200);
      await expect(rooms(d).getByRole('listitem')).toHaveCount(2);
      await picked(d).getByLabel('Название').fill('Кухня');
      await d.getByRole('radio', { name: 'Точки', exact: true }).check({ force: true });
      const box = d.getByRole('region', { name: 'Точки по комнатам' });
      await box.getByRole('button', { name: 'Расставить точки' }).click();
      await expect(page.getByText(/^Поставлено \d+ точ/)).toBeVisible();
      const marks = sheet(d).getByRole('button', { name: /розетка|вывод|светильник|выключатель/i });
      expect(await marks.count()).toBeGreaterThan(8);
      expect(await scan(page), 'расстановка').toEqual([]);
      expect(await wide(page)).toBe(0);
      await page.getByRole('button', { name: 'Вернуть', exact: true }).click();
      await expect(marks).toHaveCount(0);
    });

    test('чертёж стены показывает размеры точек, высота меняется на нём, недостающие группы создаются с плана', async ({ page }) => {
      await page.goto('/');
      const d = await example(page);
      await d.getByRole('radio', { name: 'Чертежи' }).check({ force: true });
      await expect(d.getByRole('button', { name: 'Печать чертежей' })).toBeDisabled();
      await d.getByRole('button', { name: 'Открыть «Стены»' }).click();
      await room(d, 215, 300);
      await expect(rooms(d).getByRole('listitem')).toHaveCount(1);
      await picked(d).getByLabel('Название').fill('Гостиная');
      await room(d, 580, 200);
      await expect(rooms(d).getByRole('listitem')).toHaveCount(2);
      await picked(d).getByLabel('Название').fill('Мастерская');
      await d.getByRole('radio', { name: 'Точки', exact: true }).check({ force: true });
      const box = d.getByRole('region', { name: 'Точки по комнатам' });
      await box.getByRole('button', { name: 'Расставить точки' }).click();
      await quiet(page);
      await box.getByRole('button', { name: 'Создать недостающие группы' }).click();
      await expect(page.getByText(/^Добавлен\S* \d+ групп/)).toBeVisible();
      await expect(box.getByRole('button', { name: 'Создать недостающие группы' })).toHaveCount(0);
      await quiet(page);

      await sheet(d).getByRole('button', { name: /^Розетка, группа .*Розетки: гостиная/ }).first().click();
      await d.getByRole('radio', { name: 'Чертежи' }).check({ force: true });
      const wall = d.getByRole('region', { name: 'Стена на чертеже' });
      await expect(wall.getByRole('heading', { name: /^Гостиная, стена \d/ })).toBeVisible();
      const spot = d.getByRole('button', { name: /^Розетка.*см от левого угла, 30 см от пола/ }).first();
      await spot.click();
      await d.getByLabel('Высота от пола, см').fill('90');
      await expect(wall.getByRole('cell', { name: '90', exact: true }).first()).toBeVisible();
      await quiet(page);
      expect(await scan(page), 'чертёж').toEqual([]);
      expect(await wide(page)).toBe(0);
      await expect(d.getByRole('button', { name: 'Печать чертежей' })).toBeEnabled();
    });

    test('кабель вдоль стен обходит обведённую комнату, способ остаётся у группы после перезагрузки', async ({ page }) => {
      await page.goto('/');
      const d = await example(page);
      await room(d, 215, 300);
      await expect(rooms(d).getByRole('listitem')).toHaveCount(1);
      await d.getByRole('radio', { name: 'Точки', exact: true }).check({ force: true });
      const name = 'Розетки: гостиная';
      await row(d, name).click();
      if (await d.getByText(/стоит главный щиток/).isVisible()) await room(d, 30, 300);
      await expect(d.getByText(/Нажмите на место розетки/)).toBeVisible();
      await room(d, 400, 300);
      const card = d.getByRole('region', { name: 'Выбранная группа' });
      const metres = async () => parseFloat(((await card.locator('dd').first().textContent()) ?? '').replace(',', '.'));
      await expect(card.locator('dd').first()).toBeVisible();
      const ceil = await metres();
      const ways = card.getByRole('radiogroup', { name: 'Кабель этой группы' });
      await expect(ways.getByRole('radio', { name: 'По потолку' })).toBeChecked();
      await ways.getByRole('radio', { name: 'Вдоль стен' }).check({ force: true });
      await expect.poll(metres).toBeGreaterThan(ceil + 1);
      await expect(card.getByText(/посчитана напрямик/)).toHaveCount(0);
      await quiet(page);
      expect(await scan(page), 'прокладка').toEqual([]);
      expect(await wide(page)).toBe(0);
      await page.waitForTimeout(600);
      await page.reload();
      await row(d, name).click();
      await expect(ways.getByRole('radio', { name: 'Вдоль стен' })).toBeChecked();
    });
  });
}

const twoRooms = async (page: Page): Promise<Locator> => {
  await page.goto('/');
  const d = await example(page);
  await room(d, 215, 300);
  await expect(rooms(d).getByRole('listitem')).toHaveCount(1);
  await picked(d).getByLabel('Название').fill('Гостиная');
  await room(d, 580, 200);
  await expect(rooms(d).getByRole('listitem')).toHaveCount(2);
  await picked(d).getByLabel('Название').fill('Кухня');
  await d.getByRole('radio', { name: 'Точки', exact: true }).check({ force: true });
  await d.getByRole('button', { name: 'Расставить точки' }).click();
  await quiet(page);
  await d.getByRole('radio', { name: '3D' }).check({ force: true });
  return d;
};

const DRAWN = { timeout: 30000 };

const drawn = (look: Locator) => expect(look).toHaveAttribute('aria-busy', 'false', DRAWN);

const colours = async (page: Page, root: Locator): Promise<number> => {
  const shot = (await root.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async code => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + code;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 60;
    c.height = 60;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(img, 0, 0, 60, 60);
    const { data } = g.getImageData(0, 0, 60, 60);
    return new Set(Array.from({ length: 3600 }, (_x, i) => [0, 1, 2].map(k => data[i * 4 + k] >> 4).join())).size;
  }, shot);
};

const full = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`квартира в 3D, тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('по квартире можно пройти, найти точку и показать её заказчику по ссылке', async ({ page, context }) => {
      test.slow();
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
      const d = await twoRooms(page);
      const top = d.getByRole('group', { name: /^Макет квартиры/ });
      await drawn(top);
      await expect.poll(() => colours(page, top), DRAWN).toBeGreaterThan(12);
      expect(await scan(page), 'сверху').toEqual([]);
      expect(await wide(page)).toBe(0);

      await top.getByRole('button', { name: 'Войти: Гостиная' }).click();
      const inside = d.getByRole('group', { name: /^Вы внутри: Гостиная/ });
      await expect(inside).toBeFocused();
      await expect.poll(() => colours(page, inside), DRAWN).toBeGreaterThan(12);
      const before = await inside.locator('canvas').screenshot();
      await page.keyboard.down('ArrowRight');
      await expect.poll(async () => before.equals(await inside.locator('canvas').screenshot()), DRAWN).toBe(false);
      await page.keyboard.up('ArrowRight');
      expect(await scan(page), 'внутри').toEqual([]);

      await d.getByLabel('Помещение', { exact: true }).selectOption({ label: 'Кухня' });
      await expect(d.getByRole('group', { name: /^Вы внутри: Кухня/ })).toBeVisible();
      const list = d.getByRole('region', { name: 'Точки по комнатам' });
      await unfoldSide(d);
      await list.locator('summary').filter({ hasText: 'Гостиная' }).click();
      await list.getByRole('button', { name: /Розетка.*30.см от пола/ }).first().click();
      const card = d.getByRole('region', { name: 'Выбранная точка' });
      await expect(card).toContainText(/Гостиная, 30.см от пола/);
      await card.getByRole('button', { name: 'Подойти' }).click();
      await expect(inside).toBeVisible();
      expect(await scan(page), 'точка').toEqual([]);
      expect(await wide(page)).toBe(0);

      await d.getByRole('checkbox', { name: 'Показать заказчику квартиру в 3D' }).check();
      await page.goto('/#estimate');
      const r = page.getByRole('dialog', { name: 'Смета' });
      await expect(r.getByRole('checkbox', { name: 'Показать заказчику квартиру в 3D' })).toBeChecked();
      await sendAs(page, r, 'Скопировать ссылку');
      const clip = () => page.evaluate(() => navigator.clipboard.readText());
      await expect.poll(clip).toContain('#e=');
      await page.goto(await clip());
      await page.getByRole('tab', { name: '3D' }).click();
      const cab = page.getByRole('group', { name: /^Макет квартиры/ });
      await drawn(cab);
      await expect.poll(() => colours(page, cab), DRAWN).toBeGreaterThan(12);
      await expect(page.getByRole('region', { name: 'Точки по комнатам' })).toContainText('Гостиная');
      await expect(page.getByRole('button', { name: 'Изменить' })).toHaveCount(0);
      expect(await full(page), 'кабинет').toEqual([]);
      expect(await wide(page)).toBe(0);
    });
  });
}

test('из карточки точки в 3D открывается её правка на плане', async ({ page }) => {
  const d = await twoRooms(page);
  const list = d.getByRole('region', { name: 'Точки по комнатам' });
  await unfoldSide(d);
  await list.locator('summary').filter({ hasText: 'Кухня' }).click();
  await list.getByRole('button', { name: /см от пола/ }).first().click();
  await d.getByRole('region', { name: 'Выбранная точка' }).getByRole('button', { name: 'Изменить' }).click();
  await expect(d.getByRole('radio', { name: 'Точки', exact: true })).toBeChecked();
  await expect(d.getByLabel('Высота от пола, см')).toBeVisible();
});

test('комнату можно обставить, отменить действие и сохранить мебель', async ({ page }) => {
  test.slow();
  const d = await twoRooms(page);
  const look = page.getByRole('group', { name: /^Макет квартиры/ });
  await drawn(look);
  await d.getByRole('button', { name: 'Мебель', exact: true }).click();
  const kit = page.getByRole('complementary', { name: 'Мебель и отделка' });
  await expect(kit.getByRole('button', { name: 'Отменить' })).toBeDisabled();
  await kit.getByRole('button', { name: 'Обставить всё' }).click();
  await expect(kit.getByText(/^Поставлено предметов: \d+/)).toBeVisible();
  await expect.poll(() => colours(page, look), DRAWN).toBeGreaterThan(20);
  expect(await scan(page), 'мебель').toEqual([]);
  expect(await wide(page)).toBe(0);
  await kit.getByRole('button', { name: 'Отменить' }).click();
  await expect(kit.getByText('Действие отменено')).toBeVisible();
  await kit.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await kit.getByRole('combobox', { name: /Комната/ }).selectOption({ label: 'Гостиная' });
  await kit.getByRole('radio', { name: 'Орех' }).check({ force: true });
  await kit.locator('summary').filter({ hasText: 'В комнате' }).click();
  await kit.getByRole('button', { name: /^Диван/ }).first().click();
  await expect(kit.getByRole('button', { name: 'Убрать предмет' })).toBeVisible();
  await page.waitForTimeout(700);
  await page.reload();
  await settled(d);
  await d.getByRole('radio', { name: '3D' }).check({ force: true });
  await drawn(look);
  await d.getByRole('button', { name: 'Мебель', exact: true }).click();
  await kit.getByRole('combobox', { name: /Комната/ }).selectOption({ label: 'Гостиная' });
  await expect(kit.getByRole('radio', { name: 'Орех' })).toBeChecked();
});

test('длину стены, толщину, север и дверь можно вписать, и список недостающего пустеет', async ({ page }) => {
  await page.goto('/');
  const d = await example(page);
  await room(d, 215, 300);
  await expect(rooms(d).getByRole('listitem')).toHaveCount(1);
  await picked(d).getByLabel('Ширина, м').fill('4,37');
  await picked(d).getByLabel('Длина, м').fill('5,02');
  await expect(picked(d).getByRole('heading')).toContainText('21,9');
  await picked(d).getByRole('button', { name: 'Готово' }).click();
  const box = d.getByRole('region', { name: 'Размеры этажа' });
  await box.getByLabel('Наружные стены, см').fill('38');
  await box.getByLabel('Север на плане').selectOption({ label: 'Справа' });
  await box.getByRole('button', { name: 'Верно' }).click();
  for (const name of [/^Взять по масштабу/, /^Взять типовую/, /^Подобрать/]) {
    const b = box.getByRole('button', { name });
    if (await b.count()) await b.click();
  }
  await expect(box.getByText('Все размеры заданы, 3D построено по ним.')).toBeVisible();
  await quiet(page);
  expect(await scan(page), 'размеры').toEqual([]);
  expect(await wide(page)).toBe(0);
});

test('если браузер не показывает 3D, остаются список точек и чертежи', async ({ page }) => {
  await page.addInitScript(() => {
    const own = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...more: unknown[]) {
      return kind === 'webgl2' ? null : (own as (...a: unknown[]) => unknown).call(this, kind, ...more);
    } as typeof own;
  });
  const d = await twoRooms(page);
  await expect(d.getByText(/Этот браузер не показывает 3D/)).toBeVisible();
  await expect(d.getByRole('region', { name: 'Точки по комнатам' }).getByRole('heading')).toContainText(/Точки \d+/);
  await d.getByRole('button', { name: 'Открыть «Чертежи»' }).click();
  await expect(d.getByRole('region', { name: 'Стена на чертеже' })).toBeVisible();
});

test('стены, двери, окна и масштаб находятся по снимку сами', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  const shot = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1500;
    c.height = 1150;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 1500, 1150);
    g.translate(150, 120);
    const bar = (x: number, y: number, w: number, h: number, color = '#222') => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    bar(0, 0, 1200, 40);
    bar(0, 860, 1200, 40);
    bar(0, 0, 40, 900);
    bar(1160, 0, 40, 900);
    bar(640, 0, 20, 900);
    bar(640, 440, 560, 20);
    const line = (x1: number, y1: number, x2: number, y2: number) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    g.strokeStyle = '#222';
    g.lineWidth = 3;
    for (const [x, y] of [[220, 0], [800, 0], [220, 860]]) {
      bar(x, y, 200, 40, '#fff');
      for (const v of [1, 14, 26, 39]) line(x, y + v, x + 200, y + v);
    }
    for (const y of [240, 600]) {
      bar(636, y, 28, 100, '#fff');
      line(650, y, 750, y);
      g.beginPath();
      g.arc(650, y, 100, 0, Math.PI / 2);
      g.stroke();
    }
    g.fillStyle = '#111';
    g.textAlign = 'center';
    g.font = '34px sans-serif';
    g.fillText('Гостиная', 330, 420);
    g.fillText('49,2', 330, 470);
    g.fillText('Кухня', 950, 200);
    g.fillText('20,0', 950, 250);
    g.fillText('Спальня', 950, 640);
    g.fillText('20,0', 950, 690);
    return c.toDataURL('image/png').split(',')[1];
  });
  const d = await openPlan(page);
  await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(shot, 'base64') });
  await expect(d.locator('.fp-read')).toBeVisible();
  await expect(d.locator('.fp-read')).toHaveCount(0, { timeout: 90_000 });
  await expect(d.locator('.pl-room')).toHaveCount(3);
  expect(await d.locator('.pl-mk.gap').count()).toBeGreaterThanOrEqual(4);
  expect(await scan(page)).toEqual([]);
  expect(await wide(page)).toBeLessThanOrEqual(0);
  await d.getByRole('radio', { name: '3D' }).check({ force: true });
  await expect(d.locator('canvas')).toBeVisible({ timeout: 30_000 });
});
