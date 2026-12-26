import { expect } from '@playwright/test';
import type { FrameLocator, Page, Route } from '@playwright/test';
import { fakeFirestore } from '../src/test/firestore';
import type { FakeFirestore } from '../src/test/firestore';

export interface User { uid: string; mail: string; pass: string; verified: boolean; name?: string }

export interface Server {
  db: FakeFirestore;
  users: User[];
  letters: string[];
  stop: ((what: string, r: Route) => boolean) | null;
}

export const server = (users: User[]): Server => ({ db: fakeFirestore(), users, letters: [], stop: null });

const token = (u: User): string => {
  const now = Math.floor(Date.now() / 1000);
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return part({ alg: 'none' }) + '.' + part({ sub: u.uid, user_id: u.uid, email_verified: u.verified, auth_time: now, iat: now, exp: now + 3600 }) + '.x';
};

const uidOf = (jwt: string): string => (JSON.parse(Buffer.from(jwt.replace('Bearer ', '').split('.')[1], 'base64url').toString()) as { sub: string }).sub;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

export const connect = async (page: Page, s: Server): Promise<void> => {
  const context = page.context();
  await context.route('https://apis.google.com/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await context.route('https://firestore.googleapis.com/**', r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const { pathname } = new URL(r.request().url());
    if (s.stop?.(pathname + (r.request().postData() ?? ''), r)) return undefined;
    const auth = r.request().headers().authorization;
    return r.fulfill({ ...s.db.handle(r.request().url(), r.request().postDataJSON() as never, auth ? uidOf(auth) : undefined), headers: CORS });
  });
  await context.route('https://securetoken.googleapis.com/**', r => {
    const uid = new URLSearchParams(r.request().postData() ?? '').get('refresh_token') ?? '';
    const u = s.users.find(x => x.uid === uid);
    return u ? r.fulfill({ headers: CORS, json: { access_token: token(u), id_token: token(u), refresh_token: u.uid, expires_in: '3600', user_id: u.uid, token_type: 'Bearer' } }) : r.fulfill({ status: 400, headers: CORS, json: { error: { message: 'USER_NOT_FOUND' } } });
  });
  await context.route('https://identitytoolkit.googleapis.com/**', r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const what = new URL(r.request().url()).pathname.split(':').pop() ?? '';
    if (s.stop?.(what, r)) return undefined;
    const body = r.request().postDataJSON() as Record<string, string>;
    const no = (message: string) => r.fulfill({ status: 400, headers: CORS, json: { error: { code: 400, message, errors: [{ message }] } } });
    const session = (u: User) => r.fulfill({ headers: CORS, json: { localId: u.uid, email: u.mail, idToken: token(u), refreshToken: u.uid, expiresIn: '3600' } });
    if (what === 'signUp') {
      if (s.users.some(u => u.mail === body.email)) return no('EMAIL_EXISTS');
      const u = { uid: 'n' + (s.users.length + 1), mail: body.email, pass: body.password, verified: false };
      s.users.push(u);
      return session(u);
    }
    if (what === 'signInWithPassword') {
      const u = s.users.find(x => x.mail === body.email && x.pass === body.password);
      return u ? session(u) : no('INVALID_LOGIN_CREDENTIALS');
    }
    if (what === 'sendOobCode') {
      s.letters.push(body.requestType);
      return r.fulfill({ headers: CORS, json: { email: body.email } });
    }
    const me = s.users.find(x => x.uid === uidOf(body.idToken));
    if (!me) return no('USER_NOT_FOUND');
    if (what === 'lookup') return r.fulfill({ headers: CORS, json: { users: [{ localId: me.uid, email: me.mail, emailVerified: me.verified, displayName: me.name, providerUserInfo: [{ providerId: 'password', rawId: me.mail, email: me.mail, displayName: me.name }] }] } });
    if (what === 'delete') {
      s.users = s.users.filter(x => x !== me);
      return r.fulfill({ headers: CORS, json: {} });
    }
    return no('OPERATION_NOT_ALLOWED');
  });
};

export const start = async (page: Page, s: Server, at = '/'): Promise<void> => {
  await page.setViewportSize({ width: 1366, height: 860 });
  await connect(page, s);
  await page.addInitScript(() => {
    if (window !== window.top || location.protocol === 'about:') return;
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '11');
    localStorage.setItem('ampli-stats', 'no');
  });
  await page.goto(at);
};

export const form = (page: Page): FrameLocator => page.frameLocator('iframe[src*="account.html"]');
export const box = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });

export const signIn = async (page: Page, u: User): Promise<void> => {
  await page.evaluate(() => { location.hash = '#account'; });
  await form(page).getByLabel('Почта').fill(u.mail);
  await form(page).getByLabel('Пароль', { exact: true }).fill(u.pass);
  await form(page).getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByText('Вы вошли: ' + u.mail)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForFunction(() => !(history.state as { ampliLayer?: boolean } | null)?.ampliLayer);
};

export const account = async (page: Page): Promise<void> => {
  await page.evaluate(() => { location.hash = '#account'; });
  await expect(form(page).getByRole('button', { name: 'Выйти', exact: true })).toBeVisible();
};

export const signOut = async (page: Page): Promise<void> => {
  await account(page);
  await form(page).getByRole('button', { name: 'Выйти', exact: true }).click();
  await expect(form(page).getByRole('status')).toContainText('Проекты остались на этом устройстве');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForFunction(() => !(history.state as { ampliLayer?: boolean } | null)?.ampliLayer);
};

export const ownProject = async (page: Page, name: string): Promise<void> => {
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole('button', { name: 'Создать свой проект' }).first().click();
  const d = page.getByRole('dialog', { name: 'Новый проект' });
  await d.getByRole('radio', { name: /Вручную/ }).check({ force: true });
  await d.getByLabel(/Название/).fill(name);
  await d.getByRole('button', { name: /Создать/ }).click();
  await expect(d).toHaveCount(0);
  await expect(page.getByRole('banner')).toContainText(name);
};

export const saved = (s: Server, uid: string): string[] => [...s.db.docs].filter(([k, d]) => k.includes('/users/' + uid + '/projects/') && !d.fields.gone.booleanValue).map(([, d]) => (JSON.parse(d.fields.data.stringValue ?? '{}') as { name: string }).name).sort();
