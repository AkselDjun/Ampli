import type { TeamBox } from '../../store/teambox';
import { IconBack } from '../Icons';
import { IconButton } from '../kit';
import { TeamState } from './TeamState';

export function TeamHead({ box, name, address, unsent, onHome }: { box: TeamBox; name: string; address?: string; unsent?: boolean; onHome: () => void }) {
  return (
    <div className="tm-head">
      <IconButton label="К списку объектов" tip="К списку объектов" onClick={onHome}><IconBack /></IconButton>
      <div className="tm-head-t">
        <h3 tabIndex={-1}>{name}</h3>
        {address && <p>{address}</p>}
      </div>
      <TeamState box={box} unsent={unsent} />
    </div>
  );
}
