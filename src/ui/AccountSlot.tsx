import { Suspense, lazy } from 'react';
import type { Project } from '../core/types';
import { ACCOUNT_ON } from './account';

const Part = lazy(() => import('./AccountPart').then(m => ({ default: m.AccountPart }), () => ({ default: () => null })));

export const AccountSlot = (props: { list: Project[]; onEntered: () => void }) => (ACCOUNT_ON ? <Suspense fallback={null}><Part {...props} /></Suspense> : null);
