import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { editorTab, groupMessages, lineCard } from './editor';

const openGroup = async (page: Page, name: string): Promise<Locator> => {
  await page.locator('.rows .row').filter({ hasText: name }).first().click();
  const ed = page.locator('[aria-label="Редактор группы"]');
  await expect(ed).toBeVisible();
  return ed;
};

const top = async (l: Locator): Promise<number> => (await l.boundingBox())?.y ?? Number.NaN;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
});

test('splits the group into tabs under the result', async ({ page }) => {
  const ed = await openGroup(page, 'Варочная');
  const tabs = ed.getByRole('tab');
  await expect(tabs).toHaveText([/^Приборы/, /^Линия и аппарат/, /^Замеры/, /^Заметки/, /^Расчёт/]);
  expect(await top(ed.locator('.ed-res'))).toBeLessThan(await top(tabs.first()));
  expect(await top(tabs.first())).toBeLessThan(await top(ed.locator('.apps')));
  await tabs.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(ed.getByRole('tab', { name: 'Линия и аппарат' })).toBeFocused();
  await expect(ed.getByRole('textbox', { name: 'Длина до распредкоробки, м' })).toBeVisible();
  await expect(ed.locator('.apps')).toBeHidden();
});

test('puts one group of a room on its own RCBO while the rest stay under the room RCD', async ({ page }) => {
  const ed = await openGroup(page, 'Стиральная машина');
  await editorTab(page, 'Линия и аппарат');
  await expect(ed.getByRole('combobox', { name: 'Помещение для УЗО' })).toBeVisible();
  await lineCard(page, 'Защита от утечки');
  const prot = ed.getByRole('radiogroup', { name: 'Защита от утечки' });
  await prot.getByRole('radio', { name: 'Дифавтомат' }).check();
  await expect(ed.getByRole('combobox', { name: 'Помещение для УЗО' })).toHaveCount(0);
  await expect(ed.getByText(/дифавтомат\s10\s?мА/).first()).toBeVisible();
  await prot.getByRole('radio', { name: 'УЗО помещения' }).check();
  await expect(ed.getByRole('combobox', { name: 'Помещение для УЗО' })).toBeVisible();
});

test('shows the formula of a value on click and all of them in the calculation tab', async ({ page }) => {
  const ed = await openGroup(page, 'Варочная');
  await ed.getByRole('button', { name: /^Потеря напряжения/ }).click();
  await expect(ed.getByRole('region', { name: 'Формула: Потеря напряжения' })).toBeVisible();
  await ed.getByRole('button', { name: 'Скрыть формулу' }).click();
  const calc = await editorTab(page, 'Расчёт');
  await expect(calc.locator('dt')).toHaveText(['Нагрузка', 'Ток', 'Автомат', 'Кабель', 'Потеря напряжения', 'Короткое замыкание']);
});

test('steps to the next group and keeps the open tab', async ({ page, isMobile }) => {
  test.skip(isMobile, 'on a phone the group is opened from the list');
  const ed = await openGroup(page, 'Свет: комнаты');
  await editorTab(page, 'Линия и аппарат');
  const name = ed.getByRole('textbox', { name: 'Название группы' });
  const before = await name.inputValue();
  await ed.getByRole('button', { name: 'Следующая группа' }).click();
  await expect(name).not.toHaveValue(before);
  await expect(ed.getByRole('tab', { name: 'Линия и аппарат' })).toHaveAttribute('aria-selected', 'true');
});

for (const width of [320, 375, 430]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`phone ${width} px, ${scheme} theme`, () => {
      test.use({ viewport: { width, height: 800 }, colorScheme: scheme, reducedMotion: 'reduce' });

      test('fits the screen in every tab and passes axe', async ({ page }) => {
        const ed = await openGroup(page, 'Варочная');
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(over).toBeLessThanOrEqual(1);
        expect((await top(ed.getByRole('tab').first())) - (await top(ed))).toBeLessThan(500);
        for (const name of ['Приборы', 'Линия и аппарат', 'Замеры', 'Заметки', 'Расчёт'] as const) {
          await editorTab(page, name);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
          const res = await new AxeBuilder({ page }).include('#editor').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
          expect(res.violations.map(v => v.id), name).toEqual([]);
        }
      });
    });
  }
}

for (const width of [320, 375]) {
  test.describe(`appliance rows at ${width} px`, () => {
    test.use({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });

    test('keeps the quantity stepper readable and large enough to tap', async ({ page }) => {
      const ed = await openGroup(page, 'Свет: комнаты');
      const qty = ed.getByRole('textbox', { name: 'Количество' }).first();
      await qty.scrollIntoViewIfNeeded();
      const box = await qty.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(40);
      const res = await new AxeBuilder({ page }).include('#editor .apps').withRules(['target-size']).analyze();
      expect(res.violations.map(v => v.id)).toEqual([]);
    });
  });
}

test('показывает запас линии по длине и мощности и не выходит за край карточки', async ({ page }) => {
  const ed = await openGroup(page, 'Варочная');
  await editorTab(page, 'Линия и аппарат');
  const note = ed.locator('.lks-w .len-note').first();
  await expect(note).toHaveText('Кабеля 4 мм² хватит до 31 м. Дальше ток КЗ станет мал для C32.');
  const len = ed.getByRole('textbox', { name: 'Длина до распредкоробки, м' });
  await len.fill('31');
  await expect(note).toContainText('на пределе по длине');
  await expect(ed.locator('.ed-res')).toContainText('4');
  await len.fill('32');
  await expect((await groupMessages(page)).locator('.notes').first()).toContainText('Сечение увеличено до 6 мм²');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('правка линии и замечания не сдвигают вкладки и не меняют высоту карточки', async ({ page }) => {
  const ed = await openGroup(page, 'Посудомойка');
  await editorTab(page, 'Линия и аппарат');
  const shape = () => page.evaluate(() => {
    const card = document.querySelector('.ed')!.getBoundingClientRect();
    return [Math.round(document.querySelector('.ed > .tabbar')!.getBoundingClientRect().top - card.top), Math.round(card.height)];
  });
  const start = await shape();
  const len = ed.getByRole('textbox', { name: 'Длина до распредкоробки, м' });
  await len.fill('');
  expect(await shape(), 'пустая длина').toEqual(start);
  await len.fill('12');
  const pop = await lineCard(page, 'Автомат');
  await pop.getByLabel('Номинал').selectOption('6');
  await expect(ed.locator('.ed-sub')).toContainText('Нарушение');
  expect(await shape(), 'нарушение').toEqual(start);
  await page.keyboard.press('Escape');
  await expect(pop).toBeHidden();
  await expect(ed.getByRole('region', { name: 'Автомат' })).toContainText('Задано вами');
  expect(await shape(), 'отметка «Задано вами»').toEqual(start);
  await ed.getByRole('button', { name: /^Ток/ }).click();
  await expect(ed.getByRole('region', { name: 'Формула: Ток' })).toBeVisible();
  expect(await shape(), 'формула').toEqual(start);
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe('окошки карточек, ' + scheme, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });
    test('помещаются на экран и проходят axe', async ({ page }) => {
      await openGroup(page, 'Варочная');
      await editorTab(page, 'Линия и аппарат');
      for (const name of ['Автомат', 'Защита от утечки', 'Кабель'] as const) {
        const pop = await lineCard(page, name);
        const box = (await pop.boundingBox())!;
        const view = page.viewportSize()!;
        expect(box.x, name).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, name).toBeLessThanOrEqual(view.width);
        expect(box.y, name).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, name).toBeLessThanOrEqual(view.height);
        const res = await new AxeBuilder({ page }).include('.lpop').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        expect(res.violations.map(v => v.id), name).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(pop).toBeHidden();
      }
    });
  });
}
