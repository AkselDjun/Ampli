import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '../../account/auth';

const api = vi.hoisted(() => ({
  watch: vi.fn(), signIn: vi.fn(), signUp: vi.fn(), signInGoogle: vi.fn(), prepareGoogle: vi.fn(), resetPassword: vi.fn(), sendVerify: vi.fn(), refresh: vi.fn(), leave: vi.fn(), remove: vi.fn()
}));
vi.mock('../../account/auth', () => api);
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));

import { freshCloud } from '../../core/cloudtypes';
import { readCloud, saveCloud } from '../../store/cloudstate';
import { AccountPage } from '../../account/AccountPage';
import { authError } from '../../account/errors';
import { ACCOUNT_KEY, CONSENT_KEY, hasConsent, saveAccount, saveConsent } from '../../ui/account';
import { click, dlg } from '../ui/util';

const MAIL: Account = { id: 'u1', email: 'ivan@mail.by', name: '', verified: false, password: true, google: false };
const GOOGLE: Account = { id: 'u2', email: 'ivan@gmail.com', name: 'Иван', verified: true, password: false, google: true };

let tell: (a: Account | null) => void;
const fail = (code: string) => Object.assign(new Error(code), { code });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const start = (a: Account | null) => {
  render(<AccountPage />);
  act(() => tell(a));
};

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
    fireEvent.click(button('Создать аккаунт'));
    expect(screen.getByLabelText('Пароль')).toHaveAccessibleDescription(/Нужно не меньше 8 знаков, сейчас 5/);
    type('Пароль', 'long-enough-1');
    fireEvent.click(button('Создать аккаунт'));
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription(/Без согласия/);
    expect(api.signUp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(button('Создать аккаунт'));
    await waitFor(() => expect(api.signUp).toHaveBeenCalledWith('ivan@mail.by', 'long-enough-1'));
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
  it('remembers only the mail for the application', () => {
    start(MAIL);
    expect(localStorage.getItem(ACCOUNT_KEY)).toBe('ivan@mail.by');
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
    type('Пароль для подтверждения', 'long-enough-1');
    fireEvent.click(button('Удалить навсегда'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Аккаунт и проекты в нём удалены'));
    expect(localStorage.getItem(CONSENT_KEY)).toBeNull();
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

it('offers to create an account on the first run until the person is signed in', async () => {
  const { Onboarding } = await import('../../ui/Onboarding');
  render(<Onboarding first onScene={() => undefined} onClose={() => undefined} />);
  expect(screen.getByRole('link', { name: 'Создать аккаунт' })).toHaveAttribute('href', './account.html#new');
  act(() => {
    saveAccount('ivan@mail.by');
    fireEvent(window, new Event('storage'));
  });
  expect(screen.queryByRole('link', { name: 'Создать аккаунт' })).toBeNull();
});

it('shows the account in «Мои данные»', async () => {
  saveAccount('ivan@mail.by');
  const { App } = await import('../../ui/App');
  render(<App />);
  expect(screen.queryByRole('link', { name: 'Войти' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Мои данные/ }));
  await act(async () => { await new Promise(r => setTimeout(r, 30)); });
  click(dlg('Мои данные'), /\|Аккаунт/);
  expect(screen.getByRole('link', { name: 'Управлять аккаунтом' })).toHaveAttribute('href', './account.html');
  act(() => {
    saveAccount('');
    fireEvent(window, new Event('storage'));
  });
  expect(screen.getByRole('link', { name: 'Войти или создать аккаунт' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Войти' })).toHaveAttribute('href', './account.html');
});

describe('projects on every device', () => {
  const READY: Account = { ...MAIL, verified: true };

  const region = () => screen.getByRole('region', { name: 'Проекты на всех устройствах' });
  const enter = (a: Account) => {
    start(null);
    act(() => tell(a));
  };

  it('starts by itself after signing in, even before the mail is confirmed', () => {
    enter(MAIL);
    expect(readCloud()).toEqual(freshCloud('u1'));
    expect(region()).toHaveTextContent('как только вы подтвердите почту');
    expect(screen.queryByRole('button', { name: 'Включить' })).toBeNull();
    act(() => tell(READY));
    expect(region()).toHaveTextContent('Включено');
  });

  it('keeps what is already synced when the same person signs in again', () => {
    saveCloud({ ...freshCloud('u1'), base: { a: 5 } });
    enter(READY);
    expect(readCloud()?.base).toEqual({ a: 5 });
  });

  it('does not send projects of one account to another without asking', () => {
    saveCloud({ ...freshCloud('u1'), base: { a: 5 } });
    enter(GOOGLE);
    expect(readCloud()?.uid).toBe('u1');
    expect(region()).toHaveTextContent('сохранялись в другой аккаунт');
    fireEvent.click(button('Включить'));
    expect(readCloud()).toEqual(freshCloud('u2'));
  });

  it('stays off after the person turned it off, until asked', () => {
    enter(READY);
    fireEvent.click(button('Выключить на этом устройстве'));
    expect(readCloud()).toBeNull();
    act(() => tell(null));
    act(() => tell(READY));
    expect(readCloud()).toBeNull();
    act(() => tell(null));
    act(() => tell(GOOGLE));
    expect(readCloud()).toBeNull();
    act(() => tell(null));
    act(() => tell(READY));
    fireEvent.click(button('Включить'));
    expect(readCloud()?.uid).toBe('u1');
    expect(hasConsent()).toBe(true);
  });

  it('does not start for someone who was signed in before', () => {
    start(READY);
    expect(readCloud()).toBeNull();
    expect(button('Включить')).toBeVisible();
  });
});
