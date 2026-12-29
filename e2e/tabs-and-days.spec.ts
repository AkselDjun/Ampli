import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { go } from './nav';
import { editorTab } from './editor';
import { setStage } from './drawer';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '12');
  });
});

const revision = (page: Page) => page.evaluate(() => localStorage.getItem('ampli-project-revision'));

const change = async (page: Page, run: () => Promise<void>) => {
  const was = await revision(page);
  await run();
  await expect.poll(() => revision(page)).not.toBe(was);
};

const create = async (page: Page, name: string) => {
  await go(page, 'Новый проект');
  const np = page.getByRole('dialog', { name: 'Новый проект' });
  await np.getByRole('radio', { name: /Вручную/ }).check();
  await np.getByLabel('Название').fill(name);
  await change(page, () => np.getByRole('button', { name: 'Создать проект' }).click());
  await expect(np).toBeHidden();
  await page.getByRole('button', { name: 'Закрыть уведомление' }).click();
};

const open = async (page: Page, name: string) => {
  await go(page, 'Проекты');
  const sheet = page.getByRole('dialog', { name: 'Проекты' });
  await sheet.locator('.pjh-row', { hasText: name }).getByRole('button', { name: /^Действия:/ }).click();
  await page.getByRole('menuitem', { name: 'Открыть', exact: true }).click();
  await expect(sheet).toBeHidden();
};

const reload = async (page: Page) => {
  await page.reload();
  await expect(page.locator('.save-indicator')).toContainText('Сохранено');
  await go(page, 'Проекты');
  await expect(page.getByRole('dialog', { name: 'Проекты' }).locator('.pjh-row')).not.toHaveCount(1);
  await page.getByRole('dialog', { name: 'Проекты' }).press('Escape');
};

const groupName = (page: Page) => page.getByRole('textbox', { name: 'Название группы' });

test('правка перед самым закрытием вкладки остаётся после перехода в другой проект', async ({ page }) => {
  await page.goto('/');
  await create(page, 'Объект на Лесной');
  await create(page, 'Объект на Сурганова');
  await page.locator('.rows .row').first().click();
  await groupName(page).fill('Свет в зале');
  await reload(page);
  await expect(page.locator('.rows .row').first()).toContainText('Свет в зале');
  await open(page, 'Объект на Лесной');
  await reload(page);
  await open(page, 'Объект на Сурганова');
  await expect(page.locator('.rows .row').first()).toContainText('Свет в зале');
});

test('дублированная вкладка не затирает правку первой молча', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Хранилище общее для браузера, хватает компьютера');
  await page.goto('/');
  await create(page, 'Объект');
  const [copy] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => { window.open(location.href); })]);
  await expect(copy.locator('.rows .row').first()).toBeVisible();
  await expect(copy.locator('.save-indicator')).toContainText('Сохранено');
  await copy.locator('.rows .row').nth(1).click();
  await page.bringToFront();
  await page.locator('.rows .row').first().click();
  await change(page, () => groupName(page).fill('Правка из первой вкладки'));
  await copy.bringToFront();
  await groupName(copy).fill('Правка из второй вкладки');
  await expect.poll(async () => await copy.getByText(/Проект изменён в другой вкладке/).isVisible() || (await copy.evaluate(async () => {
    const db: IDBDatabase = await new Promise(ok => { const r = indexedDB.open('ampli-projects'); r.onsuccess = () => ok(r.result); });
    const all: { lines: { name: string }[] }[] = await new Promise(ok => { const r = db.transaction('p').objectStore('p').getAll(); r.onsuccess = () => ok(r.result); });
    db.close();
    return all.some(p => p.lines.some(l => l.name === 'Правка из второй вкладки'));
  }))).toBe(true);
  await page.reload();
  await expect(page.locator('.rows .row').first()).toContainText('Правка из первой вкладки');
});

test('заметки, добавленные в разные дни, закрываются по одной', async ({ page }) => {
  const note = (t: string) => page.getByRole('checkbox', { name: t });
  const add = async (t: string) => {
    await page.locator('.rows .row').nth(1).click();
    await editorTab(page, 'Заметки');
    const field = page.getByRole('textbox', { name: 'Новая заметка' });
    await field.fill(t);
    await change(page, () => field.press('Enter'));
    await expect(note(t)).toBeVisible();
    const back = page.locator('.ab-back');
    if (await back.isVisible()) await back.click();
  };
  await page.goto('/');
  await create(page, 'Объект');
  await reload(page);
  await add('Купить гребёнку');
  await reload(page);
  await add('Проверить коробку за шкафом');
  await page.locator('.rows .row').nth(1).click();
  await editorTab(page, 'Заметки');
  await note('Купить гребёнку').check();
  await expect(note('Купить гребёнку')).toBeChecked();
  await expect(note('Проверить коробку за шкафом')).not.toBeChecked();
});

test('удалённая после сметы группа видна в изменениях, даже если на другой день добавлена новая', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Номера групп выдаёт общий код, хватает компьютера');
  const add = async (name: string) => {
    await page.getByRole('button', { name: 'Добавить группу', exact: true }).locator('visible=true').first().click();
    await page.getByRole('menuitem', { name: /^Силовая/ }).click();
    await change(page, () => groupName(page).fill(name));
  };
  await page.goto('/');
  await create(page, 'Объект');
  await reload(page);
  await add('Насос скважины');
  await change(page, () => setStage(page, 'Расчёт', /^Смета отправлена/));
  await page.locator('.rows .row', { hasText: 'Насос скважины' }).click();
  await change(page, () => page.locator('#editor').getByRole('button', { name: 'Удалить группу' }).click());
  await reload(page);
  await add('Ворота');
  await go(page, 'Смета: работы и материалы');
  await expect(page.getByRole('dialog', { name: 'Смета' })).toContainText('Насос скважины: группа удалена');
});

test('старая вкладка, закрытая сразу после правки, не отменяет правку соседней', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'Хранилище общее для браузера, хватает компьютера');
  await page.goto('/');
  await create(page, 'Объект');
  const old = await context.newPage();
  await old.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await old.goto('/');
  await expect(old.locator('.save-indicator')).toContainText('Сохранено');
  await old.locator('.rows .row').nth(1).click();
  await page.locator('.rows .row').first().click();
  await change(page, () => groupName(page).fill('Правка из первой вкладки'));
  await groupName(old).fill('Правка из старой вкладки');
  await old.goto('about:blank');
  await page.reload();
  await expect(page.locator('.save-indicator')).toContainText('Сохранено');
  await expect(page.locator('.rows .row').first()).toContainText('Правка из первой вкладки');
});
