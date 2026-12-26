import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ auth: { currentUser: null as unknown, languageCode: '' } }));
const fb = vi.hoisted(() => ({
  createUserWithEmailAndPassword: vi.fn(), deleteUser: vi.fn(), onAuthStateChanged: vi.fn(), reauthenticateWithCredential: vi.fn(), reauthenticateWithPopup: vi.fn(),
  sendEmailVerification: vi.fn(), sendPasswordResetEmail: vi.fn(), signInWithEmailAndPassword: vi.fn(), signInWithPopup: vi.fn(), signInWithCredential: vi.fn(), signOut: vi.fn(), updateProfile: vi.fn()
}));
const cloud = vi.hoisted(() => ({ wipe: vi.fn() }));
vi.mock('../../cloud/rest', async load => ({ ...(await load<typeof import('../../cloud/rest')>()), ...cloud }));
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  ...fb,
  initializeAuth: () => state.auth,
  browserLocalPersistence: {}, browserPopupRedirectResolver: {}, indexedDBLocalPersistence: {}, inMemoryPersistence: {},
  EmailAuthProvider: { credential: (email: string, password: string) => ({ email, password }) },
  GoogleAuthProvider: class { static credentialFromResult = (r: { credential?: object }) => r.credential ?? null; setCustomParameters = () => this; }
}));

import * as api from '../../account/auth';
import { CloudError } from '../../cloud/rest';

const person = (...by: string[]) => ({ uid: 'u1', email: 'ivan@mail.by', displayName: null, phoneNumber: null, emailVerified: false, providerData: by.map(providerId => ({ providerId, displayName: null, phoneNumber: null })), reload: vi.fn(), getIdToken: vi.fn().mockResolvedValue('t') });

beforeEach(() => {
  Object.values({ ...fb, ...cloud }).forEach(f => f.mockReset().mockResolvedValue(undefined));
  state.auth.currentUser = null;
});

describe('sign-in service', () => {
  it('turns a Firebase user into plain account data', () => {
    const seen: unknown[] = [];
    fb.onAuthStateChanged.mockImplementation((_: unknown, f: (u: unknown) => void) => {
      f(person('password', 'google.com'));
      f(null);
    });
    api.watch(a => seen.push(a));
    expect(seen).toEqual([{ id: 'u1', email: 'ivan@mail.by', name: '', phone: '', verified: false, password: true, google: true }, null]);
    expect(state.auth.languageCode).toBe('ru');
  });

  it('keeps the new account when the letter fails', async () => {
    fb.createUserWithEmailAndPassword.mockResolvedValue({ user: person('password') });
    await expect(api.signUp('ivan@mail.by', 'long-enough-1', 'Иванов Иван')).resolves.toBe(true);
    expect(fb.updateProfile).toHaveBeenCalledWith(expect.anything(), { displayName: 'Иванов Иван' });
    fb.sendEmailVerification.mockRejectedValue(new Error('x'));
    await expect(api.signUp('ivan@mail.by', 'long-enough-1')).resolves.toBe(false);
  });

  it('brings the person back to the account page from the letters', async () => {
    await api.resetPassword('ivan@mail.by');
    expect(fb.sendPasswordResetEmail).toHaveBeenCalledWith(state.auth, 'ivan@mail.by', { url: expect.stringMatching(/\/account\.html$/) });
  });

  it('passes the simple actions through', async () => {
    await api.signIn('ivan@mail.by', 'p');
    await api.leave();
    expect(fb.signInWithEmailAndPassword).toHaveBeenCalledWith(state.auth, 'ivan@mail.by', 'p');
    expect(fb.signOut).toHaveBeenCalledOnce();
  });

  it('hands the Google credential over to the saved session', async () => {
    const credential = { idToken: 't' };
    fb.signInWithPopup.mockResolvedValue({ credential });
    await api.signInGoogle();
    expect(fb.signInWithCredential).toHaveBeenCalledWith(state.auth, credential);
    fb.signInWithPopup.mockResolvedValue({});
    await expect(api.signInGoogle()).rejects.toThrow('no credential');
  });

  it('refreshes the account and survives a session that ended', async () => {
    await expect(api.refresh()).resolves.toBeNull();
    expect(() => api.sendVerify()).toThrow('signed out');
    const u = person('google.com');
    state.auth.currentUser = u;
    await expect(api.refresh()).resolves.toMatchObject({ google: true, password: false });
    expect(u.reload).toHaveBeenCalledOnce();
  });

  it('confirms the person before deleting the account', async () => {
    const begun = vi.fn();
    state.auth.currentUser = person('password');
    fb.reauthenticateWithCredential.mockRejectedValueOnce(new Error('wrong'));
    await expect(api.remove('bad', begun)).rejects.toThrow('wrong');
    expect(fb.deleteUser).not.toHaveBeenCalled();
    expect(begun).not.toHaveBeenCalled();
    await api.remove('good', begun);
    expect(begun).toHaveBeenCalledOnce();
    expect(fb.deleteUser).toHaveBeenCalledOnce();
    state.auth.currentUser = person('google.com');
    await api.remove('', begun);
    expect(fb.reauthenticateWithPopup).toHaveBeenCalledOnce();
    expect(fb.deleteUser).toHaveBeenCalledTimes(2);
  });

  it('empties the cloud before the account is gone', async () => {
    const begun = vi.fn(() => expect(cloud.wipe).toHaveBeenCalledTimes(begun.mock.calls.length - 1));
    state.auth.currentUser = person('password');
    cloud.wipe.mockRejectedValueOnce(new CloudError('offline'));
    await expect(api.remove('good', begun)).rejects.toMatchObject({ code: 'offline' });
    expect(fb.deleteUser).not.toHaveBeenCalled();
    cloud.wipe.mockRejectedValueOnce(new CloudError('missing'));
    await api.remove('good', begun);
    expect(cloud.wipe).toHaveBeenCalledWith({ uid: 'u1', token: 't' });
    expect(fb.deleteUser).toHaveBeenCalledOnce();
  });
});
