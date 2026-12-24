import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { go } from './nav';
import { editorTab } from './editor';

type Box = { where: string; kind: string; h: number; pl: number; bw: number; r: number; fs: number };

const measure = async (page: Page, where: string): Promise<Box[]> =>
  page.evaluate(w => {
    const skip = '.seg input, .step input, .search input, .pm-in input, input.ed-name, input.a-name, select.type-chip';
    const top = document.querySelector('[role="dialog"]:not([hidden] *)') ?? document;
    return [...top.querySelectorAll<HTMLElement>('input, select, textarea')]
      .filter(e => !['checkbox', 'radio', 'hidden', 'file', 'range', 'color'].includes((e as HTMLInputElement).type) && !e.matches(skip) && !e.closest('[hidden]') && e.getBoundingClientRect().height > 0)
      .map(e => {
        const s = getComputedStyle(e);
        const kind = e.matches('.tcalc input, .photo-list input, input.price-in') ? 'compact' : e.tagName === 'TEXTAREA' ? 'area' : 'field';
        return { where: w + ' ' + (e.getAttribute('aria-label') ?? e.className ?? e.tagName), kind, h: Math.round(e.getBoundingClientRect().height), pl: parseFloat(s.paddingLeft), bw: parseFloat(s.borderTopWidth), r: parseFloat(s.borderTopLeftRadius), fs: parseFloat(s.fontSize) };
      });
  }, where);

const show = async (page: Page, text: string) => {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#editor[data-tour-view="network"]')).toBeHidden();
  await go(page, text);
  await expect(page.locator('[role="dialog"]:visible, #editor[data-tour-view="network"]').last()).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
});

test('gives every text field and select one size on every screen', async ({ page, isMobile }) => {
  const all: Box[] = [];
  await page.locator('.rows .row').filter({ hasText: 'Варочная' }).first().click();
  const ed = page.locator('#editor');
  await ed.getByRole('button', { name: /Ещё: список/ }).click();
  await page.getByRole('menuitem', { name: 'Вставить список текстом' }).click();
  all.push(...(await measure(page, 'editor')));
  for (const t of ['Линия и аппарат', 'Замеры', 'Заметки'] as const) {
    await editorTab(page, t);
    all.push(...(await measure(page, 'editor ' + t)));
  }
  if (isMobile) await page.getByRole('button', { name: 'Готово' }).click();

  await show(page, 'Параметры сети');
  all.push(...(await measure(page, 'net')));

  await show(page, 'Собрать группы из комнат');
  await page.locator('[role="dialog"]:visible .chip').first().click();
  all.push(...(await measure(page, 'rooms')));

  await show(page, 'Смета: работы и материалы');
  all.push(...(await measure(page, 'estimate')));

  await show(page, 'Замеры на щитке');
  const work = page.locator('[role="dialog"]:visible').last();
  await work.locator('summary', { hasText: 'Данные протокола' }).click();
  all.push(...(await measure(page, 'work')));

  await show(page, 'Мои данные');
  await page.getByRole('dialog', { name: 'Мои данные' }).getByRole('button', { name: /^Исполнитель и реквизиты/ }).click();
  all.push(...(await measure(page, 'my')));

  const h = isMobile ? 44 : 40;
  const hs = isMobile ? 40 : 34;
  expect(all.length).toBeGreaterThan(20);
  const off = all.filter(b => b.bw !== 1 || b.r !== 8 || b.pl !== 12 || (b.kind === 'field' && b.h !== h) || (b.kind === 'compact' && b.h !== hs) || (b.kind === 'area' && b.h < h * 2) || b.fs !== (isMobile ? 16 : 15));
  expect(off).toEqual([]);
});

test('keeps the search box and steppers at field height', async ({ page, isMobile }) => {
  await page.locator('.rows .row').filter({ hasText: 'Варочная' }).first().click();
  const ed = page.locator('#editor');
  const h = isMobile ? 44 : 40;
  const same = async (sel: string) => expect(Math.round((await ed.locator(sel).first().boundingBox())?.height ?? 0), sel).toBe(h);
  await same('.search');
  await same('.a-n .step');
  const power = await ed.locator('.a-w input').first().boundingBox();
  const step = await ed.locator('.a-n .step').first().boundingBox();
  expect(Math.round(step?.height ?? 0)).toBe(Math.round(power?.height ?? 0));
  await editorTab(page, 'Линия и аппарат');
  await same('.len-f .step');
});

test('draws every checkbox at one size', async ({ page }) => {
  await show(page, 'Сравнить варианты');
  const sizes = await page.locator('[role="dialog"]:visible input[type=checkbox]').evaluateAll(list => [...new Set(list.map(e => Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)))]);
  expect(sizes).toEqual(['20x20']);
});

test('shows appliance controls only in the row being edited', async ({ page, isMobile }) => {
  await page.locator('.rows .row').filter({ hasText: 'Розетки' }).first().click();
  const row = page.locator('#editor .app:not(.app-h)').nth(1);
  const more = row.getByRole('button', { name: 'Больше' });
  const qty = row.getByLabel('Количество');
  await row.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await expect(more).toHaveCSS('opacity', '0');
  const before = await qty.inputValue();
  const height = (await row.boundingBox())?.height;
  if (isMobile) await qty.tap();
  else await row.hover();
  await expect(more).toHaveCSS('opacity', '1');
  await more.click();
  await expect(qty).toHaveValue(String(Number(before) + 1));
  expect((await row.boundingBox())?.height).toBe(height);
});
