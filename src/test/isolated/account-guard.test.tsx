import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '../../account/auth';

const api = vi.hoisted(() => ({
  watch: vi.fn(), signIn: vi.fn(), signUp: vi.fn(), signInGoogle: vi.fn(), prepareGoogle: vi.fn(), resetPassword: vi.fn(), sendVerify: vi.fn(), refresh: vi.fn(), leave: vi.fn(), remove: vi.fn()
}));
vi.mock('../../account/auth', () => api);

import { AccountPage } from '../../account/AccountPage';
import { FORGET_MS, TRIES_KEY, WAIT_MAX_MS, clearTries, clock, countTry, waitLeft } from '../../account/guard';
import { passwordErr } from '../../account/password';

const fail = (code: string) => Object.assign(new Error(code), { code });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
let tell: (a: Account | null) => void;
const start = (a: Account | null) => {
  const view = render(<AccountPage />);
  act(() => tell(a));
  return view;
};

beforeEach(() => {
  vi.useFakeTimers();
  Object.values(api).forEach(f => f.mockReset().mockResolvedValue(undefined));
  api.refresh.mockResolvedValue(null);
  api.watch.mockImplementation((f: (a: Account | null) => void) => {
    tell = f;
    return () => undefined;
  });
});
afterEach(() => vi.useRealTimers());

describe('counting attempts', () => {
  it('gives four free tries, then waits longer after each one', () => {
    const at = Date.now();
    expect([1, 2, 3, 4, 5, 6, 7].map(() => countTry('pass', at))).toEqual([0, 0, 0, 0, 30_000, 60_000, 120_000]);
    for (let i = 0; i < 20; i++) countTry('pass', at);
    expect(waitLeft('pass', at)).toBe(WAIT_MAX_MS);
    expect(waitLeft('reset', at)).toBe(0);
  });

  it('forgets old tries, survives a moved clock and a broken record', () => {
    const at = Date.now();
    for (let i = 0; i < 6; i++) countTry('pass', at);
    expect(waitLeft('pass', at - 1000)).toBe(0);
    expect(waitLeft('pass', at + FORGET_MS + 1)).toBe(0);
    localStorage.setItem(TRIES_KEY, '{oops');
    expect(waitLeft('pass')).toBe(0);
    localStorage.setItem(TRIES_KEY, 'null');
    expect(countTry('pass')).toBe(0);
    clearTries('pass');
    expect(clock(61_000)).toBe('1:01');
  });
});

describe('the form', () => {
  it('stops guessing a password, keeps the pause after a reload and lets the user in later', async () => {
    api.signIn.mockRejectedValue(fail('auth/invalid-credential'));
    const view = start(null);
    type('Почта', 'ivan@mail.by');
    type('Пароль', 'wrong-one');
    for (let i = 0; i < 4; i++) {
      fireEvent.click(button('Войти'));
      await pass(0);
    }
    expect(button('Войти')).toBeEnabled();
    fireEvent.click(button('Войти'));
    await pass(0);
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('Следующая попытка через 30 с.');
    expect(button('Подождите 0:30')).toBeDisabled();
    fireEvent.submit(screen.getByLabelText('Почта').closest('form') as HTMLFormElement);
    await pass(0);
    expect(api.signIn).toHaveBeenCalledTimes(5);
    view.unmount();
    start(null);
    expect(button(/Подождите/)).toBeDisabled();
    await pass(30_000);
    api.signIn.mockResolvedValue(undefined);
    type('Почта', 'ivan@mail.by');
    type('Пароль', 'right-one-1');
    fireEvent.click(button('Войти'));
    await pass(0);
    expect(api.signIn).toHaveBeenCalledTimes(6);
    expect(JSON.parse(localStorage.getItem(TRIES_KEY) ?? '').pass.n).toBe(0);
  });

  it('does not count a lost connection as a wrong password, but obeys the server', async () => {
    api.signIn.mockRejectedValue(fail('auth/network-request-failed'));
    start(null);
    type('Почта', 'ivan@mail.by');
    type('Пароль', 'some-pass');
    for (let i = 0; i < 6; i++) {
      fireEvent.click(button('Войти'));
      await pass(0);
    }
    expect(button('Войти')).toBeEnabled();
    api.signIn.mockRejectedValue(fail('auth/too-many-requests'));
    fireEvent.click(button('Войти'));
    await pass(0);
    expect(button('Подождите 1:00')).toBeDisabled();
  });

  it('sends one reset letter a minute', async () => {
    start(null);
    fireEvent.click(button('Забыли пароль?'));
    type('Почта', 'ivan@mail.by');
    fireEvent.click(button('Отправить письмо'));
    await pass(0);
    expect(button('Подождите 1:00')).toBeDisabled();
    fireEvent.click(button('Вернуться ко входу'));
    expect(button('Войти')).toBeEnabled();
    await pass(60_000);
    fireEvent.click(button('Забыли пароль?'));
    expect(button('Отправить письмо')).toBeEnabled();
    expect(api.resetPassword).toHaveBeenCalledOnce();
  });

  it('sends one confirmation letter a minute', async () => {
    start({ id: 'u1', email: 'ivan@mail.by', name: '', phone: '', verified: false, password: true, google: false });
    fireEvent.click(button('Отправить письмо ещё раз'));
    await pass(0);
    expect(button('Ещё раз через 1:00')).toBeDisabled();
    expect(button('Сменить пароль')).toBeEnabled();
    await pass(60_000);
    expect(button('Отправить письмо ещё раз')).toBeEnabled();
  });

  it('offers to load again when the saved session never answers', async () => {
    render(<AccountPage />);
    await pass(12_000);
    expect(screen.getByRole('status')).toHaveTextContent('Проверка входа затянулась');
    expect(button('Загрузить ещё раз')).toBeInTheDocument();
  });
});

describe('weak passwords', () => {
  it.each([
    ['short', 'Нужно не меньше 8 знаков, сейчас 5'],
    ['1994122212', 'Пароль из одних цифр легко подобрать. Добавьте буквы'],
    ['aaaaaaa1', 'Слишком много одинаковых знаков. Добавьте другие'],
    ['Password123', 'Такой пароль подбирают первым. Придумайте другой'],
    ['йцукен2026', 'Такой пароль подбирают первым. Придумайте другой'],
    ['ivanov2026', 'Пароль похож на вашу почту. Придумайте другой'],
    ['kotel-na-dache', ''],
    ['Щиток-в-гараже', '']
  ])('%s', (p, msg) => expect(passwordErr(p, 'ivanov@mail.by')).toBe(msg));
});
