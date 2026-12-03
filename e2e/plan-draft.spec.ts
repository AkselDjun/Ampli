import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const quiet = async (page: Page) => {
  for (const x of await page.getByRole('button', { name: 'Закрыть уведомление' }).all()) await x.click().catch(() => undefined);
};

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const theme of ['light', 'dark'] as const) {
  test(`черновик по планировке, ${theme === 'dark' ? 'тёмная' : 'светлая'} тема: после обычного создания проекта фото и описание заменяют группы шаблона, мокрые зоны отдельно (ТКП 339-2022)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/');
    await page.getByRole('button', { name: /Пример: двухкомнатная/ }).first().click();
    await page.getByRole('menuitem', { name: /Новый проект/ }).click();
    const pr = page.getByRole('dialog', { name: 'Проекты' });
    await quiet(page);
    await pr.getByRole('button', { name: /2-комнатная/ }).click();
    await pr.getByLabel('Объект, адрес').fill('Минск, Притыцкого 101-45');
    const offer = pr.getByRole('region', { name: 'Есть планировка квартиры?' });
    await expect(offer).toBeVisible();
    expect(await scan(page)).toEqual([]);
    await quiet(page);
    await offer.getByRole('button', { name: 'Загрузить планировку' }).click();

    const d = page.getByRole('dialog', { name: 'Черновик по планировке' });
    await expect(d).toBeVisible();
    await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: PNG });
    await expect(d.getByRole('img', { name: /Планировка квартиры: plan.png/ })).toBeVisible();
    await d.getByLabel('Коротко о квартире и пожеланиях заказчика').fill('Трёшка, раздельный санузел, индукция, бойлер, тёплый пол в ванной');
    await expect(d.getByText('Индукционная варочная панель')).toBeVisible();
    await expect(d.getByRole('textbox', { name: 'Жилые комнаты, количество' })).toHaveValue('3');
    expect(await scan(page)).toEqual([]);
    expect(await noSideScroll(page)).toBe(true);
    await quiet(page);
    await d.getByRole('button', { name: 'Собрать черновик' }).click();

    await expect(d.getByText('Учтено из описания')).toBeVisible();
    const bath = d.getByRole('region', { name: 'Ванная' });
    await expect(bath.getByText('мокрая зона')).toBeVisible();
    await expect(bath.getByText('Водонагреватель').first()).toBeVisible();
    expect(await scan(page)).toEqual([]);
    expect(await noSideScroll(page)).toBe(true);
    await quiet(page);
    await d.getByRole('button', { name: 'Заменить группы' }).click();
    await d.getByRole('button', { name: /Заменить \d+ групп/ }).click();

    await expect(d).toBeHidden();
    await expect(page.getByText(/Группы собраны по планировке/)).toBeVisible();
  });
}
