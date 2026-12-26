import { useCallback, useEffect } from 'react';
import { clearLocation, readLocation, subscribeLocation } from '../app/location';
import type { AppLocation } from '../app/location';
import type { Project } from '../core/types';
import { useLib } from '../store/LibContext';
import { FILLED_KEY, readAccount, useAccount } from './account';
import { closeAccount, openAccount, useAccountDialog } from './accountDialog';
import { AccountSheet } from './AccountSheet';
import { ClearSheet, takeClearedNote } from './ClearSheet';
import { useLibOwner } from '../store/cloudstate';
import { toastOk } from './toast';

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

const toClear = (): void => openAccount('clear');

export function AccountPart({ list, onEntered }: { list: Project[]; onEntered: () => void }) {
  const mode = useAccountDialog();
  const account = useAccount();
  const { dispatch } = useLib();
  const owner = useLibOwner();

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
    if (!account || (owner && owner !== account.id)) return;
    const { email, name, phone } = account;
    if (!filledBefore(JSON.stringify({ email, name, phone }))) dispatch({ t: 'fromAccount', email, name, phone });
  }, [account, owner, dispatch]);

  useEffect(() => {
    const note = takeClearedNote();
    if (note) toastOk(note);
  }, []);

  const entered = useCallback((verified: boolean) => {
    onEntered();
    if (!verified) return;
    closeAccount();
    toastOk('Вы вошли: ' + (readAccount()?.email ?? '') + '. Проекты сохраняются в аккаунт');
  }, [onEntered]);

  if (mode === 'clear') return <ClearSheet list={list} onClose={closeAccount} />;
  return mode && <AccountSheet mode={mode} onClose={closeAccount} onClear={toClear} onEntered={entered} />;
}
