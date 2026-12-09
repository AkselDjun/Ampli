import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './calc.css';
import { isCalcId } from '../core/calcs';
import { CALCS } from './Calcs';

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
