import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Project } from '../core/types';
import type { PrintMode } from '../ui/WorkSheet';
import { useStable } from '../ui/hold';
import { PRINT_FAIL_TEXT, PrintDoc } from '../ui/parts';
import { toastBad } from '../ui/toast';
import { planImages } from '../core/planpoints';
import { wallPhotos } from '../core/traces';

const waitPhotos = async (n: number): Promise<void> => {
  const deadline = Date.now() + 2500;
  while (Date.now() < deadline) {
    const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.pd-photo img, .wd-img img, .pd-plan img'));
    if (imgs.length >= n && imgs.every(i => i.complete)) return;
    await new Promise<void>(r => window.setTimeout(r, 100));
  }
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
      const n = (modes.includes('proto') ? (p.photos ?? []).length : 0) + (modes.includes('wiring') ? wallPhotos(p.photos).length : 0) + (modes.includes('plan') ? planImages(p).length : 0);
      if (n > 0) waitPhotos(n).then(printNow);
      else printNow();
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
