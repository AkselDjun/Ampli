import { Suspense, lazy } from 'react';
import type { CloudProps } from './CloudSync';
import { useCloudOn } from './account';

const Sync = lazy(() => import('./CloudSync').then(m => ({ default: m.CloudSync }), () => ({ default: () => null })));

export const CloudSlot = ({ ready, ...props }: CloudProps & { ready: boolean }) => (useCloudOn() && ready ? <Suspense fallback={null}><Sync {...props} /></Suspense> : null);
