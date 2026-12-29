import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Project } from '../core/types';
import type { PrintMode } from '../ui/WorkSheet';
import { useStable } from '../ui/hold';
import { PRINT_FAIL_TEXT, PrintDoc } from '../ui/parts';
import { toastBad } from '../ui/toast';

const READY_MS = 2500;

const drawn = (): boolean => {
  const doc = Array.from(document.querySelectorAll('.printdoc')).find(d => !d.closest('.pdf-src'));
  if (!doc || !doc.childElementCount || doc.querySelector('[data-photo-wait]')) return false;
  return Array.from(doc.querySelectorAll('img')).every(i => i.complete);
};

const waitDoc = async (): Promise<void> => {
  const deadline = Date.now() + READY_MS;
  while (!drawn() && Date.now() < deadline) await new Promise<void>(r => window.setTimeout(r, 50));
};

export interface PrintApi {
  printing: boolean;
  printModes: PrintMode[];
  doPrint: (mode?: PrintMode | PrintMode[]) => void;
}

export function usePrint(p: Project): PrintApi {
  const [printModes, setPrintModes] = useState<PrintMode[]>(['report']);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  const doPrint = useStable((mode: PrintMode | PrintMode[] = 'report') => {
    const modes = Array.isArray(mode) ? mode : [mode];
    setPrintModes(modes);
    setPrinting(true);
    const prev = document.title;
    document.title = 'Ampli — ' + (p.name || 'расчёт');
    const printNow = () => {
      try {
        window.print();
      } catch (e) {
        void e;
        toastBad(PRINT_FAIL_TEXT);
      }
      document.title = prev;
    };
    const go = () => window.setTimeout(() => {
      if (drawn()) printNow();
      else void waitDoc().then(printNow);
    }, 50);
    if (PrintDoc.ready()) go();
    else PrintDoc.preload().then(go, () => {
      document.title = prev;
      setPrinting(false);
      toastBad(PRINT_FAIL_TEXT);
    });
  });

  return { printing, printModes, doPrint };
}
