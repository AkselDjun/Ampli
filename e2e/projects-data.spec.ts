import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const SAMPLE = 'Пример: двухкомнатная квартира';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '6');
  });
});

const openProjects = async (page: Page) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill('Проекты');
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Проекты' });
  await expect(sheet).toBeVisible();
  await page.getByRole('button', { name: 'Действия: ' + SAMPLE, exact: true }).click();
  await page.getByRole('menuitem', { name: 'Копировать проект' }).click();
  await expect(sheet.getByRole('list', { name: 'Проекты' }).getByRole('listitem')).toHaveCount(2);
  return sheet;
};

const cardOf = async (page: Page, sheet: Locator, name: string) => {
  const side = sheet.getByRole('complementary', { name: /^Карточка объекта/ });
  if (await side.isVisible()) {
    await sheet.getByRole('button', { name, exact: true }).click();
    await expect(side).toHaveAccessibleName('Карточка объекта: ' + name);
    return side;
  }
  await page.getByRole('button', { name: 'Действия: ' + name, exact: true }).click();
  await page.getByRole('menuitem', { name: /^Карточка объекта/ }).click();
  const card = page.getByRole('dialog', { name });
  await expect(card).toBeVisible();
  return card;
};

const summary = (sheet: Locator) => sheet.getByRole('region', { name: 'Сводка по объектам' });

test('резервная копия видна в сводке проектов и сохраняется оттуда и из меню', async ({ page }) => {
  const sheet = await openProjects(page);
  await expect(sheet.getByRole('tab')).toHaveCount(0);
  await expect(summary(sheet)).toContainText('Резервная копия');
  await expect(summary(sheet)).toContainText('Не сохранялась');

  const backup = page.waitForEvent('download');
  await summary(sheet).getByRole('button', { name: 'Сохранить копию' }).click();
  expect((await backup).suggestedFilename()).toMatch(/^ampli-backup-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(summary(sheet)).toContainText('Сегодня');
  await expect(summary(sheet)).toContainText('изменений нет');

  await sheet.getByRole('button', { name: 'Файл и примеры' }).click();
  const again = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /^Сохранить резервную копию/ }).click();
  expect((await again).suggestedFilename()).toMatch(/\.json$/);
  await expect(sheet.locator('input[type="password"]')).toHaveCount(0);
});

test('отправка любого проекта из его карточки без открытия', async ({ page, isMobile }) => {
  const sheet = await openProjects(page);
  const opened = () => sheet.getByRole('list', { name: 'Проекты' }).getByRole('listitem').filter({ has: page.getByText('Открыт', { exact: true }) });
  const before = await opened().textContent();
  const card = await cardOf(page, sheet, SAMPLE);
  const send = card.getByRole('region', { name: 'Отправить проект' });
  await expect(send).toContainText('ampli-пример-двухкомнатная-квартира.json');
  const file = page.waitForEvent('download');
  await send.getByRole('button', { name: 'Сохранить в файл' }).click();
  expect((await file).suggestedFilename()).toBe('ampli-пример-двухкомнатная-квартира.json');
  await send.getByRole('button', { name: 'Отправить в Viber или Telegram' }).click();
  await expect(send.getByLabel('Текст сообщения')).toHaveValue(/#p=v1\./);
  if (isMobile) await page.keyboard.press('Escape');
  await expect(opened()).toHaveText(before ?? '');
});

test('файл проекта, перетащенный в окно, добавляется в список', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Перетаскивание файлов есть только на компьютере');
  const sheet = await openProjects(page);
  const list = sheet.getByRole('list', { name: 'Проекты' });
  const data = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([JSON.stringify({ name: 'Из письма', lines: [], cfg: {} })], 'p.json', { type: 'application/json' }));
    return dt;
  });
  await list.dispatchEvent('dragover', { dataTransfer: data });
  await expect(sheet.getByText('Отпустите, чтобы открыть')).toBeVisible();
  await list.dispatchEvent('drop', { dataTransfer: data });
  await expect(sheet.getByText('Отпустите, чтобы открыть')).toBeHidden();
  await expect(page.getByText('Добавлено проектов: 1')).toBeVisible();
  await expect(list).toContainText('Из письма');
});

test('сводка и карточка без обрезанных подписей и прокрутки вбок, цели не меньше 44 px на телефоне', async ({ page }, info) => {
  const sheet = await openProjects(page);
  const labels = summary(sheet).locator('.pjh-kpi > *');
  for (const el of await labels.all()) {
    expect(await el.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  }
  const card = await cardOf(page, sheet, SAMPLE);
  if (info.project.name === 'phone') {
    for (const name of ['Скопировать ссылку на проект', 'QR-код', 'Отправить в Viber или Telegram', 'Сохранить в файл']) {
      const box = await card.getByRole('button', { name, exact: true }).locator('..').boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const box = await summary(sheet).getByRole('button', { name: 'Сохранить копию' }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('сообщить о проблеме можно из шестерёнки', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Настройки и обучение/ }).click();
  await page.getByRole('menuitem', { name: /^Сообщить о проблеме/ }).click();
  const d = page.getByRole('dialog', { name: 'Сообщить о проблеме' });
  await expect(d.getByRole('button', { name: 'Скачать отчёт' })).toBeVisible();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`проекты с данными устройства без нарушений доступности, тема ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openProjects(page);
    const res = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
    expect(res.violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', '))).toEqual([]);
  });
}
