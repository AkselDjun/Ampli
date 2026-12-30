import { Suspense, lazy, useDeferredValue } from 'react';
import type { ComponentType } from 'react';
import type { NoticeProps } from './NoticeCenter';

const none: ComponentType<NoticeProps> = () => null;
const Part = lazy(() => import('./NoticeCenter').then(m => ({ default: m.NoticeCenter as ComponentType<NoticeProps> }), () => ({ default: none })));

export function NoticeSlot({ ready, list, ...props }: NoticeProps & { ready: boolean }) {
  const slow = useDeferredValue(list);
  return ready ? <Suspense fallback={null}><Part list={slow} {...props} /></Suspense> : null;
}
