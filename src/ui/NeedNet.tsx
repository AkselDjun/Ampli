import type { ReactNode } from 'react';
import { IconNoNet } from './Icons';
import { useOnline } from './online';
import '../styles/neednet.css';

export function NeedNet({ children }: { children: ReactNode }) {
  const online = useOnline();
  return <div className="need-net" role="status">{!online && <><IconNoNet /><p><b>Нет интернета.</b> {children}</p></>}</div>;
}
