import { initializeApp } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import { browserLocalPersistence, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import type { Auth } from 'firebase/auth';

let made: Auth | null = null;

export const app = (name?: string): FirebaseApp => initializeApp({ apiKey: import.meta.env.VITE_FIREBASE_API_KEY, authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN }, name);

export const auth = (): Auth => {
  if (!made) {
    made = initializeAuth(app(), { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
    made.languageCode = 'ru';
  }
  return made;
};
