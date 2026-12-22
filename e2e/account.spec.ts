import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

interface Saved { mail: string; pass: string; verified: boolean }

const token = (): string => {
  const now = Math.floor(Date.now() / 1000);
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return part({ alg: 'none' }) + '.' + part({ sub: 'u1', user_id: 'u1', iat: now, exp: now + 3600 }) + '.x';
};

const firebase = async (page: Page, saved: Saved | null = null) => {
  const net = { hosts: new Set<string>(), letters: [] as string[], saved, csp: [] as string[] };
  page.on('request', r => {
    const { hostname, protocol } = new URL(r.url());
    if (protocol === 'https:') net.hosts.add(hostname);
  });
  page.on('console', m => { if (/Content Security Policy/.test(m.text())) net.csp.push(m.text()); });
  await page.context().route('https://apis.google.com/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.context().route('https://identitytoolkit.googleapis.com/**', async r => {
    const what = new URL(r.request().url()).pathname.split(':').pop();
    const body = r.request().method() === 'POST' ? r.request().postDataJSON() as Record<string, string> : {};
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    const ok = (json: object) => r.fulfill({ headers, json });
    const no = (message: string) => r.fulfill({ status: 400, headers, json: { error: { code: 400, message, errors: [{ message }] } } });
    const session = () => ok({ localId: 'u1', email: net.saved?.mail, idToken: token(), refreshToken: 'r', expiresIn: '3600' });
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (what === 'signUp') {
      if (net.saved?.mail === body.email) return no('EMAIL_EXISTS');
      net.saved = { mail: body.email, pass: body.password, verified: false };
      return session();
    }
    if (what === 'signInWithPassword') return net.saved?.mail === body.email && net.saved.pass === body.password ? session() : no('INVALID_LOGIN_CREDENTIALS');
    if (what === 'lookup') return ok({ users: [{ localId: 'u1', email: net.saved?.mail, emailVerified: net.saved?.verified, providerUserInfo: [{ providerId: 'password', rawId: net.saved?.mail, email: net.saved?.mail }] }] });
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

const open = async (page: Page, theme = 'light') => {
  await page.addInitScript(t => {
    if (window !== window.top || location.protocol === 'about:') return;
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-stats', 'no');
    localStorage.setItem('ampli-theme', t);
  }, theme);
  await page.goto('/account.html');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
};

const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true, level: 1 });
const password = (page: Page) => page.getByLabel('Пароль', { exact: true });

test('регистрация, вход в «Моих данных», выход и удаление аккаунта', async ({ page }) => {
  const net = await firebase(page);
  await open(page);
  expect([...net.hosts]).toEqual([]);
  await page.getByRole('radio', { name: 'Регистрация' }).check();
  await page.getByLabel('Почта').fill('ivan@mail.by');
  await password(page).fill('long-enough-1');
  await page.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(page.getByRole('checkbox')).toBeFocused();
  expect(net.saved).toBeNull();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(title(page, 'Аккаунт')).toBeFocused();
  expect(net.letters).toEqual(['VERIFY_EMAIL']);

  await page.getByRole('link', { name: 'Перейти к проектам' }).click();
  await page.getByRole('button', { name: /^Мои данные/ }).click();
  const my = page.getByRole('dialog', { name: 'Мои данные' });
  await my.getByRole('button', { name: /^Аккаунт/ }).click();
  await my.getByRole('link', { name: 'Управлять аккаунтом' }).click();

  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page.getByRole('status')).toContainText('Проекты остались на этом устройстве');
  await page.getByLabel('Почта').fill('ivan@mail.by');
  await password(page).fill('long-enough-1');
  await password(page).press('Enter');
  await expect(title(page, 'Аккаунт')).toBeVisible();

  await page.getByRole('button', { name: 'Удалить аккаунт' }).click();
  await page.getByLabel('Пароль для подтверждения').fill('long-enough-1');
  await page.getByRole('button', { name: 'Удалить навсегда' }).click();
  await expect(page.getByRole('status')).toContainText('Аккаунт удалён');
  expect(net.saved).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('ampli-account'))).toBeNull();
  expect([...net.hosts].filter(h => h !== 'apis.google.com')).toEqual(['identitytoolkit.googleapis.com']);
  expect(net.csp).toEqual([]);
});

test('первый запуск и шапка ведут к регистрации и входу', async ({ page }) => {
  await firebase(page);
  await page.addInitScript(() => {
    if (window === window.top && location.protocol !== 'about:') localStorage.setItem('ampli-stats', 'no');
  });
  await page.goto('/');
  const hello = page.getByRole('dialog', { name: 'Добро пожаловать в Ampli' });
  await hello.getByRole('link', { name: 'Создать аккаунт' }).click();
  await expect(title(page, 'Новый аккаунт')).toBeVisible();
  await page.getByRole('link', { name: 'К проектам' }).click();
  await hello.getByRole('button', { name: /Посмотреть пример/ }).click();
  await page.getByRole('banner').getByRole('link', { name: 'Войти' }).click();
  await expect(title(page, 'Вход в Ampli')).toBeVisible();
});

test('окно Google запрашивается только после согласия', async ({ page }) => {
  const net = await firebase(page);
  await open(page);
  const google = page.getByRole('button', { name: 'Продолжить с Google' });
  await google.click();
  await expect(page.getByRole('checkbox')).toBeFocused();
  expect([...net.hosts]).toEqual([]);
  await page.getByRole('checkbox').check();
  await expect.poll(() => [...net.hosts]).toEqual(['apis.google.com']);
});

test('приложение без входа не обращается к Firebase', async ({ page }) => {
  const net = await firebase(page);
  await open(page);
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect([...net.hosts]).toEqual([]);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).not.toContain('google');
});

for (const theme of ['light', 'dark']) {
  test('доступность входа, регистрации, аккаунта и страницы о данных: ' + theme, async ({ page }) => {
    await firebase(page, { mail: 'ivan@mail.by', pass: 'long-enough-1', verified: false });
    await open(page, theme);
    const check = async () => {
      expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    };
    await check();
    await page.getByRole('radio', { name: 'Регистрация' }).check();
    await page.getByRole('button', { name: 'Создать аккаунт' }).click();
    await expect(page.getByText('Введите почту')).toBeVisible();
    await check();
    await page.getByRole('radio', { name: 'Вход' }).check();
    await page.getByLabel('Почта').fill('ivan@mail.by');
    await password(page).fill('nope');
    await page.getByRole('button', { name: 'Войти' }).click();
    await expect(page.getByRole('alert')).toContainText('не подходят');
    await check();
    await password(page).fill('long-enough-1');
    await page.getByRole('button', { name: 'Войти' }).click();
    await page.getByRole('button', { name: 'Удалить аккаунт' }).click();
    await check();
    await page.goto('/privacy.html');
    await check();
  });
}
