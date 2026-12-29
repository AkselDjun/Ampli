import { useRef } from 'react';
import type { Project } from '../../core/types';
import type { Part } from '../../core/partdata';
import type { Action } from '../../store/reducer';
import { currentToast, dismissToast, toastBack } from '../toast';
import { useStable } from '../hold';

export type EditPart = (fn: (p: Part) => Part, said?: string) => void;

export function usePart(p: Project, dispatch: (a: Action) => void): EditPart {
  const back = useRef<number | undefined>(undefined);
  return useStable((fn: (x: Part) => Part, said?: string) => {
    const was = p.part;
    if (!was) return;
    const run = (f: (x: Part) => Part) => dispatch({ t: 'edit', id: p.id, run: q => {
      if (!q.part) return q;
      const next = f(q.part);
      return next === q.part ? q : { ...q, part: next };
    } });
    run(fn);
    if (back.current !== undefined) dismissToast(back.current);
    back.current = undefined;
    if (!said) return;
    toastBack(said, () => run(() => was));
    back.current = currentToast()?.id;
  });
}
