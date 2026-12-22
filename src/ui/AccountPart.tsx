import { useCallback, useEffect } from 'react';
import { clearLocation, readLocation, subscribeLocation } from '../app/location';
import type { AppLocation } from '../app/location';
import { useLib } from '../store/LibContext';
import { readAccount, useAccount } from './account';
import { closeAccount, openAccount, useAccountDialog } from './accountDialog';
import { AccountSheet } from './AccountSheet';
import { toastOk } from './toast';

export const FILLED_KEY = 'ampli-account-filled';

const filledBefore = (stamp: string): boolean => {
  try {
    if (localStorage.getItem(FILLED_KEY) === stamp) return true;
    localStorage.setItem(FILLED_KEY, stamp);
    return false;
  } catch (e) {
    void e;
    return true;
  }
};

export function AccountPart({ onEntered }: { onEntered: () => void }) {
  const mode = useAccountDialog();
  const account = useAccount();
  const { dispatch } = useLib();

  useEffect(() => {
    const look = (l: AppLocation) => {
      if (!l.account) return;
      clearLocation();
      openAccount(l.account);
    };
    look(readLocation());
    return subscribeLocation(look);
  }, []);

  useEffect(() => {
    if (account && !filledBefore(JSON.stringify(account))) dispatch({ t: 'fromAccount', ...account });
  }, [account, dispatch]);

  const entered = useCallback((verified: boolean) => {
    onEntered();
    if (!verified) return;
    closeAccount();
    toastOk('Вы вошли: ' + (readAccount()?.email ?? '') + '. Проекты сохраняются в аккаунт');
  }, [onEntered]);

  return mode && <AccountSheet mode={mode} onClose={closeAccount} onEntered={entered} />;
}
