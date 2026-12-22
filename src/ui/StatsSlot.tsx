import { Suspense, lazy } from 'react';
import type { StatsProps } from './StatsAsk';
import { STATS_ID } from './statsId';

const Stats = lazy(() => import('./StatsAsk').then(m => ({ default: m.StatsAsk }), () => ({ default: () => null })));

export const StatsSlot = (props: StatsProps) => (STATS_ID ? <Suspense fallback={null}><Stats {...props} /></Suspense> : null);
