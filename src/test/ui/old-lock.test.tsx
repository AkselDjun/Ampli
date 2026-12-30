import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { OldLockGate } from '../../ui/OldLockGate';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { BOOT_KEY, resetProjectDb } from '../../store/storage';
import { oldVault, putRawProjects } from '../oldlockData';

vi.setConfig({ testTimeout: 60000 });

const type = (el: Element | null, v: string) => fireEvent.change(el as HTMLInputElement, { target: { value: v } });

const lockedDevice = async () => {
  const p = { ...newProject({ ...sample(), sample: false }, 'Квартира Жукова'), client: 'Жуков' };
  const v = await oldVault('тайна', 'ABCD-EFGH-JKLM-NPQR-STUV');
  await putRawProjects([[p.id, await v.seal(p, 'p:' + p.id)]]);
  localStorage.setItem(BOOT_KEY, await v.sealText({ schema: 6, cur: p.id, order: [p.id], project: p }, 'boot'));
  resetProjectDb();
};

describe('device lock removed', () => {
  it('starts straight away on a device that never had the lock', async () => {
    render(<OldLockGate><App /></OldLockGate>);
    expect(document.querySelector('main.lock')).toBeNull();
    expect(document.querySelector('.appbar')).not.toBeNull();
  });

  it('asks once for the old password, decrypts the data and never asks again', async () => {
    await lockedDevice();
    const first = render(<OldLockGate><App /></OldLockGate>);
    const heading = await screen.findByRole('heading', { name: 'Введите пароль замка' });
    expect(heading).toBeInTheDocument();
    expect(document.querySelector('.appbar')).toBeNull();
    const submit = screen.getByRole('button', { name: 'Открыть данные' });
    expect(screen.getByRole('button', { name: 'Открыть данные' })).toBeEnabled();
    type(document.getElementById('lockPass'), 'не та');
    fireEvent.click(submit);
    await waitFor(() => expect(screen.getByText('Пароль не подходит. Проверьте раскладку и регистр')).toBeInTheDocument(), { timeout: 15000 });
    expect(document.getElementById('lockPass')).toHaveAttribute('aria-invalid', 'true');
    type(document.getElementById('lockPass'), 'тайна');
    fireEvent.click(screen.getByRole('button', { name: 'Открыть данные' }));
    await waitFor(() => expect(document.querySelector('.appbar')).not.toBeNull(), { timeout: 15000 });
    expect(document.body.textContent).toContain('Квартира Жукова');
    expect(localStorage.getItem('ampli-lock')).toBeNull();
    first.unmount();
    resetProjectDb();
    render(<OldLockGate><App /></OldLockGate>);
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    expect(document.querySelector('main.lock')).toBeNull();
    expect(document.body.textContent).toContain('Квартира Жукова');
  });

  it('opens with the recovery code when the password is forgotten', async () => {
    await lockedDevice();
    render(<OldLockGate><App /></OldLockGate>);
    fireEvent.click(await screen.findByRole('button', { name: 'Забыли пароль?' }));
    expect(screen.getByRole('heading', { name: 'Откройте данные по коду' })).toBeInTheDocument();
    type(document.getElementById('lockCode'), 'abcdefghjklmnpqrstuv');
    fireEvent.click(screen.getByRole('button', { name: 'Открыть данные' }));
    await waitFor(() => expect(document.querySelector('.appbar')).not.toBeNull(), { timeout: 15000 });
    expect(document.body.textContent).toContain('Квартира Жукова');
  });
});
