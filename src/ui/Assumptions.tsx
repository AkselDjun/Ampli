import { devSummary } from '../core/devset';
import { boardName, docNo, hasBoards, lineNos } from '../core/boards';
import type { Project } from '../core/types';
import type { Assumption, Basis } from '../core/assumptions';
import { BASIS_LABEL, assumptions } from '../core/assumptions';
import { cfgN, lineRcd } from '../core/calc';
import { deliveredAt } from '../core/stage';
import { isEvLine } from '../core/ev';
import { hasSocketLoad } from '../core/gensock';
import { DataTable } from './kit';

export function assumptionsOf(p: Project): Assumption[] {
  const cfg = cfgN(p.cfg, deliveredAt(p));
  const uzo = p.lines.reduce((all, l) => ({ ...all, ...Object.fromEntries(Object.entries(l.feed?.uzoSet ?? {}).map(([z, u]) => [boardName(l) + ', ' + z, u])) }), cfg.uzoSet ?? {});
  const drawn = p.lines.filter(l => l.byPlan).length;
  return assumptions(cfg, { ...(drawn ? { plan: { n: drawn, floor: p.plan?.way === 'floor' } } : {}), ev: p.lines.some(isEvLine), sock: hasSocketLoad(p.lines), uzo: p.lines.some(l => lineRcd(l, cfg)), dev: devSummary(p.lines, uzo, lineNos(p.lines).map(docNo)), sub: hasBoards(p.lines), typ: p.lines.filter(l => l.lenTyp && l.apps.length > 0).length });
}

export function Assumptions({ list, only }: { list: Assumption[]; only?: Basis | null }) {
  return (
    <DataTable label="Допущения и источники" className="assum" head={<><th>Параметр</th><th>Значение</th><th>Основание</th></>}>
      {list.filter(a => !only || a.basis === only).map(a => (
        <tr key={a.name}>
          <td className="c-t">{a.name}</td>
          <td className="c-m as-v">{a.value}</td>
          <td className="c-m as-b"><span className={'basis ' + a.basis}>{BASIS_LABEL[a.basis]}</span> {a.source}</td>
        </tr>
      ))}
    </DataTable>
  );
}
