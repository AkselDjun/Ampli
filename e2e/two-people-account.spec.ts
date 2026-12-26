import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { editorTab } from './editor';
import { account, box, form, ownProject, saved, server, signIn, signOut, start } from './fakeaccount';
import type { User } from './fakeaccount';

const IVAN: User = { uid: 'ivan', mail: 'ivan@mail.by', pass: 'long-enough-1', verified: true };
const ANNA: User = { uid: 'anna', mail: 'anna@mail.by', pass: 'long-enough-2', verified: true, name: 'Петрова Анна' };

const picture = async (page: Page, color: string) => {
  const data = await page.evaluate(c => {
    const el = document.createElement('canvas');
    el.width = 64;
    el.height = 48;
    const g = el.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = c;
    g.fillRect(0, 0, 64, 48);
    return el.toDataURL('image/png').split(',')[1];
  }, color);
  return { name: color + '.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
};

const photos = async (page: Page) => {
  await page.locator('.rows .row').first().click();
  await editorTab(page, 'Замеры');
};

const addPhoto = async (page: Page, color: string) => {
  await photos(page);
  await page.getByTestId('photo-input-line').setInputFiles(await picture(page, color));
  await expect(page.locator('.photo-list img')).toHaveCount(1);
  await expect(page.locator('.save-indicator')).toContainText('Сохранено');
  await page.waitForTimeout(600);
};

const seen = (page: Page) => page.locator('.photo-list img').first().evaluate(async el => {
  const img = el as HTMLImageElement;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(img, 0, 0, 1, 1);
  const [r, , b] = g.getImageData(0, 0, 1, 1).data;
  return r > b ? 'красная' : 'синяя';
});

test('удаление аккаунта, прерванное на полпути, не оставляет проекты без копии в аккаунте', async ({ page }) => {
  const s = server([{ ...IVAN }]);
  await start(page, s);
  await ownProject(page, 'Дом Ивановых');
  await signIn(page, IVAN);
  await expect.poll(() => saved(s, 'ivan'), { timeout: 15_000 }).toEqual(['Дом Ивановых']);
  await account(page);
  s.stop = (what, r) => {
    if (!/\/mydata/.test(what)) return false;
    void r.abort();
    return true;
  };
  await form(page).getByRole('button', { name: 'Удалить аккаунт' }).click();
  await form(page).getByLabel('Пароль для подтверждения').fill(IVAN.pass);
  await form(page).getByRole('button', { name: 'Удалить навсегда' }).click();
  await expect(form(page).getByRole('alert')).toContainText('Нет связи с облаком');
  s.stop = null;
  expect(s.users).toHaveLength(1);
  await form(page).getByRole('button', { name: 'Выйти и убрать проекты отсюда' }).click();
  await box(page, 'Выйти и убрать проекты?').getByRole('button', { name: 'Выйти и убрать' }).click();
  await expect(page.getByText(/остались в аккаунте$/).or(page.getByText(/Проекты остались на устройстве/)).first()).toBeVisible({ timeout: 20_000 });
  const here = await page.getByText('Дом Ивановых').count();
  expect(here > 0 || saved(s, 'ivan').includes('Дом Ивановых')).toBe(true);
});

test('фото первого аккаунта не заменяется снимком второго', async ({ page, browser }) => {
  const s = server([{ ...IVAN }, { ...ANNA }]);
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const phone = await context.newPage();
  await start(phone, s);
  await ownProject(phone, 'Квартира Анны');
  await signIn(phone, ANNA);
  await expect.poll(() => saved(s, 'anna'), { timeout: 15_000 }).toHaveLength(1);
  await context.close();
  await start(page, s);
  await ownProject(page, 'Дом Ивановых');
  await signIn(page, IVAN);
  await expect.poll(() => saved(s, 'ivan'), { timeout: 15_000 }).toHaveLength(1);
  await page.reload();
  await addPhoto(page, 'red');
  expect(await seen(page)).toBe('красная');
  await signOut(page);
  await page.reload();
  await signIn(page, ANNA);
  await expect(page.getByRole('banner')).toContainText('Квартира Анны');
  await page.waitForTimeout(600);
  await page.reload();
  await addPhoto(page, 'blue');
  await signOut(page);
  await page.reload();
  await signIn(page, IVAN);
  await expect(page.getByText('Дом Ивановых').first()).toBeVisible();
  await photos(page);
  await expect(page.locator('.photo-list img')).toHaveCount(1);
  expect(await seen(page)).toBe('красная');
});

test('в проекте с другого устройства не показывается посторонний снимок', async ({ page, browser }) => {
  const s = server([{ ...IVAN }]);
  await start(page, s);
  await ownProject(page, 'Дом Ивановых');
  await signIn(page, IVAN);
  await expect.poll(() => saved(s, 'ivan'), { timeout: 15_000 }).toHaveLength(1);
  await page.reload();
  await addPhoto(page, 'red');
  await expect.poll(() => [...s.db.docs.values()].some(d => /"photos":\[\{/.test(d.fields.data.stringValue ?? '')), { timeout: 15_000 }).toBe(true);
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const phone = await context.newPage();
  await start(phone, s);
  await ownProject(phone, 'Гараж');
  await phone.waitForTimeout(600);
  await phone.reload();
  await addPhoto(phone, 'blue');
  await signIn(phone, IVAN);
  await expect.poll(() => saved(s, 'ivan'), { timeout: 15_000 }).toEqual(['Гараж', 'Дом Ивановых']);
  await phone.getByRole('banner').getByRole('button', { name: /Гараж/ }).click();
  await phone.getByRole('dialog').getByRole('button', { name: /Дом Ивановых/ }).click();
  await expect(phone.getByRole('banner')).toContainText('Дом Ивановых');
  await photos(phone);
  await phone.waitForTimeout(500);
  const shown = await phone.locator('.photo-list img').count() ? await seen(phone) : 'нет';
  await context.close();
  expect(shown).not.toBe('синяя');
});

test('ФИО второго человека не попадает в «Мои данные» первого', async ({ page }) => {
  const s = server([{ ...IVAN }, { ...ANNA }]);
  await start(page, s);
  await signIn(page, IVAN);
  const brand = (k: string) => page.evaluate(f => (JSON.parse(localStorage.getItem('ampli-lib-v1') ?? '{}') as { brand?: Record<string, string> }).brand?.[f] ?? '', k);
  await expect.poll(() => brand('email')).toBe(IVAN.mail);
  await page.waitForTimeout(5000);
  await signOut(page);
  await signIn(page, ANNA);
  await page.waitForTimeout(5000);
  const anna = [await brand('name'), await brand('email')];
  await signOut(page);
  await signIn(page, IVAN);
  await page.waitForTimeout(5000);
  expect([await brand('name'), await brand('email')], 'у первого').toEqual(['', IVAN.mail]);
  expect(anna, 'у второго').toEqual([ANNA.name, ANNA.mail]);
});
