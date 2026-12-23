import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import printCss from './styles/print.css?url';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';
import { Boundary } from './ui/Boundary';
import { OldLockGate } from './ui/OldLockGate';
import { initPwa, retirePwa } from './ui/pwa';
import { PWA_ENABLED } from './core/flags';
import { initTheme } from './ui/theme';
import { readLocation } from './app/location';
import type { LinkKind } from './app/location';
import { loadCodec } from './ui/linkCodec';
import { installKeyGuard } from './app/keyGuard';
import { installErrorCapture } from './store/errcatch';

installErrorCapture(window);
installKeyGuard(window);
initTheme();

const print = document.createElement('link');
print.rel = 'stylesheet';
print.media = 'print';
print.href = printCss;
document.head.append(print);

const start = (): void => {
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <Boundary>
        <OldLockGate>
          <App />
        </OldLockGate>
      </Boundary>
    </StrictMode>
  );
};

const SELF_LOADING: LinkKind[] = ['approval', 'live', 'pass', 'ask', 'team'];
const bootLink = readLocation().link;
if (bootLink && !SELF_LOADING.includes(bootLink.kind)) void loadCodec().then(start, start);
else start();

if (PWA_ENABLED) initPwa(registerSW);
else void retirePwa();
