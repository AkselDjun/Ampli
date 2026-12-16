import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '5');
  });
});

const openExchange = async (page: Page) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill('Проекты');
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Проекты' });
  await expect(sheet).toBeVisible();
  await page.getByRole('button', { name: 'Действия: Пример: двухкомнатная квартира', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Копировать проект' }).click();
  await sheet.getByRole('tab', { name: 'Обмен и данные' }).click();
  return sheet;
};

test('пульт данных сохраняет файл проекта и резервную копию и показывает их состояние', async ({ page }) => {
  const sheet = await openExchange(page);
  const stats = sheet.getByRole('list', { name: 'Данные на этом устройстве' });
  await expect(stats.getByRole('listitem').filter({ hasText: 'Резервная копия' })).toContainText('Не сохранялась');
  await expect(sheet.getByRole('region', { name: 'Резервная копия всех проектов' })).toContainText('Пора сохранить');

  const file = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Сохранить в файл' }).click();
  expect((await file).suggestedFilename()).toMatch(/^ampli-.+\.json$/);

  const backup = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Сохранить резервную копию' }).click();
  expect((await backup).suggestedFilename()).toMatch(/\.json$/);
  await expect(stats.getByRole('listitem').filter({ hasText: 'Резервная копия' })).toContainText('Сегодня');
  await expect(sheet.getByRole('region', { name: 'Резервная копия всех проектов' })).toContainText('Свежая');

  await sheet.getByLabel('Пароль для ссылки и файлов').fill('тайна');
  await expect(stats.getByRole('listitem').filter({ hasText: 'Пароль для ссылок и файлов' })).toContainText('Задан');
  await expect(sheet.getByRole('button', { name: 'Скопировать ссылку на проект с паролем' })).toBeVisible();
});

test('отправка другого проекта без его открытия', async ({ page }) => {
  const sheet = await openExchange(page);
  const send = sheet.getByRole('region', { name: 'Отправить проект' });
  await send.getByLabel('Проект для отправки').selectOption({ label: 'Пример: двухкомнатная квартира' });
  await expect(send).toContainText('ampli-пример-двухкомнатная-квартира.json');
  await send.getByRole('button', { name: 'Отправить в Viber или Telegram' }).click();
  await expect(send.getByLabel('Текст сообщения')).toHaveValue(/#p=v1\./);
});

test('раскладка пульта: копия первой на телефоне, пароль справа на компьютере, без прокрутки вбок', async ({ page }, info) => {
  const sheet = await openExchange(page);
  const bk = await sheet.getByRole('region', { name: 'Резервная копия всех проектов' }).boundingBox();
  const send = await sheet.getByRole('region', { name: 'Отправить проект' }).boundingBox();
  const pass = await sheet.getByRole('region', { name: 'Защита паролем' }).boundingBox();
  if (info.project.name === 'phone') {
    expect(bk!.y).toBeLessThan(send!.y);
    expect(send!.y).toBeLessThan(pass!.y);
    for (const name of ['Скопировать ссылку на проект', 'QR-код', 'Отправить в Viber или Telegram', 'Сохранить в файл']) {
      const box = await sheet.getByRole('button', { name, exact: true }).locator('..').boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    for (const name of ['Сохранить резервную копию', 'Открыть из файла']) {
      const box = await sheet.getByRole('button', { name, exact: true }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  } else {
    expect(send!.y).toBeLessThan(bk!.y);
    expect(pass!.x).toBeGreaterThan(send!.x + send!.width);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`пульт данных без нарушений доступности, тема ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openExchange(page);
    const res = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
    expect(res.violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', '))).toEqual([]);
  });
}
