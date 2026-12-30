import { expect, test } from '@playwright/test';
import { unfold } from './nav';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { closeDrawer, stagePill } from './drawer';
import { editorTab } from './editor';

const scan = async (page: Page, within = 'html') => {
  const res = await new AxeBuilder({ page }).include(within).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const ownProject = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  await editorTab(page, 'Линия и аппарат');
  const len = page.getByRole('textbox', { name: 'Длина до распредкоробки, м' });
  await len.fill('30');
  await len.press('Tab');
  const back = page.locator('.ab-back');
  if (await back.isVisible()) await back.click();
  await expect(await stagePill(page, 'Расчёт')).toBeVisible();
  await closeDrawer(page);
};

const openDocs = async (page: Page) => {
  await page.getByRole('navigation').getByRole('button', { name: /Приёмка/ }).first().click();
  const d = page.getByRole('dialog', { name: 'Приёмка' });
  await d.getByRole('tab', { name: 'Документы' }).click();
  return d;
};

const projectId = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('ampli-boot') ?? '{}') as { cur?: string }).cur ?? '');

const approvalHash = (ref: string) => '#a=' + Buffer.from(JSON.stringify({ ref, name: 'Квартира', tier: 'safe', drop: [], total: 1500, at: Date.UTC(2026, 11, 9) })).toString('base64url');

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('калькулятор сечения по ТКП 339-2022 проходит axe и открывает проект в Ampli', async ({ page }) => {
      await page.goto('/calc/cable.html');
      await expect(page.getByRole('heading', { level: 1, name: 'Сечение кабеля и автомат по мощности' })).toBeVisible();
      await page.getByLabel('Мощность, кВт').fill('3,5');
      await expect(page.getByRole('region', { name: 'Результат' }).getByRole('heading')).toHaveText('Автомат C16, кабель 3×2,5 мм²');
      expect(await scan(page)).toEqual([]);
      await page.getByRole('button', { name: 'Собрать щиток по этому расчёту' }).click();
      await expect(page.getByRole('dialog', { name: 'Присланный проект' })).toBeVisible();
    });

    test('документы: проверка комплекта, подпись пальцем и наклейки проходят axe', async ({ page }) => {
      await ownProject(page);
      const d = await openDocs(page);
      await expect(d.getByRole('heading', { name: 'Проверка комплекта' })).toBeVisible();
      await expect(d.getByText('Не указан заказчик')).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await unfold(page, 'Подписи на экране');
      await d.getByRole('button', { name: 'Подписать' }).first().click();
      const pad = page.getByRole('dialog', { name: 'Подпись: заказчик' });
      const box = await pad.getByRole('img', { name: 'Поле для подписи' }).boundingBox();
      if (!box) throw new Error('no pad');
      await page.mouse.move(box.x + 20, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 6 });
      await page.mouse.move(box.x + box.width - 20, box.y + box.height - 20, { steps: 6 });
      await page.mouse.up();
      expect(await scan(page)).toEqual([]);
      await pad.getByRole('button', { name: 'Сохранить подпись' }).click();
      await expect(d.getByRole('img', { name: 'Подпись: заказчик' })).toBeVisible();
      await expect(d.getByText('Заказчик ещё не расписался на экране')).toHaveCount(0);
      await unfold(page, 'Для принтера наклеек');
      const dl = page.waitForEvent('download');
      await d.getByRole('button', { name: /^Скачать PNG/ }).click();
      expect((await dl).suggestedFilename()).toMatch(/-nakleiki-12mm\.zip$/);
    });
  });
}

test('согласование заказчика по ссылке записывает вариант «Надёжный» в проект', async ({ page }) => {
  await ownProject(page);
  const id = await projectId(page);
  expect(id).not.toBe('');
  await page.evaluate(h => { window.location.hash = h; }, approvalHash(id));
  const d = page.getByRole('dialog', { name: 'Заказчик согласовал смету' });
  await expect(d).toContainText('вариант «Надёжный»');
  await d.getByRole('button', { name: 'Записать в проект' }).click();
  await expect(page.getByRole('dialog', { name: 'Смета' }).getByRole('heading', { name: 'Согласовано заказчиком' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Группы' }).click();
  await expect(await stagePill(page, 'Смета отправлена')).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test('снятие согласования спрашивает о защите варианта, тема ' + colorScheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await ownProject(page);
    const id = await projectId(page);
    await page.evaluate(h => { window.location.hash = h; }, approvalHash(id));
    await page.getByRole('dialog', { name: 'Заказчик согласовал смету' }).getByRole('button', { name: 'Записать в проект' }).click();
    const est = page.getByRole('dialog', { name: 'Смета' });
    await est.getByRole('button', { name: 'Снять согласование' }).click();
    const ask = page.getByRole('dialog', { name: 'Снять согласование?' });
    await expect(ask).toContainText('Вариант «Надёжный» добавил в проект защиту: реле напряжения, УЗИП.');
    await expect(ask.locator('.sheet-hint')).toHaveCount(0);
    expect(await scan(page, '[role="dialog"]:has(.deal-ask)')).toEqual([]);
    await ask.getByRole('button', { name: 'Убрать защиту' }).click();
    await expect(ask).toHaveCount(0);
    await expect(est.getByRole('heading', { name: 'Согласовано заказчиком' })).toHaveCount(0);
    await expect(page.getByText('Согласование снято, защита убрана')).toBeVisible();
    await expect(est.locator('table').filter({ hasText: 'УЗИП' })).toHaveCount(0);
  });
}

test('калькуляторы помещаются в экран 320 px без прокрутки вбок', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  await page.setViewportSize({ width: 320, height: 640 });
  for (const id of ['index', 'cable', 'drop', 'loop', 'power', 'leak']) {
    await page.goto('/calc/' + id + '.html');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
