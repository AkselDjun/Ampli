import { Suspense, lazy } from 'react';
import { ACCOUNT_ON } from './account';

const Part = lazy(() => import('./AccountPart').then(m => ({ default: m.AccountPart }), () => ({ default: () => null })));

export const AccountSlot = ({ onEntered }: { onEntered: () => void }) => (ACCOUNT_ON ? <Suspense fallback={null}><Part onEntered={onEntered} /></Suspense> : null);
