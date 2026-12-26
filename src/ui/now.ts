import { useEffect, useState } from 'react';
import { localDay } from '../core/acts';

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer = 0;
    const f = () => setNow(Date.now());
    const day = () => setNow(was => (localDay(was) === localDay(Date.now()) ? was : Date.now()));
    const wait = () => {
      const next = new Date();
      next.setHours(24, 0, 1, 0);
      timer = window.setTimeout(() => { day(); wait(); }, next.getTime() - Date.now());
    };
    wait();
    window.addEventListener('beforeprint', f);
    window.addEventListener('focus', day);
    window.addEventListener('pageshow', day);
    document.addEventListener('visibilitychange', day);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeprint', f);
      window.removeEventListener('focus', day);
      window.removeEventListener('pageshow', day);
      document.removeEventListener('visibilitychange', day);
    };
  }, []);
  return now;
}
