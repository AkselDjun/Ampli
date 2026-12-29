import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '../../account/auth';

const api = vi.hoisted(() => ({
  watch: vi.fn(), signIn: vi.fn(), signUp: vi.fn(), signInGoogle: vi.fn(), prepareGoogle: vi.fn(), resetPassword: vi.fn(), sendVerify: vi.fn(), refresh: vi.fn(), leave: vi.fn(), remove: vi.fn()
}));
vi.mock('../../account/auth', () => api);
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));

import { AccountPage } from '../../account/AccountPage';
import { authError } from '../../account/errors';
import { ACCOUNT_KEY, CONSENT_KEY, hasConsent, saveAccount, saveConsent } from '../../ui/account';
import { closeAccount } from '../../ui/accountDialog';
import { click, dlg, openTools } from '../ui/util';

const MAIL: Account = { id: 'u1', email: 'ivan@mail.by', name: '', phone: '', verified: false, password: true, google: false };
const GOOGLE: Account = { id: 'u2', email: 'ivan@gmail.com', name: 'Иванов Иван', phone: '', verified: true, password: false, google: true };

let tell: (a: Account | null) => void;
const fail = (code: string) => Object.assign(new Error(code), { code });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const start = (a: Account | null) => {
  render(<AccountPage />);
  act(() => tell(a));
};

afterEach(() => act(closeAccount));
beforeEach(() => {
  Object.values(api).forEach(f => f.mockReset().mockResolvedValue(undefined));
  api.signUp.mockResolvedValue(true);
  api.refresh.mockResolvedValue(null);
  api.watch.mockImplementation((f: (a: Account | null) => void) => {
    tell = f;
    return () => undefined;
  });
});

describe('signing in', () => {
  it('waits for the saved session before it shows a form', () => {
    render(<AccountPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Проверяем вход…');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('signs in by mail without asking for consent again', async () => {
    start(null);
    type('Почта', ' ivan@mail.by ');
    type('Пароль', 'long-enough-1');
    fireEvent.click(button('Войти'));
    await waitFor(() => expect(api.signIn).toHaveBeenCalledWith('ivan@mail.by', 'long-enough-1'));
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('points at the field that needs attention', () => {
    start(null);
    fireEvent.click(button('Войти'));
    expect(screen.getByLabelText('Почта')).toHaveAccessibleDescription('Введите почту');
    expect(screen.getByLabelText('Почта')).toHaveFocus();
    type('Почта', 'ivan');
    fireEvent.click(button('Войти'));
    expect(screen.getByLabelText('Почта')).toBeInvalid();
    type('Почта', 'ivan@mail.by');
    fireEvent.click(button('Войти'));
    expect(screen.getByLabelText('Пароль')).toHaveFocus();
    expect(api.signIn).not.toHaveBeenCalled();
  });

  it('explains a wrong password and stays quiet when the Google window is closed', async () => {
    saveConsent();
    api.signIn.mockRejectedValue(fail('auth/invalid-credential'));
    api.signInGoogle.mockRejectedValue(fail('auth/popup-closed-by-user'));
    start(null);
    type('Почта', 'ivan@mail.by');
    type('Пароль', 'nope');
    fireEvent.click(button('Войти'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Почта или пароль не подходят'));
    fireEvent.click(button('Продолжить с Google'));
    await waitFor(() => expect(screen.getByRole('alert')).toBeEmptyDOMElement());
    await waitFor(() => expect(button('Продолжить с Google')).toBeEnabled());
  });

  it('opens Google only after consent', async () => {
    start(null);
    fireEvent.click(button('Продолжить с Google'));
    expect(api.signInGoogle).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).toHaveFocus();
    expect(api.prepareGoogle).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(api.prepareGoogle).toHaveBeenCalled();
    fireEvent.click(button('Продолжить с Google'));
    await waitFor(() => expect(api.signInGoogle).toHaveBeenCalledOnce());
    expect(hasConsent()).toBe(true);
  });
});

describe('a new account', () => {
  const fill = (pass: string) => {
    start(null);
    fireEvent.click(screen.getByRole('radio', { name: 'Регистрация' }));
    type('Почта', 'ivan@mail.by');
    type('Пароль', pass);
  };

  it('needs a long password and consent', async () => {
    fill('short');
    type(/Фамилия/, ' Иванов Иван ');
    fireEvent.click(button('Создать аккаунт'));
    expect(screen.getByLabelText('Пароль')).toHaveAccessibleDescription(/Нужно не меньше 8 знаков, сейчас 5/);
    type('Пароль', 'long-enough-1');
    fireEvent.click(button('Создать аккаунт'));
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription(/Без согласия/);
    expect(api.signUp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(button('Создать аккаунт'));
    await waitFor(() => expect(api.signUp).toHaveBeenCalledWith('ivan@mail.by', 'long-enough-1', 'Иванов Иван'));
  });

  it('says so when the confirmation letter was not sent', async () => {
    saveConsent();
    api.signUp.mockResolvedValue(false);
    fill('long-enough-1');
    fireEvent.click(button('Создать аккаунт'));
    await waitFor(() => expect(button('Создать аккаунт')).toBeEnabled());
    act(() => tell(MAIL));
    expect(screen.getByText(/письмо не отправилось/)).toBeInTheDocument();
  });

  it('shows and hides the password', () => {
    fill('long-enough-1');
    fireEvent.click(button('Показать пароль'));
    expect(screen.getByLabelText('Пароль')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Пароль')).toHaveAttribute('autocomplete', 'new-password');
  });
});

describe('the first choice', () => {
  it('opens registration by the #new address', () => {
    window.location.hash = '#new';
    start(null);
    expect(screen.getByRole('radio', { name: 'Регистрация' })).toBeChecked();
    expect(screen.getByRole('heading', { name: 'Новый аккаунт' })).toBeInTheDocument();
    window.location.hash = '';
  });

  it('keeps the keyboard on the switch', () => {
    start(null);
    const up = screen.getByRole('radio', { name: 'Регистрация' });
    up.focus();
    fireEvent.click(up);
    expect(up).toHaveFocus();
  });
});

describe('a forgotten password', () => {
  it('does not tell whether the account exists', async () => {
    start(null);
    fireEvent.click(button('Забыли пароль?'));
    expect(screen.queryByLabelText('Пароль')).toBeNull();
    type('Почта', 'ivan@mail.by');
    fireEvent.click(button('Отправить письмо'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Если аккаунт с почтой ivan@mail.by есть'));
    fireEvent.click(button('Вернуться ко входу'));
    expect(screen.getByRole('heading', { name: 'Вход в Ampli' })).toHaveFocus();
  });
});

describe('the account itself', () => {
  it('remembers only the contacts for the application', () => {
    start(MAIL);
    expect(JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? '')).toEqual({ id: 'u1', email: 'ivan@mail.by', name: '', phone: '' });
    act(() => tell(null));
    expect(localStorage.getItem(ACCOUNT_KEY)).toBeNull();
  });

  it('notices a confirmed mail when the person comes back', async () => {
    api.refresh.mockResolvedValue({ ...MAIL, verified: true });
    start(MAIL);
    expect(screen.getByText(/Подтвердите почту/)).toBeInTheDocument();
    fireEvent.focus(window);
    await waitFor(() => expect(screen.queryByText(/Подтвердите почту/)).toBeNull());
  });

  it('sends the letters again', async () => {
    start(MAIL);
    fireEvent.click(button('Отправить письмо ещё раз'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Письмо отправлено на ivan@mail.by'));
    fireEvent.click(button('Сменить пароль'));
    await waitFor(() => expect(api.resetPassword).toHaveBeenCalledWith('ivan@mail.by'));
  });

  it('signs out and says the projects stayed', async () => {
    api.leave.mockImplementation(async () => tell(null));
    start(GOOGLE);
    expect(screen.queryByRole('button', { name: 'Сменить пароль' })).toBeNull();
    fireEvent.click(button('Выйти'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Проекты остались на этом устройстве'));
  });

  it('deletes only after the password and forgets the consent', async () => {
    saveConsent();
    api.remove.mockRejectedValueOnce(fail('auth/wrong-password')).mockImplementation(async () => tell(null));
    start(MAIL);
    fireEvent.click(button('Удалить аккаунт'));
    expect(screen.getByRole('heading', { name: 'Удалить аккаунт?' })).toHaveFocus();
    fireEvent.click(button('Удалить навсегда'));
    expect(screen.getByRole('alert')).toHaveTextContent('Введите пароль');
    expect(api.remove).not.toHaveBeenCalled();
    type('Пароль для подтверждения', 'bad');
    fireEvent.click(button('Удалить навсегда'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Пароль не подходит'));
    expect(localStorage.getItem(ACCOUNT_KEY)).toContain('ivan@mail.by');
    type('Пароль для подтверждения', 'long-enough-1');
    fireEvent.click(button('Удалить навсегда'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Аккаунт, проекты и «Мои данные» в нём удалены'));
    expect(localStorage.getItem(CONSENT_KEY)).toBeNull();
    expect(localStorage.getItem(ACCOUNT_KEY)).toBeNull();
  });

  it('lets the person keep the account', () => {
    start(GOOGLE);
    fireEvent.click(button('Удалить аккаунт'));
    expect(screen.getByText('Для подтверждения откроется окно Google.')).toBeInTheDocument();
    fireEvent.click(button('Оставить аккаунт'));
    expect(screen.queryByRole('heading', { name: 'Удалить аккаунт?' })).toBeNull();
    expect(api.remove).not.toHaveBeenCalled();
  });
});

it('gives an unknown error a code to report', () => {
  expect(authError(fail('auth/internal-error'))).toBe('Не получилось. Попробуйте ещё раз (код internal-error).');
  expect(authError('x')).toBe('Не получилось. Попробуйте ещё раз.');
});

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 60)); });
const ME = { email: 'ivan@mail.by', name: 'Иванов Иван', phone: '' };
const frame = () => document.querySelector<HTMLIFrameElement>('iframe[src*="account.html"]');
const fromFrame = (m: object, source: unknown = frame()?.contentWindow, origin = window.location.origin) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { from: 'account', ...m }, source: source as Window, origin })); });
const listening = () => waitFor(() => {
  fromFrame({ title: 'Новый аккаунт' });
  expect(screen.getByRole('dialog', { name: 'Новый аккаунт' })).toBeVisible();
});

describe('the window inside the application', () => {
  it('opens over the first run and closes both after signing in', async () => {
    localStorage.removeItem('ampli-onboarding-v1');
    localStorage.removeItem('ampli-v1');
    const { App } = await import('../../ui/App');
    render(<App />);
    await settle();
    fireEvent.click(await screen.findByRole('button', { name: 'Создать аккаунт' }));
    await settle();
    await waitFor(() => expect(frame()?.getAttribute('src')).toBe('./account.html#new'), { timeout: 10_000 });
    await listening();
    fromFrame({ height: 420 });
    expect(frame()).toHaveAttribute('height', '420');
    fromFrame({ close: true }, {});
    fromFrame({ close: true }, frame()?.contentWindow, 'https://evil.example');
    expect(frame()).not.toBeNull();
    act(() => saveAccount(ME));
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => { errors.push(e.error); e.preventDefault(); };
    window.addEventListener('error', onError);
    act(() => { window.dispatchEvent(new MessageEvent('message', { data: '!_{"h":""}', source: frame()?.contentWindow as Window, origin: window.location.origin })); });
    window.removeEventListener('error', onError);
    expect(errors).toEqual([]);
    fromFrame({ entered: true });
    await settle();
    expect(frame()).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Добро пожаловать в Ampli' })).toBeNull();
    expect(screen.getByText(/Вы вошли: ivan@mail\.by/)).toBeInTheDocument();
  });

  it('opens by the address, stays for an unconfirmed mail and closes from inside', async () => {
    window.location.hash = '#account/new';
    const { App } = await import('../../ui/App');
    render(<App />);
    await settle();
    await waitFor(() => expect(frame()?.getAttribute('src')).toBe('./account.html#new'), { timeout: 10_000 });
    await listening();
    expect(window.location.hash).toBe('');
    fromFrame({ entered: false });
    expect(frame()).not.toBeNull();
    fromFrame({ close: true });
    await settle();
    expect(frame()).toBeNull();
  });
});

it('offers the crew in the tools menu before there is a crew or an account', async () => {
  saveAccount(null);
  const { App } = await import('../../ui/App');
  render(<App />);
  await settle();
  const items = within(openTools()).getAllByRole('menuitem').map(x => x.textContent);
  expect(items).toContain('Бригада');
  fireEvent.click(screen.getByRole('menuitem', { name: 'Бригада' }));
  const team = await screen.findByRole('dialog', { name: 'Бригада' }, { timeout: 10_000 });
  expect(within(team).getByRole('button', { name: 'Создать аккаунт' })).toBeVisible();
});

it('fills «Мои данные» from the account without touching what is there', async () => {
  localStorage.setItem('ampli-lib-v1', JSON.stringify({ brand: { kind: 'ip', name: '', email: 'work@tok.by' } }));
  saveAccount(ME);
  const { App } = await import('../../ui/App');
  render(<App />);
  await settle();
  expect(screen.queryByRole('button', { name: 'Войти' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Мои данные/ }));
  await settle();
  const d = dlg('Мои данные');
  expect(d.querySelector('#mdName')).toHaveValue('Иванов Иван');
  expect(d.querySelector('#mdName')).toHaveAccessibleDescription(/Из аккаунта, проверьте перед печатью/);
  expect(d.querySelector('#mdMail')).toHaveValue('work@tok.by');
  expect(d.querySelector('.md-acc')).toHaveTextContent('ivan@mail.by');
  click(d, 'Аккаунт');
  await settle();
  expect(frame()?.getAttribute('src')).toBe('./account.html');
  act(() => saveAccount(null));
  expect(d.querySelector('.md-acc')).toHaveTextContent('Войдите');
});
