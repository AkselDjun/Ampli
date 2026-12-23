import { expect, test, type Page } from '@playwright/test';
import { go } from './nav';
import { editorTab, groupMessages, lineCard } from './editor';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

const clipped = (page: Page) =>
  page.getByRole('complementary', { name: 'Итоги расчёта' }).evaluate(col =>
    Array.from(col.querySelectorAll<HTMLElement>('.box'))
      .filter(b => b.getClientRects().length > 0)
      .map(b => ({ box: b.className, scroll: b.scrollHeight, client: b.clientHeight }))
      .filter(b => b.scroll > b.client + 1)
  );

const openNetwork = async (page: Page) => {
  await go(page, 'Параметры сети');
  return page.getByRole('region', { name: 'Параметры сети' });
};

const addPowerGroup = async (page: Page) => {
  await page.getByRole('button', { name: 'Добавить группу' }).locator('visible=true').first().click();
  await page.getByRole('menuitem', { name: 'Силовая' }).click();
};

for (const size of [{ width: 1366, height: 768 }, { width: 1440, height: 900 }]) {
  test(`правая колонка ${size.width}×${size.height} прокручивается и не обрезает щиток, итоги и проверки`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'три колонки только на компьютере');
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.getByRole('button', { name: /^Группа \d+/ }).nth(8)).toBeVisible();
    const col = page.getByRole('complementary', { name: 'Итоги расчёта' });
    await expect(col.locator('.box.todo')).toBeVisible();
    await expect(col.locator('.sk-box')).toHaveCount(0);
    expect(await clipped(page)).toEqual([]);

    const net = await openNetwork(page);
    await net.getByRole('radio', { name: '3 фазы' }).check();
    await page.keyboard.press('Escape');
    await expect(net).toBeHidden();
    await expect(page.getByRole('region', { name: 'Сводка проекта' }).getByText('Ток самой загруженной фазы')).toBeVisible();
    expect(await clipped(page)).toEqual([]);
  });
}

for (const size of [{ width: 1100, height: 760 }, { width: 1440, height: 900 }, { width: 820, height: 1180 }]) {
  test(`страница ${size.width}×${size.height} не длиннее экрана: прокручиваются только колонки`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'колонки с прокруткой только на планшете и компьютере');
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.getByRole('button', { name: /^Группа \d+/ }).nth(8)).toBeVisible();
    await page.getByRole('region', { name: 'Группы линий' }).getByRole('button', { name: /^Группа 13/ }).click();
    const extra = await page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight);
    expect(extra).toBeLessThanOrEqual(1);
  });
}

test('группа в ванной получает совет об УЗО 10 мА по ТКП 339-2022 п. 4.3.18.5 и СН 4.04.01-2019 п. 16.3.13', async ({ page }) => {
  await page.goto('/');
  await addPowerGroup(page);
  const ed = page.getByRole('region', { name: 'Редактор группы' });
  await editorTab(page, 'Линия и аппарат');
  await ed.getByRole('combobox', { name: 'Помещение для УЗО' }).fill('Санузел');
  await editorTab(page, 'Приборы');
  await ed.getByRole('searchbox', { name: 'Найти прибор' }).fill('Водонагреватель');
  await ed.getByRole('button', { name: /Водонагреватель/ }).first().click();
  await expect(ed.getByText(/^Санузел, .*УЗО 30\sмА/)).toBeVisible();
  await groupMessages(page);
  const advice = ed.getByRole('note').filter({ hasText: 'Помещение похоже на мокрое: УЗО 10 мА' });
  await expect(advice).toContainText('ТКП 339-2022 с изм. № 1, п. 4.3.18.5; СН 4.04.01-2019, п. 16.3.13');
  await page.keyboard.press('Escape');
  await editorTab(page, 'Линия и аппарат');
  await lineCard(page, 'Защита от утечки');
  await expect(ed.getByRole('radiogroup', { name: 'Условия' })).toBeVisible();
  await expect(ed.getByRole('radio', { name: 'Обычные' })).toBeChecked();

  await page.keyboard.press('Escape');
  await groupMessages(page);
  await advice.getByRole('button', { name: 'Отметить как мокрое' }).click();
  await expect(ed.getByText(/^Санузел, .*УЗО 10\sмА/)).toBeVisible();
  await expect(advice).toHaveCount(0);
  await lineCard(page, 'Защита от утечки');
  await expect(ed.getByRole('radio', { name: 'Вне помещения или особо опасные' })).toBeChecked();
});

test('на телефоне новая группа открывается сразу, а сообщение не закрывает поля', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'телефон');
  await page.goto('/');
  await addPowerGroup(page);
  const ed = page.getByRole('region', { name: 'Редактор группы' });
  await expect(ed.getByRole('textbox', { name: 'Название группы' })).toHaveValue('Силовая');
  const zone = page.getByRole('status').filter({ hasText: 'Добавлена группа: Силовая' });
  const toast = zone.locator('> *').first();
  await expect(toast).toBeVisible();
  await expect(zone.getByRole('button', { name: 'Открыть' })).toHaveCount(0);
  const t = await toast.boundingBox();
  const fields = await ed.locator('input, select, textarea').evaluateAll(els =>
    els.filter(e => e.getClientRects().length > 0).map(e => {
      const r = e.getBoundingClientRect();
      return { name: e.getAttribute('aria-label') ?? '', top: r.top, bottom: r.bottom };
    })
  );
  expect(fields.filter(f => t && f.bottom > t.y && f.top < t.y + t.height)).toEqual([]);
});
