import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '../../core/types';
import type { TeamRole } from '../../core/team';
import type { RawMark } from '../../core/teamwork';
import type { Action } from '../../store/reducer';
import type { CrewObject } from '../../store/teambox';
import { mayMark, teamMark } from '../../core/teamwork';
import { readCopy } from '../../cloud/teamsync';
import { editObject } from '../../store/teambox';
import { reducer } from '../../store/reducer';
import { applyMarks, crewView, diffMarks } from '../../store/teammarks';
import { toastBad } from '../toast';

type Marks = Record<string, RawMark>;

export const SAVE_MS = 400;

const by = (marks: Marks, me: string) => Object.fromEntries(Object.entries(marks).map(([k, m]) => [k, { ...m, by: me }]));

export interface CrewWork {
  p: Project | null;
  waiting: boolean;
  dispatch: (x: Action) => void;
  mark: (key: string, v: string) => void;
}

export function useCrewObject(o: CrewObject, uid: string, role: TeamRole): CrewWork {
  const { lead, id, data, marks, mine } = o;
  const copy = useMemo(() => readCopy(data), [data]);
  const base = useMemo(() => copy && crewView(copy, { marks, mine }, uid), [copy, marks, mine, uid]);
  const [draft, setDraft] = useState<Marks>({});
  const p = useMemo(() => base && applyMarks(base, by(draft, uid)), [base, draft, uid]);
  const latest = useRef(p);
  const rest = useRef<Marks>({});
  const timer = useRef<number | undefined>(undefined);
  useLayoutEffect(() => { latest.current = p; }, [p]);

  const save = useRef(() => {});
  useLayoutEffect(() => {
    save.current = () => {
      window.clearTimeout(timer.current);
      const now = rest.current;
      if (!Object.keys(now).length) return;
      rest.current = {};
      void editObject(uid, lead, id, x => x && { ...x, mine: { ...x.mine, ...now } }).catch(() => {
        rest.current = { ...now, ...rest.current };
        toastBad('Отметка не сохранилась на устройстве. Проверьте, есть ли свободное место, и отметьте ещё раз');
      });
    };
  }, [uid, lead, id]);

  useEffect(() => {
    const flush = () => save.current();
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', hide);
      flush();
    };
  }, [uid, lead, id]);

  const put = (fresh: Marks) => {
    const own = Object.fromEntries(Object.entries(fresh).filter(([k]) => mayMark(role, k)));
    if (!latest.current || !Object.keys(own).length) return;
    latest.current = applyMarks(latest.current, by(own, uid));
    rest.current = { ...rest.current, ...own };
    setDraft(d => ({ ...d, ...own }));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save.current(), SAVE_MS);
  };

  return {
    p,
    waiting: Object.keys(mine).length > 0,
    dispatch: x => {
      const was = latest.current;
      if (was) put(diffMarks(was, reducer({ list: [was], cur: was.id, sel: '' }, x).list[0], Date.now()));
    },
    mark: (key, v) => put({ [key]: teamMark(v, latest.current?.team?.marks?.[key], Date.now()) })
  };
}
