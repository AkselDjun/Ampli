import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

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
  return sheet;
};

const rowMenu = async (page: Page, name: string, item: string | RegExp) => {
  await page.getByRole('button', { name: 'Действия: ' + name, exact: true }).click();
  await page.getByRole('menuitem', { name: item }).click();
};

test('список проектов со сводкой, поиском, архивом и удалением с подтверждением', async ({ page }) => {
  const sheet = await openProjects(page);
  const list = sheet.getByRole('list', { name: 'Проекты' });
  const sample = 'Пример: двухкомнатная квартира';
  const copy = sample + ' (копия)';
  await expect(sheet.getByRole('region', { name: 'Сводка по объектам' })).toContainText('В работе');
  await expect(list.getByRole('listitem')).toHaveCount(1);

  await rowMenu(page, sample, 'Копировать проект');
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list).toContainText(copy);

  const find = sheet.getByRole('searchbox', { name: /^Найти проект/ });
  await find.fill('копия');
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await find.fill('нет такого объекта');
  await expect(sheet.getByText('Ничего не нашли. Проверьте написание или очистите поиск')).toBeVisible();
  await find.fill('');

  await rowMenu(page, copy, 'В архив');
  const chips = sheet.getByRole('group', { name: 'Показать проекты' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  const archive = chips.getByRole('button', { name: /^Архив/ });
  await archive.click();
  await expect(archive).toHaveAttribute('aria-pressed', 'true');
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('В архиве');

  await rowMenu(page, copy, 'Вернуть из архива');
  await expect(chips.getByRole('button', { name: /^Все/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(list.getByRole('listitem')).toHaveCount(2);

  await rowMenu(page, copy, 'Удалить…');
  const confirm = page.getByRole('dialog', { name: 'Удалить проект?' });
  await confirm.getByRole('button', { name: 'Оставить' }).click();
  await expect(confirm).toBeHidden();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await rowMenu(page, copy, 'Удалить…');
  await confirm.getByRole('button', { name: 'Удалить проект' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).not.toContainText(copy);
});

test('карточка объекта меняет данные проекта и открывает его', async ({ page, isMobile }) => {
  const sheet = await openProjects(page);
  const sample = 'Пример: двухкомнатная квартира';
  await rowMenu(page, sample, 'Копировать проект');
  await expect(sheet.getByRole('list', { name: 'Проекты' }).getByRole('listitem')).toHaveCount(2);
  let card;
  if (isMobile) {
    await rowMenu(page, sample, 'Карточка объекта');
    card = page.getByRole('dialog', { name: sample });
  } else {
    await sheet.getByRole('button', { name: sample, exact: true }).click();
    card = sheet.getByRole('complementary', { name: 'Карточка объекта: ' + sample });
  }
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Изменить' }).click();
  await card.getByLabel('Объект, адрес').fill('Минск, ул. Сурганова, 5');
  await card.getByRole('button', { name: 'Готово' }).click();
  await expect(card).toContainText('Минск, ул. Сурганова, 5');
  await card.getByRole('button', { name: 'Открыть проект' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText('Открыт проект: ' + sample)).toBeVisible();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`экран «Проекты» без нарушений доступности, тема ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openProjects(page);
    const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(res.violations).toEqual([]);
  });
}
