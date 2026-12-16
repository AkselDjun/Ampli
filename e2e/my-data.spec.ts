import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';

const done = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '9');
    for (const c of ['calc', 'build', 'docs']) localStorage.setItem('ampli-chapter-hint-' + c, '1');
  });
};

const openMyData = async (page: Page) => {
  await page.getByRole('button', { name: /^Мои данные/ }).click();
  const d = page.getByRole('dialog', { name: 'Мои данные' });
  await expect(d).toBeVisible();
  return d;
};

test('реквизиты исполнителя заполняются один раз и печатаются в акте сдачи-приёмки', async ({ page, isMobile }) => {
  await done(page);
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  const d = await openMyData(page);
  await expect(d.getByText('Заполнено 0 из 7')).toBeVisible();
  await d.getByRole('button', { name: /^Заполнить: ФИО/ }).click();
  await expect(d.getByLabel('ФИО', { exact: true })).toBeFocused();
  await d.getByRole('radio', { name: 'Юрлицо' }).check();
  await d.getByLabel('Название организации').fill('ООО «Ток»');
  await d.getByLabel('ФИО представителя').fill('Иванов Иван Иванович');
  await d.getByLabel('Должность').fill('директор');
  await d.getByLabel('УНП').fill('191234560');
  await expect(d.getByText('УНП не проходит проверку')).toBeVisible();
  await d.getByLabel('УНП').fill('191234563');
  await expect(d.getByText('УНП не проходит проверку')).toBeHidden();
  await d.getByLabel('Телефон').fill('+375 29 123-45-67');
  await d.getByLabel('Адрес').fill('г. Минск, ул. Притыцкого, 62');
  await d.getByLabel('Расчётный счёт').fill('BY13NBRB3600900000002Z00AB00');
  await expect(d.getByLabel('Расчётный счёт')).toHaveValue('BY13 NBRB 3600 9000 0000 2Z00 AB00');
  await expect(d.getByText('Акты, протокол, заключение').locator('..')).toContainText('готово');
  if (isMobile) await d.getByRole('button', { name: 'Все разделы' }).click();
  await expect(d.getByText('Заполнено 4 из 7')).toBeVisible();
  await d.getByRole('button', { name: 'Готово' }).click();

  await page.goto('/#work/docs');
  const work = page.getByRole('dialog', { name: 'Приёмка' });
  await expect(work.getByText('Акт сдачи-приёмки', { exact: true })).toBeVisible();
  await page.evaluate(() => { window.print = () => undefined; });
  await work.getByRole('button', { name: 'Акт приёмки' }).click();
  await page.emulateMedia({ media: 'print' });
  const doc = page.locator('.printdoc');
  await expect(doc).toContainText('Исполнитель ООО «Ток» (директор Иванов Иван Иванович), с одной стороны');
  await expect(doc).toContainText('УНП 191234563, г. Минск, ул. Притыцкого, 62');
  await expect(doc).toContainText('р/с BY13 NBRB 3600 9000 0000 2Z00 AB00');
  await expect(doc).toContainText('Иванов Иван Иванович, директор');
});

test('новый проект получает исполнителя из «Моих данных»', async ({ page }) => {
  await done(page);
  await page.addInitScript(() => localStorage.setItem('ampli-lib-v1', JSON.stringify({ brand: { kind: 'ip', name: 'Ковалёв Андрей Сергеевич' } })));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill('Новый проект');
  await page.keyboard.press('Enter');
  const np = page.getByRole('dialog', { name: 'Новый проект' });
  await np.getByRole('radio', { name: /Вручную/ }).check();
  await np.getByRole('radio', { name: /Пустой проект/ }).check();
  await np.getByLabel('Название').fill('Квартира Ковалёва');
  await np.getByRole('button', { name: 'Создать проект' }).click();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill('Проекты');
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Проекты' });
  await expect(sheet).toBeVisible();
  let card = sheet.locator('.pjh-side');
  if (!(await card.isVisible())) {
    await sheet.locator('.pjh-row.cur').getByRole('button', { name: /^Действия:/ }).click();
    await page.getByRole('menuitem', { name: 'Карточка объекта' }).click();
    card = page.locator('.sheet-panel').filter({ has: page.locator('.pjh-card') }).last();
  }
  await card.getByRole('button', { name: 'Изменить' }).click();
  await expect(card.getByLabel('Исполнитель')).toHaveValue('Ковалёв А. С.');
});

test('прибор с поверкой и гарантия из «Моих данных» подставляются в новый проект', async ({ page, isMobile }) => {
  await done(page);
  await page.addInitScript(() => localStorage.setItem('ampli-lib-v1', JSON.stringify({ brand: { kind: 'ip', name: 'Ковалёв Андрей Сергеевич' } })));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  const d = await openMyData(page);
  await d.getByRole('button', { name: /^Замеры и гарантия/ }).click();
  await d.getByRole('button', { name: '+ Добавить прибор' }).click();
  await expect(d.getByLabel('Прибор 1')).toBeFocused();
  await d.getByLabel('Прибор 1').fill('MI 3125 BT');
  await d.getByLabel('Заводской номер').fill('23170412');
  await d.getByLabel('Поверка до').fill('2099-03-14');
  await expect(d.getByText('поверен 14.03.2099')).toBeVisible();
  await d.getByLabel('Гарантия, месяцев').fill('24');
  if (isMobile) await d.getByRole('button', { name: 'Все разделы' }).click();
  await expect(d.getByRole('button', { name: /^Замеры и гарантия/ })).toContainText('1 прибор, гарантия 24 мес.');
  await d.getByRole('button', { name: 'Готово' }).click();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill('Новый проект');
  await page.keyboard.press('Enter');
  const np = page.getByRole('dialog', { name: 'Новый проект' });
  await np.getByRole('radio', { name: /Вручную/ }).check();
  await np.getByRole('radio', { name: /Пустой проект/ }).check();
  await np.getByLabel('Название').fill('Квартира Ковалёва');
  await np.getByRole('button', { name: 'Создать проект' }).click();
  await page.goto('/#work/meas');
  const work = page.getByRole('dialog', { name: 'Приёмка' });
  await work.getByText(/^Данные протокола/).click();
  await expect(work.getByLabel('Прибор, номер, поверка')).toHaveValue('MI 3125 BT, № 23170412, поверка до 14.03.2099');
  await expect(work.getByLabel('Измерения выполнил')).toHaveValue('Ковалёв А. С.');
});

test('настройки новых проектов, цены и наценки задаются в «Моих данных»', async ({ page, isMobile }) => {
  await done(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('ampli-lib-v1')) localStorage.setItem('ampli-lib-v1', JSON.stringify({ prices: { 'Автомат C16 1P': 6.7, 'Кабель ВВГнг(А)-LS 3×2,5': 5.4 } }));
  });
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  const d = await openMyData(page);
  await d.getByRole('button', { name: /^Новые проекты/ }).click();
  await d.getByLabel('Защита групп').selectOption({ label: 'Дифавтомат на группу' });
  await d.getByLabel('Кабель групп').selectOption({ label: 'NYM' });
  if (isMobile) await d.getByRole('button', { name: 'Все разделы' }).click();
  await expect(d.getByRole('button', { name: /^Новые проекты/ })).toContainText('дифавтоматы, NYM');
  await d.getByRole('button', { name: /^Цены и наценки/ }).click();
  const price = d.getByRole('textbox', { name: 'Цена: Автомат C16 1P' });
  await expect(price).toHaveValue('6,7');
  await price.fill('7,2');
  await price.blur();
  await d.getByRole('button', { name: 'Удалить цену: Кабель ВВГнг(А)-LS 3×2,5' }).click();
  await expect(d.getByRole('textbox', { name: /^Цена: Кабель/ })).toHaveCount(0);
  await d.getByLabel('Установка корпуса щитка').fill('120');
  await d.getByLabel('«Надёжный»').fill('15');
  await d.getByRole('button', { name: 'Готово' }).click();
  const lib = await page.evaluate(() => JSON.parse(localStorage.getItem('ampli-lib-v1') as string));
  expect(lib.prices).toEqual({ 'Автомат C16 1P': 7.2 });
  expect(lib.labor.panel).toBe(120);
  expect(lib.tiers.markup[1]).toBe(15);
  await page.reload();
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill('Новый проект');
  await page.keyboard.press('Enter');
  const np = page.getByRole('dialog', { name: 'Новый проект' });
  await np.getByRole('radio', { name: /Вручную/ }).check();
  await np.getByRole('radio', { name: /Студия/ }).check();
  await np.getByRole('button', { name: 'Создать проект' }).click();
  await expect(np).toBeHidden();
  await expect.poll(() => page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem('ampli-boot') ?? '{}') as { project?: { name: string; cfg: { prot?: string; grpCable?: string } } };
    return b.project ? [b.project.name, b.project.cfg.prot, b.project.cfg.grpCable] : [];
  })).toEqual(['Студия', 'rcbo', 'nym']);
});

test('«Мои данные» переносятся файлом с паролем на другое устройство', async ({ page, browser }) => {
  await done(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('ampli-lib-v1')) localStorage.setItem('ampli-lib-v1', JSON.stringify({ brand: { kind: 'ip', name: 'Ковалёв Андрей Сергеевич', unp: '191234563', phone: '+375 29 123-45-67' }, prices: { 'Автомат C16': 7 } }));
  });
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  const d = await openMyData(page);
  await d.getByRole('button', { name: /^Перенос и копия/ }).click();
  await expect(d.getByText('ИП Ковалёв Андрей Сергеевич, 1 цена')).toBeVisible();
  await d.getByLabel('Пароль для файла').fill('секрет-2026');
  const [dl] = await Promise.all([page.waitForEvent('download'), d.getByRole('button', { name: 'Сохранить «Мои данные»' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^ampli-moi-dannye-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await dl.path();
  const text = await readFile(path, 'utf8');
  expect(JSON.parse(text)).toMatchObject({ kind: 'sealed', of: 'mydata' });
  expect(text).not.toContain('Ковалёв');

  const { viewport, isMobile, hasTouch, deviceScaleFactor, userAgent } = test.info().project.use;
  const ctx = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor, userAgent });
  const other = await ctx.newPage();
  await done(other);
  await other.goto(new URL('/', page.url()).href);
  await expect(other.locator('.rows .row').first()).toBeVisible();
  const o = await openMyData(other);
  await o.getByRole('button', { name: /^Перенос и копия/ }).click();
  await o.locator('#mdMoveFile').setInputFiles(path);
  await o.getByLabel('Пароль от файла').fill('секрет-2026');
  await o.getByRole('button', { name: 'Открыть' }).click();
  await expect(o.getByText(/В файле: ИП Ковалёв Андрей Сергеевич, 1 цена/)).toBeVisible();
  await o.getByRole('button', { name: 'Заменить мои данные' }).click();
  await o.getByRole('button', { name: 'Точно заменить?' }).click();
  await expect(o.getByText('ИП Ковалёв Андрей Сергеевич, 1 цена')).toBeVisible();
  expect(await other.evaluate(() => JSON.parse(localStorage.getItem('ampli-lib-v1') ?? '{}').brand.unp)).toBe('191234563');
  await ctx.close();
});

test('старые реквизиты из трёх полей переносятся в новые поля', async ({ page }) => {
  await done(page);
  await page.addInitScript(() => localStorage.setItem('ampli-lib-v1', JSON.stringify({ brand: { company: 'ИП Петров Пётр', contacts: '+375 33 765-43-21, petrov@mail.by', signer: '', logo: '' } })));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  const d = await openMyData(page);
  await d.getByRole('button', { name: /^Исполнитель и реквизиты/ }).click();
  await expect(d.getByRole('radio', { name: 'ИП' })).toBeChecked();
  await expect(d.getByLabel('ФИО', { exact: true })).toHaveValue('Петров Пётр');
  await expect(d.getByLabel('Телефон')).toHaveValue('+375 33 765-43-21');
  await expect(d.getByLabel('Почта')).toHaveValue('petrov@mail.by');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`разделы «Моих данных» доступны с клавиатуры и без нарушений axe, тема ${scheme}`, async ({ page, isMobile }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await done(page);
    await page.goto('/');
    await expect(page.locator('.rows .row').first()).toBeVisible();
    const d = await openMyData(page);
    const scan = async () => (await new AxeBuilder({ page }).include('.sheet:not([hidden])').analyze()).violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', '));
    expect(await scan()).toEqual([]);
    for (const name of ['Исполнитель и реквизиты', 'Подпись, печать, логотип', 'Замеры и гарантия', 'Новые проекты', 'Цены и наценки', 'Шаблоны и магазины', 'Перенос и копия', 'Тема и версия']) {
      if (isMobile && name !== 'Исполнитель и реквизиты') await d.getByRole('button', { name: 'Все разделы' }).click();
      await d.getByRole('button', { name: new RegExp('^' + name) }).click();
      await expect(d.getByRole('heading', { name, level: 3 })).toBeFocused();
      expect(await scan(), name).toEqual([]);
    }
    if (isMobile) {
      await d.getByRole('button', { name: 'Все разделы' }).click();
      await expect(d.getByRole('heading', { name: 'Тема и версия', level: 3 })).toBeHidden();
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
  });
}
