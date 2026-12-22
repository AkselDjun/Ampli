import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './calc.css';
import { isCalcId } from '../core/calcs';
import { CALCS } from './Calcs';
import { StatsSlot } from '../ui/StatsSlot';
import { STATS_ID } from '../ui/statsId';

const id = document.body.dataset.calc;
const root = document.getElementById('calc-app');
if (root && isCalcId(id)) {
  const C = CALCS[id];
  createRoot(root).render(
    <StrictMode>
      <C />
    </StrictMode>
  );
}
if (STATS_ID) {
  const slot = document.createElement('div');
  document.body.append(slot);
  createRoot(slot).render(<StatsSlot page={'calc/' + (id ?? '')} ask />);
}
