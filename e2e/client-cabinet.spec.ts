import { expect, test } from '@playwright/test';
import { unfold } from './nav';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { setStage } from './drawer';
import { editorTab } from './editor';

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const ownProjectWithOrder = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await page.locator('.rows .row').nth(1).click();
  await editorTab(page, 'Линия и аппарат');
  const len = page.getByRole('textbox', { name: 'Длина до распредкоробки, м' });
  await len.fill('30');
  await len.press('Tab');
  const back = page.locator('.ab-back');
  if (await back.isVisible()) await back.click();
  await setStage(page, 'Расчёт', /^Смета отправлена/);
  await page.goto('/#estimate');
  const r = page.getByRole('dialog', { name: 'Смета' });
  await unfold(page, 'Изменения после сметы');
  const card = r.getByRole('region', { name: 'Изменения после сметы' });
  await card.getByRole('button', { name: '+ Работа' }).click();
  await card.getByRole('textbox', { name: 'Работа 1', exact: true }).fill('Перенос розетки');
  const price = card.getByRole('textbox', { name: 'Цена: Перенос розетки' });
  await price.fill('25');
  await price.blur();
  await card.getByRole('button', { name: 'Записать изменения № 1' }).click();
  await expect(card.getByRole('list', { name: 'Записанные изменения' })).toContainText('без подписи заказчика');
  return r;
};

const clip = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('заказчик по ссылке видит смету, этапы, изменения и оплату и согласует изменения, мастер записывает согласование', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
      const r = await ownProjectWithOrder(page);
      await r.getByRole('button', { name: 'Скопировать ссылку для клиента' }).click();
      await expect.poll(() => clip(page)).toContain('#e=');
      const link = await clip(page);
      const code = (await r.getByRole('group', { name: 'Код для согласования' }).locator('.code-n').innerText()).replace(/\D/g, '');
      expect(code).toHaveLength(6);

      await page.goto(link);
      const cab = page.getByRole('main');
      await expect(cab.getByText('Кабинет заказчика')).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: /Ждут вашего согласования: изменения №\s1/ })).toBeVisible();
      await expect(cab.getByRole('tab', { name: 'Смета' })).toHaveAttribute('aria-selected', 'true');
      await expect(cab.getByRole('button', { name: 'Отправить согласование мастеру' })).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await cab.getByRole('tab', { name: 'Этапы' }).click();
      const now = cab.locator('[aria-current="step"]');
      await expect(now).toContainText('Смета на согласовании');
      await expect(now).toContainText('Сейчас');
      expect(await scan(page)).toEqual([]);

      await cab.getByRole('tab', { name: /Изменения/ }).click();
      const order = cab.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /Изменения №\s1/ }) });
      await expect(order).toContainText('Перенос розетки');
      await expect(order).toContainText('Ждёт согласования');
      expect(await scan(page)).toEqual([]);

      await cab.getByRole('tab', { name: 'Оплата' }).click();
      await expect(cab.getByRole('heading', { name: 'Реквизиты для оплаты' })).toBeVisible();
      await expect(cab).toContainText('ждёт согласования');
      expect(await scan(page)).toEqual([]);

      await cab.getByRole('tab', { name: /Изменения/ }).click();
      await cab.getByRole('button', { name: 'Согласовать изменения № 1' }).click();
      const sign = page.getByRole('dialog', { name: 'Согласовать изменения № 1' });
      await expect(sign).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await sign.getByLabel('Код от мастера').fill(code);
      await sign.getByRole('button', { name: 'Отправить мастеру' }).click();
      await expect.poll(() => clip(page)).toContain('Согласую изменения № 1');
      const reply = (await clip(page)).split(' ').find(w => w.includes('#a='))!;

      await page.goto(reply);
      const d = page.getByRole('dialog', { name: 'Заказчик согласовал изменения № 1' });
      await expect(d.getByText('Код подтверждён')).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await d.getByRole('button', { name: 'Записать в проект' }).click();
      await expect(page.getByText('Изменения № 1 согласованы заказчиком')).toBeVisible();
      await unfold(page, 'Изменения после сметы');
      const card = page.getByRole('dialog', { name: 'Смета' }).getByRole('region', { name: 'Изменения после сметы' });
      await expect(card.getByRole('list', { name: 'Записанные изменения' })).toContainText('заказчик согласовал по ссылке');
    });
  });
}
