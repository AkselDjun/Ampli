import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { go } from './nav';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '6');
    for (const c of ['calc', 'build', 'docs']) localStorage.setItem('ampli-chapter-hint-' + c, '1');
    for (const s of ['steps', 'walk', 'estimate', 'mydata']) localStorage.setItem('ampli-section-hint-' + s, '1');
  });
});

const openGroup = async (page: Page, no: string) => {
  const row = page.getByRole('region', { name: 'Группы линий' }).getByRole('button', { name: new RegExp('^Группа ' + no) });
  await row.click();
};

const openHouseSample = async (page: Page) => {
  await page.goto('/');
  await go(page, 'Проекты');
  await page.getByRole('button', { name: /Файл и примеры/ }).click();
  await page.getByRole('menuitem', { name: /частного дома/ }).click();
  await expect(page.getByRole('button', { name: /^Проект: Пример: частный дом/ })).toBeVisible();
  await page.goto('/');
};

test('цена материала с запятой, набранная с клавиатуры, остаётся 5,4 BYN, а не 54', async ({ page }) => {
  test.fail();
  await page.goto('/#estimate');
  const price = page.getByRole('textbox', { name: 'Цена: Щиток на 36 модулей' });
  await price.click();
  await price.pressSequentially('5,4');
  await price.blur();
  await expect(price).toHaveValue(/^5[,.]4$/);
});

test('расценка работы с запятой, набранная с клавиатуры, остаётся 7,5 BYN, а не 75', async ({ page }) => {
  test.fail();
  await page.goto('/#estimate');
  const rate = page.getByRole('textbox', { name: 'Цена: Сборка щитка' });
  await rate.scrollIntoViewIfNeeded();
  await rate.click();
  await rate.pressSequentially('7,5');
  await rate.blur();
  await expect(rate).toHaveValue(/^7[,.]5$/);
});

test('пустая длина группы считается ошибкой, как длина 0', async ({ page }) => {
  test.fail();
  await page.goto('/');
  await openGroup(page, '01');
  const len = page.getByRole('textbox', { name: 'Длина линии, м' });
  await len.fill('0');
  await len.blur();
  await expect(len).toHaveAttribute('aria-invalid', 'true');
  await len.fill('');
  await len.blur();
  await expect(len).toHaveAttribute('aria-invalid', 'true');
});

test('поле длины группы называется для экранного диктора так же, как подпись на экране', async ({ page }) => {
  test.fail();
  await page.goto('/');
  await openGroup(page, '01');
  await expect(page.getByText('Длина до распредкоробки, м')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Длина до распредкоробки/ })).toBeVisible();
});

test('у группы, изменённой после сметы, в строке видны автомат, сечение и длина, а не многоточие', async ({ page }) => {
  test.fail();
  await openHouseSample(page);
  const changed = page.getByRole('region', { name: 'Группы линий' }).getByRole('button', { name: /^Группа 17/ });
  await expect(changed).toContainText('изменено');
  const meta = changed.getByText(/^3Ф · C20 · 2,5/);
  await meta.scrollIntoViewIfNeeded();
  const cut = await meta.evaluate(e => e.scrollWidth > e.clientWidth + 1);
  expect(cut).toBe(false);
});

test('выбранная фаза L1 в карточке группы на компьютере видна целиком, без многоточия', async ({ page, isMobile }) => {
  test.skip(isMobile, 'обрезка видна на компьютере');
  test.fail();
  await page.setViewportSize({ width: 1440, height: 900 });
  await openHouseSample(page);
  const ed = page.getByRole('region', { name: 'Редактор группы' });
  const l1 = ed.getByRole('radiogroup', { name: 'Фаза' }).getByText('L1', { exact: true });
  await expect(l1).toBeVisible();
  const cut = await l1.evaluate(e => e.scrollWidth > e.clientWidth);
  expect(cut).toBe(false);
});

test('на планшете в портрете поля замеров выбранной группы видны без прокрутки, как на телефоне', async ({ page, isMobile }) => {
  test.skip(isMobile, 'размер планшета задаётся в профиле компьютера');
  test.fail();
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/#panel/meas');
  await expect(page.getByRole('textbox', { name: '01: Петля фаза-нуль, Ом' })).toBeInViewport();
});
