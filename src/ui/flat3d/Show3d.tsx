import type { Project } from '../../core/types';
import { flatLevels } from '../../core/roomplan';
import type { Action } from '../../store/reducer';
import '../../styles/show3d.css';

export function Show3d({ p, dispatch }: { p: Project; dispatch: (x: Action) => void }) {
  if (!flatLevels(p.plan).length) return null;
  return (
    <label className="v3-on">
      <input type="checkbox" checked={!!p.show3d} onChange={e => dispatch({ t: 'show3d', on: e.target.checked })} />
      <span>Показать заказчику квартиру в 3D</span>
    </label>
  );
}
