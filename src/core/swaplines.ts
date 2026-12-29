import type { Content, Line, Project } from './types';
import { normPlan } from './planpoints';

const planFor = (p: Project, lines: Line[]): Pick<Project, 'plan'> => {
  const ids = new Set(lines.map(l => l.id));
  const plan = normPlan(p.plan, id => (typeof id === 'string' && ids.has(id) ? id : undefined));
  return plan ? { plan } : {};
};

export function withLines(p: Project, lines: Line[]): Project {
  const { plan, photos, ...rest } = p;
  void plan;
  const left = photos?.filter(x => !x.line || lines.some(l => l.id === x.line));
  return { ...rest, ...(left ? { photos: left } : {}), ...planFor(p, lines), lines };
}

export function startOver(p: Project, { cfg, lines, floor, weak }: Pick<Content, 'cfg' | 'lines' | 'floor' | 'weak'>): Project {
  const { deal, sent, stage, orders, extras, opt, signs, work, walk, checks, call, nudged, rooms, floor: _f, weak: _w, normsOk, show3d, pay, ...rest } = withLines(p, lines);
  void [deal, sent, stage, orders, extras, opt, signs, work, walk, checks, call, nudged, rooms, _f, _w, normsOk, show3d];
  return {
    ...rest,
    ...(pay?.got.length ? { pay: { plan: [], got: pay.got } } : {}),
    cfg,
    ...(p.acts ? { acts: { ...p.acts, start: '', end: '' } } : {}),
    ...(p.proto ? { proto: { ...p.proto, date: '' } } : {}),
    ...(floor ? { floor } : {}),
    ...(weak ? { weak } : {})
  };
}
