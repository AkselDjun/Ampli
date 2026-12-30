import { useEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import type { DemoKind, Project } from '../core/types';
import { DEMOS } from '../core/project';
import { readStoredProjects } from '../store/storage';
import type { Action, State } from '../store/reducer';
import { demosSeen, isOldSample, loadDemos, markDemos } from '../store/demos';
import { useStable } from '../ui/hold';
import { toastBack, toastBad, toastWhenFree } from '../ui/toast';

const FAILED = 'Не удалось загрузить примеры. Проверьте интернет и попробуйте ещё раз';
const SAVE_WAIT_MS = 1000;
const SAVE_TRIES = 10;
const ids = (list: readonly Project[]): string[] => list.map(p => p.id);

export interface Demos {
  show: (kind: DemoKind) => void;
  renew: () => void;
  drop: () => void;
}

export function useDemos({ state, dispatch, ready, viewOnly }: { state: State; dispatch: Dispatch<Action>; ready: boolean; viewOnly: boolean }): Demos {
  const latest = useRef(state.list);
  useEffect(() => { latest.current = state.list; }, [state.list]);

  const finishFirst = useStable(async () => {
    const have = latest.current;
    if (have.length < DEMOS.length) {
      const add = (await loadDemos()).filter(p => !have.some(q => q.demo === p.demo));
      dispatch({ t: 'demos', add, drop: [] });
    }
    for (let i = 0; i < SAVE_TRIES; i++) {
      await new Promise(r => setTimeout(r, SAVE_WAIT_MS));
      const { projects } = await readStoredProjects();
      if (latest.current.every(p => projects.some(q => q.id === p.id))) {
        markDemos();
        return;
      }
    }
  });

  const swapped = useRef(false);
  useEffect(() => {
    if (!ready || viewOnly || swapped.current || demosSeen()) return;
    swapped.current = true;
    const old = latest.current.filter(isOldSample);
    if (!old.length) {
      if (latest.current.length && latest.current.every(p => p.demo)) void finishFirst().catch(() => { swapped.current = false; });
      else markDemos();
      return;
    }
    void (async () => {
      const { keepOldSamples } = await import('../store/autobackup');
      if (!(await keepOldSamples(old))) return;
      const add = await loadDemos();
      const drop = old.filter(p => latest.current.some(q => q === p));
      if (!drop.length) return;
      dispatch({ t: 'demos', add, drop: ids(drop) });
      markDemos();
      toastWhenFree('Примеры обновлены: дом, квартира и частичный ремонт. Копия прежних лежит в «Проектах», в «Автокопиях»');
    })().catch(() => { swapped.current = false; });
  }, [ready, viewOnly, dispatch, finishFirst]);

  const show = useStable((kind: DemoKind) => {
    const have = latest.current.find(p => p.demo === kind);
    if (have) {
      dispatch({ t: 'openProject', id: have.id });
      return;
    }
    void loadDemos().then(list => {
      const add = list.filter(p => p.demo === kind);
      dispatch({ t: 'demos', add, drop: [], open: add[0]?.id });
      markDemos();
    }, () => toastBad(FAILED));
  });

  const renew = useStable(() => {
    void loadDemos().then(add => {
      const was = latest.current.filter(p => p.demo);
      dispatch({ t: 'demos', add, drop: ids(was) });
      markDemos();
      toastBack(was.length ? 'Примеры созданы заново' : 'Примеры созданы', () => dispatch({ t: 'demos', add: was, drop: ids(add) }));
    }, () => toastBad(FAILED));
  });

  const drop = useStable(() => {
    const was = latest.current.filter(p => p.demo);
    if (!was.length) return;
    dispatch({ t: 'demos', add: [], drop: ids(was) });
    markDemos();
    toastBack('Примеры удалены', () => dispatch({ t: 'demos', add: was, drop: [] }));
  });

  return { show, renew, drop };
}
