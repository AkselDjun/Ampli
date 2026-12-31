import { NEW_DEVICE } from './state';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { unfold } from './nav';
import type { FrameLocator, Page, Route } from '@playwright/test';
import { fakeFirestore } from '../src/test/firestore';
import type { FakeFirestore } from '../src/test/firestore';
import { toolsButton, toolsGo } from './drawer';

interface Saved { mail: string; pass: string; verified: boolean; uid?: string }

const token = (verified = false, uid = 'u1'): string => {
  const now = Math.floor(Date.now() / 1000);
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return part({ alg: 'none' }) + '.' + part({ sub: uid, user_id: uid, email_verified: verified, auth_time: now, iat: now, exp: now + 3600 }) + '.x';
};

const firebase = async (page: Page, saved: Saved | null = null, db: FakeFirestore = fakeFirestore()) => {
  const uid = saved?.uid ?? 'u1';
  const net = { hosts: new Set<string>(), letters: [] as string[], saved, csp: [] as string[] };
  page.on('request', r => {
    const { hostname, protocol } = new URL(r.url());
    if (protocol === 'https:') net.hosts.add(hostname);
  });
  page.on('console', m => { if (/Content Security Policy/.test(m.text())) net.csp.push(m.text()); });
  await page.context().route('https://apis.google.com/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.context().route('https://firestore.googleapis.com/**', r => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    return r.fulfill({ ...db.handle(r.request().url(), r.request().postDataJSON() as never, r.request().headers().authorization ? uid : undefined), headers });
  });
  await page.context().route('https://securetoken.googleapis.com/**', r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { access_token: token(net.saved?.verified, uid), id_token: token(net.saved?.verified, uid), refresh_token: 'r', expires_in: '3600', user_id: uid, token_type: 'Bearer' } }));
  await page.context().route('https://identitytoolkit.googleapis.com/**', async r => {
    const what = new URL(r.request().url()).pathname.split(':').pop();
    const body = r.request().method() === 'POST' ? r.request().postDataJSON() as Record<string, string> : {};
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    const ok = (json: object) => r.fulfill({ headers, json });
    const no = (message: string) => r.fulfill({ status: 400, headers, json: { error: { code: 400, message, errors: [{ message }] } } });
    const session = () => ok({ localId: uid, email: net.saved?.mail, idToken: token(net.saved?.verified, uid), refreshToken: 'r', expiresIn: '3600' });
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (what === 'signUp') {
      if (net.saved?.mail === body.email) return no('EMAIL_EXISTS');
      net.saved = { mail: body.email, pass: body.password, verified: false };
      return session();
    }
    if (what === 'signInWithPassword') return net.saved?.mail === body.email && net.saved.pass === body.password ? session() : no('INVALID_LOGIN_CREDENTIALS');
    if (what === 'lookup') return ok({ users: [{ localId: uid, email: net.saved?.mail, emailVerified: net.saved?.verified, providerUserInfo: [{ providerId: 'password', rawId: net.saved?.mail, email: net.saved?.mail }] }] });
    if (what === 'sendOobCode') {
      net.letters.push(body.requestType);
      return ok({ email: body.email });
    }
    if (what === 'delete') {
      net.saved = null;
      return ok({});
    }
    return no('OPERATION_NOT_ALLOWED');
  });
  return net;
};

const open = async (page: Page, theme = 'light', at = '/#account') => {
  await page.addInitScript(t => {
    if (window !== window.top || location.protocol === 'about:') return;
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-stats', 'no');
    localStorage.setItem('ampli-theme', t);
  }, theme);
  await page.goto(at);
};

const form = (page: Page): FrameLocator => page.frameLocator('iframe[src*="account.html"]');
const box = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const password = (page: Page) => form(page).getByLabel('Пароль', { exact: true });
const enter = async (page: Page, mail: string, pass: string) => {
  await form(page).getByLabel('Почта').fill(mail);
  await password(page).fill(pass);
  await form(page).getByRole('button', { name: 'Войти', exact: true }).click();
};
const mine = (page: Page) => page.getByRole('button', { name: /^Мои данные/ });
const ACCOUNT = { mail: 'ivan@mail.by', pass: 'long-enough-1', verified: true };
const entered = async (page: Page) => {
  await expect(page.getByText('Вы вошли: ' + ACCOUNT.mail)).toBeVisible();
  await page.waitForFunction(() => !(history.state as { ampliLayer?: boolean } | null)?.ampliLayer);
};
const ownProject = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'Создать свой проект' }).first().click();
  const d = page.getByRole('dialog', { name: 'Новый проект' });
  await d.getByRole('radio', { name: /Вручную/ }).check({ force: true });
  await d.getByLabel(/Название/).fill(name);
  await d.getByRole('button', { name: /Создать/ }).click();
  await expect(d).toBeHidden();
  await page.waitForFunction(() => !(history.state as { ampliLayer?: boolean } | null)?.ampliLayer);
};

test('без интернета окно входа объясняет, что делать, и открывает форму само, когда появилась связь', async ({ page }) => {
  await firebase(page);
  await open(page, 'light', '/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.context().setOffline(true);
  await page.evaluate(() => { location.hash = '#account'; });
  const note = page.locator('.acf .need-net');
  await expect(note).toHaveText('Нет интернета. Войти или создать аккаунт можно, когда появится связь. Расчёт работает и без аккаунта.');
  await page.context().setOffline(false);
  await expect(note).toBeEmpty();
  await expect(form(page).getByLabel('Почта')).toBeVisible({ timeout: 15_000 });
});

test('регистрация, данные из аккаунта, выход и удаление', async ({ page }) => {
  const net = await firebase(page);
  await open(page, 'light', '/account.html#new');
  await expect(box(page, 'Новый аккаунт')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect([...net.hosts]).toEqual([]);
  const f = form(page);
  await f.getByLabel('Фамилия, имя, отчество').fill('Иванов Иван');
  await f.getByLabel('Почта').fill(ACCOUNT.mail);
  await password(page).fill(ACCOUNT.pass);
  await f.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(f.getByRole('checkbox')).toBeFocused();
  expect(net.saved).toBeNull();
  await f.getByRole('checkbox').check();
  await f.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(box(page, 'Аккаунт')).toBeVisible();
  await expect(f.getByText(/Подтвердите почту/)).toBeVisible();
  expect(net.letters).toEqual(['VERIFY_EMAIL']);
  await page.keyboard.press('Escape');
  await expect(box(page, 'Аккаунт')).toHaveCount(0);

  await mine(page).click();
  const my = page.getByRole('dialog', { name: 'Мои данные' });
  await expect(my.getByText(ACCOUNT.mail).first()).toBeVisible();
  await my.getByRole('button', { name: 'Аккаунт', exact: true }).click();
  await f.getByRole('button', { name: 'Выйти' }).click();
  await expect(f.getByRole('status')).toContainText('Проекты остались на этом устройстве');
  await enter(page, ACCOUNT.mail, ACCOUNT.pass);
  await expect(box(page, 'Аккаунт')).toBeVisible();

  await f.getByRole('button', { name: 'Удалить аккаунт' }).click();
  await f.getByLabel('Пароль для подтверждения').fill(ACCOUNT.pass);
  await f.getByRole('button', { name: 'Удалить навсегда' }).click();
  await expect(f.getByRole('status')).toContainText('Аккаунт, проекты и «Мои данные» в нём удалены');
  expect(net.saved).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('ampli-account'))).toBeNull();
  expect([...net.hosts].filter(h => h !== 'apis.google.com' && h !== 'securetoken.googleapis.com').sort()).toEqual(['firestore.googleapis.com', 'identitytoolkit.googleapis.com']);
  expect(net.csp).toEqual([]);
});

const stored = (page: Page) => page.evaluate(async () => {
  const read = (name: string) => new Promise<unknown[]>(done => {
    const r = indexedDB.open(name);
    r.onsuccess = () => {
      const db = r.result;
      const s = db.objectStoreNames[0];
      if (!s) return done([]);
      const q = db.transaction(s).objectStore(s).getAll();
      q.onsuccess = () => { db.close(); done(q.result); };
    };
  });
  const all = await Promise.all((await indexedDB.databases()).filter(d => d.name?.startsWith('ampli')).map(d => read(d.name ?? '')));
  return JSON.stringify(all) + JSON.stringify(localStorage);
});

test('выйти и убрать проекты: последняя правка в аккаунте, на устройстве ничего', async ({ page, browser }) => {
  const db = fakeFirestore();
  await page.setViewportSize({ width: 1366, height: 860 });
  const net = await firebase(page, { ...ACCOUNT }, db);
  await open(page, 'light', '/');
  await ownProject(page, 'Дом Ивановых');
  await page.goto('/#account');
  await enter(page, ACCOUNT.mail, ACCOUNT.pass);
  await expect.poll(() => db.docs.size, { timeout: 15_000 }).toBe(1);
  expect(await stored(page)).toContain('Дом Ивановых');

  const tab = await page.context().newPage();
  await tab.setViewportSize({ width: 1366, height: 860 });
  await tab.goto('/');
  await expect(tab.getByText('Дом Ивановых').first()).toBeVisible();
  await page.bringToFront();

  await mine(page).click();
  await page.getByRole('dialog', { name: 'Мои данные' }).getByRole('button', { name: 'Аккаунт', exact: true }).click();
  await form(page).getByRole('button', { name: 'Выйти и убрать проекты отсюда' }).click();
  const ask = box(page, 'Выйти и убрать проекты?');
  await expect(ask).toContainText('1 проект останется в аккаунте ' + ACCOUNT.mail);
  await page.waitForTimeout(250);
  expect((await new AxeBuilder({ page }).include('.sheet').analyze()).violations.map(v => v.id)).toEqual([]);

  await page.context().setOffline(true);
  const cut = (r: Route) => r.abort();
  await page.context().route('https://firestore.googleapis.com/**', cut);
  await ask.getByRole('button', { name: 'Выйти и убрать' }).click();
  await expect(ask.getByRole('alert')).toContainText('Проекты остались на устройстве');
  expect(await stored(page)).toContain('Дом Ивановых');
  await page.context().unroute('https://firestore.googleapis.com/**', cut);
  await page.context().setOffline(false);

  await ask.getByRole('button', { name: 'Выйти и убрать' }).click();
  await expect(page.getByText(/Проекты убраны с этого устройства/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('banner')).not.toContainText('Дом Ивановых');
  await expect(tab.getByRole('button', { name: 'Создать свой проект' }).first()).toBeVisible();
  await expect(tab.getByText('Дом Ивановых')).toHaveCount(0);
  const left = await stored(page);
  expect(left).not.toContain('Дом Ивановых');
  expect(left).not.toContain(ACCOUNT.mail);
  expect([...db.docs.values()]).toHaveLength(1);

  const context = await browser.newContext({ serviceWorkers: 'block' });
  const other = await context.newPage();
  await firebase(other, { ...ACCOUNT }, db);
  await open(other);
  await enter(other, ACCOUNT.mail, ACCOUNT.pass);
  await expect(other.getByText('Дом Ивановых').first()).toBeVisible();
  expect(net.csp).toEqual([]);
  await context.close();
});

test.describe('новое устройство', () => {
  test.use({ storageState: NEW_DEVICE });

  test('первый запуск и шапка открывают окно входа', async ({ page }) => {
    await firebase(page, { ...ACCOUNT });
    await page.addInitScript(() => {
      if (window === window.top && location.protocol !== 'about:') localStorage.setItem('ampli-stats', 'no');
    });
    await page.goto('/');
    const hello = page.getByRole('dialog', { name: 'Добро пожаловать в Ampli' });
    await hello.getByRole('button', { name: 'Создать аккаунт' }).click();
    await expect(box(page, 'Новый аккаунт')).toBeVisible();
    await box(page, 'Новый аккаунт').getByRole('button', { name: /Закрыть/ }).click();
    await hello.getByRole('button', { name: /Посмотреть пример/ }).click();
    await page.getByRole('banner').getByRole('button', { name: 'Войти' }).click();
    await expect(box(page, 'Вход в Ampli')).toBeVisible();
    await enter(page, ACCOUNT.mail, ACCOUNT.pass);
    await entered(page);
    await expect(page.locator('iframe[src*="account.html"]')).toHaveCount(0);
    await expect(page.getByRole('banner').getByRole('button', { name: 'Войти' })).toHaveCount(0);
  });
});

test('клавиша Tab ходит по окну входа и не уходит под него', async ({ page }) => {
  await firebase(page);
  await open(page);
  await expect(form(page).getByLabel('Почта')).toBeVisible();
  const close = box(page, 'Вход в Ampli').getByRole('button', { name: /Закрыть/ });
  await close.focus();
  await page.keyboard.press('Tab');
  await expect(form(page).getByRole('radio', { name: 'Вход' })).toBeFocused();
  for (let i = 0; i < 7; i++) await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(form(page).getByRole('radio', { name: 'Вход' })).toBeFocused();
});

test('окно Google запрашивается только после согласия', async ({ page }) => {
  const net = await firebase(page);
  await open(page);
  const f = form(page);
  await f.getByRole('button', { name: 'Продолжить с Google' }).click();
  await expect(f.getByRole('checkbox')).toBeFocused();
  expect([...net.hosts]).toEqual([]);
  await f.getByRole('checkbox').check();
  await expect.poll(() => [...net.hosts]).toEqual(['apis.google.com']);
});

test('приложение без входа не обращается к Firebase', async ({ page }) => {
  const net = await firebase(page);
  await open(page, 'light', '/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect([...net.hosts]).toEqual([]);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).not.toContain('google');
});

for (const theme of ['light', 'dark']) {
  for (const width of [320, 390, 1366]) {
    test('доступность окна входа: ' + theme + ', ' + width, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 700 ? 740 : 860 });
      await firebase(page, { ...ACCOUNT, verified: false });
      await open(page, theme);
      const f = form(page);
      await expect(f.getByLabel('Почта')).toBeVisible();
      const check = async () => {
        await page.waitForTimeout(250);
        expect((await new AxeBuilder({ page }).include('.sheet').analyze()).violations.map(v => v.id)).toEqual([]);
        expect(await f.locator('html').evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 1)).toBe(true);
      };
      await check();
      await f.getByRole('radio', { name: 'Регистрация' }).check();
      await f.getByRole('button', { name: 'Создать аккаунт' }).click();
      await expect(f.getByText('Введите почту')).toBeVisible();
      await check();
      await f.getByRole('radio', { name: 'Вход' }).check();
      await enter(page, ACCOUNT.mail, 'nope');
      await expect(f.getByRole('alert')).toContainText('не подходят');
      await check();
      await enter(page, ACCOUNT.mail, ACCOUNT.pass);
      await f.getByRole('button', { name: 'Удалить аккаунт' }).click();
      await check();
      await page.goto('/privacy.html');
      expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
    });
  }
}

test('проекты, созданные до аккаунта, открываются на втором устройстве', async ({ page, browser }) => {
  const db = fakeFirestore();
  await page.setViewportSize({ width: 1366, height: 860 });
  const first = await firebase(page, { ...ACCOUNT }, db);
  await open(page, 'light', '/');
  await ownProject(page, 'Дом Ивановых');
  await page.getByRole('banner').getByRole('button', { name: 'Войти' }).click();
  await enter(page, ACCOUNT.mail, ACCOUNT.pass);
  await expect.poll(() => db.docs.size, { timeout: 15_000 }).toBe(1);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const phone = await context.newPage();
  const second = await firebase(phone, { ...ACCOUNT }, db);
  await open(phone);
  await enter(phone, ACCOUNT.mail, ACCOUNT.pass);
  await expect(phone.getByText('Дом Ивановых').first()).toBeVisible();
  await expect(phone.getByRole('button', { name: /Включить$|Выключить на этом/ })).toHaveCount(0);
  expect([...first.csp, ...second.csp]).toEqual([]);
  await context.close();
});

test('короткая ссылка: заказчик видит смету и согласует её, мастер видит просмотр и ответ', async ({ page, browser }) => {
  const db = fakeFirestore();
  await page.setViewportSize({ width: 1366, height: 860 });
  const net = await firebase(page, { ...ACCOUNT }, db);
  await open(page, 'light', '/');
  await ownProject(page, 'Дом Ивановых');
  await page.goto('/#account');
  await enter(page, ACCOUNT.mail, ACCOUNT.pass);
  await entered(page);
  await page.goto('/#estimate');
  const est = page.getByRole('dialog', { name: 'Смета' });
  await est.getByRole('button', { name: 'Создать короткую ссылку' }).click();
  const link = await est.getByLabel('Адрес короткой ссылки').inputValue();
  expect(link.length).toBeLessThan(90);
  const mark = await est.getByRole('checkbox', { name: 'Показывать варианты в ссылке для заказчика' }).boundingBox();
  expect(mark?.width).toBeLessThan(30);
  const codeBox = est.getByRole('group', { name: 'Код для согласования' });
  const code = (await codeBox.locator('.code-n').innerText()).replace(/\D/g, '');
  expect(code).toHaveLength(6);
  const saved = JSON.stringify([...db.docs.values()].filter(x => x.name.includes('/links/')));
  expect(saved).not.toContain('Дом Ивановых');
  expect(saved).not.toContain(code);
  expect(saved).not.toContain(link.split('.').pop());
  await page.waitForTimeout(250);
  expect((await new AxeBuilder({ page }).include('.sheet').analyze()).violations.map(v => v.id)).toEqual([]);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const phone = await context.newPage();
  const guest = await firebase(phone, null, db);
  await phone.goto(link);
  await expect(phone.getByText('Кабинет заказчика')).toBeVisible();
  await phone.waitForTimeout(250);
  expect((await new AxeBuilder({ page: phone }).analyze()).violations.map(v => v.id)).toEqual([]);
  await phone.getByRole('button', { name: 'Согласовать смету' }).click();
  const sign = phone.getByRole('dialog', { name: 'Согласовать смету' });
  const field = sign.getByLabel('Код от мастера');
  await field.fill(code === '111111' ? '222222' : '111111');
  await sign.getByRole('button', { name: 'Согласовать' }).click();
  await expect(sign.getByRole('alert')).toContainText('Код не подошёл');
  await phone.waitForTimeout(250);
  expect((await new AxeBuilder({ page: phone }).analyze()).violations.map(v => v.id)).toEqual([]);
  await field.fill(code);
  await sign.getByRole('button', { name: 'Согласовать' }).click();
  await expect(phone.getByText('Согласование отправлено мастеру').first()).toBeVisible();
  expect(guest.csp).toEqual([]);

  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await est.getByRole('button', { name: 'Посмотреть ответ заказчика' }).click();
  const answer = page.getByRole('dialog', { name: 'Заказчик согласовал смету' });
  await expect(answer.getByText('Код подтверждён')).toBeVisible();
  await answer.getByRole('button', { name: 'Записать в проект' }).click();
  await expect(answer).toHaveCount(0);
  await expect(page).toHaveURL(/#estimate$/);
  await expect(est.getByText('Согласовано заказчиком')).toBeVisible();

  await est.getByRole('button', { name: 'Закрыть доступ' }).click();
  await est.getByRole('button', { name: 'Закрыть доступ навсегда' }).click();
  await expect(est.getByRole('button', { name: 'Создать короткую ссылку' })).toBeVisible();
  await phone.reload();
  await expect(phone.getByText('Смета недоступна')).toBeVisible();
  expect(net.csp).toEqual([]);
  await context.close();
});

test('паспорт щитка: постоянный адрес, вызов мастера, показ без интернета и новый владелец', async ({ page, browser }) => {
  const db = fakeFirestore();
  await page.setViewportSize({ width: 1366, height: 860 });
  const net = await firebase(page, { ...ACCOUNT }, db);
  await open(page, 'light', '/');
  await ownProject(page, 'Дом Ивановых');
  await page.goto('/#account');
  await enter(page, ACCOUNT.mail, ACCOUNT.pass);
  await entered(page);
  await page.goto('/#work/docs');
  const work = page.getByRole('dialog', { name: 'Приёмка' });
  await unfold(page, 'Паспорт для владельца');
  await work.getByRole('button', { name: 'Создать паспорт с постоянным адресом' }).click();
  const link = await work.getByLabel('Адрес паспорта').inputValue();
  expect(link.length).toBeLessThan(90);
  const saved = JSON.stringify([...db.docs.values()].filter(x => x.name.includes('/passports/')));
  expect(saved).not.toContain('Дом Ивановых');
  expect(saved).not.toContain(link.split('.').pop());

  await work.getByLabel('Что сделано').fill('Заменено УЗО кухни');
  await work.getByRole('button', { name: 'Добавить запись' }).click();
  await work.getByRole('button', { name: 'Обновить паспорт' }).click();
  await expect(work.getByRole('button', { name: 'Обновить паспорт' })).toHaveCount(0);
  await expect(work.getByText('Наклейка паспорта на дверцу')).toBeVisible();
  await page.waitForTimeout(250);
  expect((await new AxeBuilder({ page }).include('.sheet').analyze()).violations.map(v => v.id)).toEqual([]);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const phone = await context.newPage();
  const guest = await firebase(phone, null, db);
  await phone.goto(link);
  await expect(phone.getByRole('heading', { name: 'Паспорт электрощита' })).toBeVisible();
  await expect(phone.getByText('Заменено УЗО кухни')).toBeVisible();
  await phone.getByRole('button', { name: 'Написать' }).click();
  await phone.getByLabel('Подробности').fill('Щёлкает по вечерам');
  await expect(phone.getByText(/Нужен электрик: выключается автомат или УЗО\. Щёлкает по вечерам\./)).toBeVisible();
  await phone.waitForTimeout(250);
  expect((await new AxeBuilder({ page: phone }).analyze()).violations.map(v => v.id)).toEqual([]);
  expect(await phone.evaluate(() => document.querySelector('.owner')!.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(guest.csp).toEqual([]);

  db.fail = { status: 503, json: {} };
  await phone.reload();
  await expect(phone.getByText(/Показан сохранённый паспорт/)).toBeVisible();
  db.fail = null;

  await work.getByRole('button', { name: 'Передать новому владельцу' }).click();
  await page.getByRole('dialog', { name: 'Передать паспорт новому владельцу?' }).getByRole('button', { name: 'Выдать новый адрес' }).click();
  await expect(work.getByLabel('Адрес паспорта')).not.toHaveValue(link);
  await phone.reload();
  await expect(phone.getByText('Паспорт недоступен')).toBeVisible();
  await phone.goto(await work.getByLabel('Адрес паспорта').inputValue());
  await expect(phone.getByText('Заменено УЗО кухни')).toBeVisible();
  expect(net.csp).toEqual([]);
  await context.close();
});

test('заявка магазинам: менеджер вписывает цены по ссылке, мастер сравнивает и берёт их в смету', async ({ page, browser }) => {
  const db = fakeFirestore();
  await page.setViewportSize({ width: 1366, height: 860 });
  const net = await firebase(page, { ...ACCOUNT }, db);
  await open(page, 'light', '/');
  await ownProject(page, 'Дом Ивановых');
  await page.goto('/#account');
  await enter(page, ACCOUNT.mail, ACCOUNT.pass);
  await entered(page);
  await page.goto('/#shop/ask');
  const shop = page.getByRole('dialog', { name: 'Где купить' });
  const ask = async (name: string): Promise<string> => {
    await shop.getByRole('button', { name: 'Новая заявка' }).click();
    const form = page.getByRole('dialog', { name: 'Новая заявка' });
    await form.getByLabel('Магазин', { exact: true }).fill(name);
    await form.getByRole('button', { name: 'Создать заявку' }).click();
    await expect(form).toHaveCount(0);
    const text = await shop.getByRole('listitem').filter({ hasText: name }).getByLabel('Текст сообщения').inputValue();
    return /https?:\S+$/.exec(text)?.[0] ?? '';
  };
  const first = await ask('Мир света');
  const second = await ask('Электро');
  expect(first).toContain('#z=');
  expect(JSON.stringify([...db.docs.values()].filter(x => x.name.includes('/links/')))).not.toMatch(/Ивановых|Мир света|Автомат/);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const phone = await context.newPage();
  const guest = await firebase(phone, null, db);
  const answer = async (link: string, prices: string[]) => {
    await phone.goto('about:blank');
    await phone.goto(link);
    await expect(phone.getByRole('heading', { name: 'Заявка на материалы для щитка' })).toBeVisible();
    for (const [i, x] of prices.entries()) await phone.getByRole('textbox', { name: /^Цена/ }).nth(i).fill(x);
    await phone.getByRole('textbox', { name: /^Цена/ }).nth(5).press('Enter');
    const seen = await phone.evaluate(() => [document.activeElement!.getBoundingClientRect().bottom, document.querySelector('.ask-foot')!.getBoundingClientRect().top]);
    expect(seen[0]).toBeLessThanOrEqual(seen[1]);
    await phone.getByRole('button', { name: 'Отправить цены мастеру' }).click();
    await expect(phone.getByText(/Цены отправлены мастеру \d/)).toBeVisible();
  };
  await answer(first, ['60,50', '30']);
  await phone.waitForTimeout(250);
  expect((await new AxeBuilder({ page: phone }).analyze()).violations.map(v => v.id)).toEqual([]);
  expect(await phone.evaluate(() => document.querySelector('.owner')!.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await answer(second, ['55', '40']);
  expect(guest.csp).toEqual([]);

  await page.reload();
  await expect(shop.getByText('Ответили: 2 из')).toHaveCount(2);
  await expect(shop.getByRole('radio', { name: /Самые низкие цены.*85,00 BYN/ })).toBeChecked();
  await page.waitForTimeout(250);
  expect((await new AxeBuilder({ page }).include('.sheet').analyze()).violations.map(v => v.id)).toEqual([]);
  await shop.getByRole('button', { name: 'Подставить цены в смету' }).click();
  await expect(page.getByText('Цены подставлены в смету: 2 поз.')).toBeVisible();
  await page.goto('/#estimate');
  const prices = page.getByRole('dialog', { name: 'Смета' }).locator('input.price-in');
  await expect(prices.nth(0)).toHaveValue('55');
  await expect(prices.nth(1)).toHaveValue('30');

  await page.goto('/#shop/ask');
  const card = shop.getByRole('listitem').filter({ hasText: 'Электро' }).first();
  await card.getByRole('button', { name: 'Удалить' }).click();
  await page.getByRole('dialog', { name: 'Удалить заявку?' }).getByRole('button', { name: 'Удалить заявку' }).click();
  await expect(shop.getByText('Ответили: 2 из')).toHaveCount(1);
  await phone.reload();
  await expect(phone.getByText('Заявка закрыта')).toBeVisible();
  expect(net.csp).toEqual([]);
  await context.close();
});

test('«Бригада» есть в меню на телефоне без аккаунта и помещается без прокрутки', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'light', '/');
  await toolsButton(page).click();
  const menu = page.getByRole('menu', { name: /^Инструменты/ });
  await expect(menu.getByRole('menuitem', { name: 'Бригада' })).toBeInViewport({ ratio: 1 });
  expect(await menu.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  await menu.getByRole('menuitem', { name: 'Бригада' }).click();
  const team = page.getByRole('dialog', { name: 'Бригада' });
  await expect(team.getByRole('button', { name: 'Создать аккаунт' })).toBeVisible();
  await expect(team.getByRole('button', { name: 'Войти' })).toBeVisible();
});

test('бригада: руководитель даёт объект, монтажник вступает по ссылке и отмечает сделанное', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const clean = async (at: Page, sel: string) => {
    await at.waitForTimeout(250);
    expect((await new AxeBuilder({ page: at }).include(sel).analyze()).violations.map(v => v.id)).toEqual([]);
    expect(await at.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  };
  const db = fakeFirestore();
  await page.setViewportSize({ width: 1440, height: 900 });
  const net = await firebase(page, { ...ACCOUNT }, db);
  await open(page, 'light', '/');
  await ownProject(page, 'Дом Ивановых');
  await page.goto('/#account');
  await enter(page, ACCOUNT.mail, ACCOUNT.pass);
  await entered(page);
  await toolsGo(page, 'Бригада');
  const team = page.getByRole('dialog', { name: 'Бригада' });
  await team.getByLabel('Название бригады').fill('Бригада Иванова');
  await team.getByRole('button', { name: 'Создать бригаду' }).click();
  await team.getByRole('button', { name: 'Создать приглашение' }).click();
  const link = /https?:\S+$/.exec(await team.getByLabel('Текст сообщения').inputValue())?.[0] ?? '';
  expect(link).toContain('#t=');

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const phone = await context.newPage();
  const crew = await firebase(phone, { mail: 'petr@mail.by', pass: 'long-enough-2', verified: true, uid: 'u2' }, db);
  await open(phone, 'dark', link);
  const call = phone.getByRole('dialog', { name: /Приглашение в бригаду/ });
  await call.getByRole('button', { name: 'Войти' }).click();
  await enter(phone, 'petr@mail.by', 'long-enough-2');
  await call.getByLabel('Ваше имя для бригады').fill('Пётр Сидоров');
  await clean(phone, '[role=dialog]');
  await call.getByRole('button', { name: 'Вступить' }).click();
  const site = phone.getByRole('dialog', { name: 'Бригада' });
  await expect(site.getByText('Бригада Иванова')).toBeVisible();

  await team.getByRole('button', { name: 'Обновить' }).click();
  await expect(team.getByText('Пётр Сидоров').first()).toBeVisible();
  await team.getByLabel('Дать объект бригаде').selectOption({ label: 'Дом Ивановых' });
  await team.getByRole('button', { name: 'Выбрать людей' }).click();
  await team.getByRole('checkbox', { name: /Пётр Сидоров/ }).check();
  await team.getByRole('button', { name: 'Добавить задачу' }).first().click();
  await team.getByRole('button', { name: 'Собрать щиток' }).click();
  await team.getByLabel('Кому').selectOption({ label: 'Пётр Сидоров' });
  await team.getByRole('button', { name: 'Добавить задачу' }).last().click();
  await expect(team.getByText('Бригада видит щиток, задачи и отметки')).toBeVisible({ timeout: 15_000 });
  await clean(page, '.sheet');
  const shared = Object.keys(JSON.parse([...db.docs.values()].find(x => x.name.includes('/objects/'))?.fields.data.stringValue ?? '{}') as object);
  expect(shared).toContain('lines');
  for (const own of ['client', 'work', 'acts', 'deal', 'sent', 'extras', 'orders', 'live', 'asks', 'pass', 'signs']) expect(shared).not.toContain(own);

  await site.getByRole('button', { name: 'Обновить' }).click();
  await site.getByRole('button', { name: /Дом Ивановых/ }).click();
  await site.getByRole('checkbox', { name: /Собрать щиток/ }).check();
  await site.getByLabel('Что нужно уточнить').fill('Где взять кабель 3×6?');
  await site.getByRole('button', { name: 'Отправить вопрос' }).click();
  await clean(phone, '.sheet');
  await site.getByRole('tab', { name: 'Обход' }).click();
  await site.getByRole('checkbox', { name: /^На месте: / }).first().check();
  await clean(phone, '.sheet');
  await expect(site.getByText('Обновлено', { exact: false })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => [...db.docs.keys()].some(k => k.includes('/marks/')), { timeout: 15_000 }).toBe(true);

  await expect(async () => {
    await team.getByRole('button', { name: 'Обновить' }).click();
    await expect(team.getByText('Где взять кабель 3×6?').first()).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
  await expect(team.getByRole('checkbox', { name: /Собрать щиток/ })).toBeChecked();
  await expect(team.getByText('все сделаны')).toBeVisible();
  await clean(page, '.sheet');

  await team.getByRole('checkbox', { name: /^Пётр Сидоров/ }).uncheck();
  await expect.poll(() => [...db.docs.keys()].some(k => k.includes('/objects/')), { timeout: 15_000 }).toBe(false);
  await site.getByRole('button', { name: 'Обновить' }).click();
  await expect(phone.getByText(/больше вам не открыт/)).toBeVisible({ timeout: 15_000 });
  await expect(site.getByRole('button', { name: /Дом Ивановых/ })).toHaveCount(0);
  expect([...net.csp, ...crew.csp]).toEqual([]);
  await context.close();
});
