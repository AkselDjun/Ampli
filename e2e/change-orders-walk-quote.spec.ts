import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const palette = async (page: Page, text: string) => {
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill(text);
  await page.keyboard.press('Enter');
};

const ownProject = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  const len = page.locator('#editor input[inputmode="decimal"]').first();
  await len.fill('30');
  await len.press('Tab');
  const back = page.locator('.ab-back');
  if (await back.isVisible()) await back.click();
};

const range = async (page: Page) => {
  const t = await page.getByRole('region', { name: 'Материалы и работы' }).innerText();
  const m = /([\d\s\u00a0]+)\s–\s([\d\s\u00a0]+)\sBYN/.exec(t);
  return m ? [Number(m[1].replace(/\D/g, '')), Number(m[2].replace(/\D/g, ''))] : [0, 0];
};

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('вилка цены по площади растёт на бетонных стенах и копируется для заказчика', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
      await page.goto('/');
      await expect(page.locator('.rows .row').first()).toBeVisible();
      await palette(page, 'Прикинуть цену');
      const d = page.getByRole('dialog', { name: 'Прикинуть цену' });
      await d.getByRole('radio', { name: '2', exact: true }).check();
      await d.getByLabel('Площадь, м²').fill('60');
      await expect(d.getByRole('region', { name: 'Материалы и работы' })).toContainText('BYN');
      const [lo, brick] = await range(page);
      expect(brick).toBeGreaterThan(lo);
      await d.getByLabel('Стены').selectOption({ label: 'Бетон, монолит' });
      await expect.poll(async () => (await range(page))[1]).toBeGreaterThan(brick);
      expect(await scan(page)).toEqual([]);
      await d.getByRole('button', { name: 'Скопировать для заказчика' }).click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Предварительная стоимость электромонтажа');
    });

    test('черновой обход: точка переносится, новая точка добавляется, обе уходят в доп. работы', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
      await page.goto('/#work/walk');
      const d = page.getByRole('dialog', { name: 'Приёмка' });
      await expect(d.getByRole('tab', { name: /Обход/ })).toHaveAttribute('aria-selected', 'true');
      const first = d.getByRole('group', { name: /^Решение:/ }).first();
      await first.getByRole('button', { name: 'На месте' }).click();
      await expect(first.getByRole('button', { name: 'На месте' })).toHaveAttribute('aria-pressed', 'true');
      const second = d.getByRole('group', { name: /^Решение:/ }).nth(1);
      await second.getByRole('button', { name: 'Перенести' }).click();
      const note = d.getByRole('textbox', { name: /^Куда перенести:/ });
      await note.fill('на 30 см левее');
      await note.blur();
      await d.getByRole('textbox', { name: 'Новая точка' }).fill('Розетка у дивана');
      await d.getByRole('button', { name: 'Добавить', exact: true }).click();
      await expect(d.getByText('Розетка у дивана', { exact: true })).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await d.getByRole('button', { name: 'Перенести в доп. работы · 2' }).click();
      await expect(page.getByText(/В изменения к смете добавлено: 2 работы/)).toBeVisible();
      await page.goto('/#report/estimate');
      const r = page.getByRole('dialog', { name: /Отчёт/ });
      await expect(r.getByRole('textbox', { name: 'Работа 2', exact: true })).toHaveValue(/^Дополнительная точка: Розетка у дивана/);
    });

    test('изменения после сметы записываются с суммой доп. работ и печатаются для подписи', async ({ page }) => {
      await ownProject(page);
      await page.getByRole('button', { name: 'Этап: Расчёт. Сменить этап' }).click();
      await page.getByRole('menuitem', { name: /^Смета отправлена/ }).click();
      await page.goto('/#report/estimate');
      const r = page.getByRole('dialog', { name: /Отчёт/ });
      const card = r.getByRole('region', { name: 'Изменения после сметы' });
      await card.getByRole('button', { name: '+ Работа' }).click();
      await card.getByRole('textbox', { name: 'Работа 1', exact: true }).fill('Перенос розетки');
      const qty = card.getByRole('textbox', { name: 'Количество: Перенос розетки' });
      await qty.fill('2');
      await qty.blur();
      const price = card.getByRole('textbox', { name: 'Цена: Перенос розетки' });
      await price.fill('25');
      await price.blur();
      await expect(card.getByRole('cell', { name: '50,00' })).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await card.getByRole('button', { name: 'Записать изменения № 1' }).click();
      await expect(card.getByRole('list', { name: 'Записанные изменения' })).toContainText('Изменения № 1');
      await page.evaluate(() => { window.print = () => undefined; });
      await card.getByRole('button', { name: 'Печать изменений № 1' }).click();
      await page.emulateMedia({ media: 'print' });
      const doc = page.locator('.printdoc');
      await expect(doc.locator('h1')).toHaveText('Изменения к смете № 1');
      await expect(doc).toContainText('Сумма с изменениями50,00 BYN');
    });
  });
}
