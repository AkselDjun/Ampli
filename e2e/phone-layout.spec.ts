import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { toolsGo } from './drawer';

const open = async (page: Page, size?: 'l') => {
  await page.addInitScript(l => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    if (l) localStorage.setItem('ampli-size', l);
  }, size ?? '');
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Свет: комнаты/ }).first()).toBeVisible();
};

const textBox = (el: Locator) => el.evaluate(node => {
  const r = document.createRange();
  r.selectNodeContents(node);
  const b = r.getBoundingClientRect();
  return { left: b.left, right: b.right };
});

test('в «Поиске неисправности» на экране 320 px в крупном режиме ответы помещаются в переключатель', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'узкий экран только на телефоне');
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, 'l');
  await toolsGo(page, 'Поиск неисправности');
  const sheet = page.getByRole('dialog', { name: 'Поиск неисправности' });
  const last = sheet.getByText('Отключает с прибором', { exact: true }).first();
  await last.scrollIntoViewIfNeeded();
  const words = [await textBox(sheet.getByText('Держит', { exact: true }).first()), await textBox(last)];
  const field = await sheet.getByRole('list', { name: 'Группы щитка' }).boundingBox();
  if (!field) throw new Error('нет списка групп');
  expect(Math.round(words[1].right)).toBeLessThanOrEqual(Math.round(field.x + field.width));
  expect(Math.round(words[0].left)).toBeGreaterThanOrEqual(Math.round(field.x));
});

test('мощность LED-ленты не закрыта единицей «Вт/м»', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'узкие поля приборов только на телефоне');
  await open(page);
  await page.getByRole('button', { name: /Свет: кухня/ }).first().click();
  const power = page.getByRole('textbox', { name: 'Мощность, Вт на метр' }).filter({ visible: true });
  await expect(power).toHaveValue(/^9[.,]6$/);
  const gap = await power.evaluate((el: HTMLInputElement) => {
    const unit = getComputedStyle(el.parentElement as HTMLElement, '::after');
    const pen = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
    pen.font = unit.fontWeight + ' ' + unit.fontSize + ' ' + unit.fontFamily;
    const word = pen.measureText(unit.content.replace(/"/g, '')).width;
    return { unit: unit.content, free: parseFloat(getComputedStyle(el).paddingRight) - parseFloat(unit.right) - word };
  });
  expect(gap.unit).toContain('Вт/м');
  expect(gap.free).toBeGreaterThanOrEqual(0);
});
