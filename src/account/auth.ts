import {
  EmailAuthProvider, GoogleAuthProvider, browserPopupRedirectResolver, createUserWithEmailAndPassword, deleteUser,
  inMemoryPersistence, initializeAuth, onAuthStateChanged, reauthenticateWithCredential, reauthenticateWithPopup,
  sendEmailVerification, sendPasswordResetEmail, signInWithCredential, signInWithEmailAndPassword, signInWithPopup, signOut
} from 'firebase/auth';
import type { Auth, User } from 'firebase/auth';
import { app, auth } from './session';
import { CloudError, pull, wipe } from '../cloud/rest';
import type { Who } from '../cloud/rest';

export interface Account {
  id: string;
  email: string;
  name: string;
  verified: boolean;
  password: boolean;
  google: boolean;
}

let popup: Auth | null = null;

export const prepareGoogle = (): Auth => {
  if (!popup) {
    popup = initializeAuth(app('google'), { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
    popup.languageCode = 'ru';
  }
  return popup;
};

const google = (): GoogleAuthProvider => {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  return p;
};

const back = () => ({ url: new URL('./account.html', window.location.href).href });

const view = (u: User): Account => {
  const by = u.providerData.map(p => p.providerId);
  return { id: u.uid, email: u.email ?? '', name: u.displayName ?? '', verified: u.emailVerified, password: by.includes('password'), google: by.includes('google.com') };
};

const user = (): User => {
  const u = auth().currentUser;
  if (!u) throw Object.assign(new Error('signed out'), { code: 'auth/user-token-expired' });
  return u;
};

const who = async (fresh = false): Promise<Who> => {
  const u = user();
  return { uid: u.uid, token: await u.getIdToken(fresh) };
};

export const watch = (f: (a: Account | null) => void): (() => void) => onAuthStateChanged(auth(), u => f(u ? view(u) : null));

export const signIn = async (email: string, password: string): Promise<void> => {
  await signInWithEmailAndPassword(auth(), email, password);
};

export const signUp = async (email: string, password: string): Promise<boolean> => {
  const { user: u } = await createUserWithEmailAndPassword(auth(), email, password);
  return sendEmailVerification(u, back()).then(() => true, () => false);
};

export const signInGoogle = async (): Promise<void> => {
  const side = prepareGoogle();
  const credential = GoogleAuthProvider.credentialFromResult(await signInWithPopup(side, google()));
  if (!credential) throw Object.assign(new Error('no credential'), { code: 'auth/internal-error' });
  await signInWithCredential(auth(), credential);
  await signOut(side);
};

export const resetPassword = (email: string): Promise<void> => sendPasswordResetEmail(auth(), email, back());

export const sendVerify = (): Promise<void> => sendEmailVerification(user(), back());

export const refresh = async (): Promise<Account | null> => {
  const u = auth().currentUser;
  if (!u) return null;
  await u.reload();
  return auth().currentUser ? view(u) : null;
};

export const leave = (): Promise<void> => signOut(auth());

export const remove = async (password: string): Promise<void> => {
  const u = user();
  if (view(u).password) await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email ?? '', password));
  else await reauthenticateWithPopup(u, google(), browserPopupRedirectResolver);
  await wipe(await who()).catch((e: unknown) => {
    if (!(e instanceof CloudError) || e.code !== 'missing') throw e;
  });
  await deleteUser(u);
};

export const checkCloud = async (): Promise<string> => {
  const me = await who(true);
  await pull(me, new Date().toISOString());
  return me.uid;
};
