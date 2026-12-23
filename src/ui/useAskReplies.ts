import { useEffect } from 'react';
import type { Project } from '../core/types';
import { openReplies } from '../core/live';
import { unpackQuote } from '../core/priceask';
import { refreshLinks } from '../cloud/live';
import { useLiveLinks } from '../store/livelinks';
import type { Action } from '../store/reducer';
import { toastBad } from './toast';

export function useAskReplies(p: Project, dispatch: (a: Action) => void, on: boolean): void {
  const links = useLiveLinks();
  const { id, asks } = p;
  const any = on && !!asks?.length;

  useEffect(() => {
    if (any) void refreshLinks();
  }, [any]);

  useEffect(() => {
    if (!on || !links) return undefined;
    let live = true;
    for (const ask of asks ?? []) {
      const info = links.find(l => l.id === ask.id);
      if (!info || info.n <= (ask.got ?? 0)) continue;
      void openReplies(ask, info.reply).then(list => {
        if (!live) return;
        const quote = unpackQuote(list.pop() ?? '');
        if (!quote) toastBad('Ответ магазина «' + ask.shop + '» не читается. Попросите отправить цены ещё раз');
        dispatch({ t: 'ask', id, ask: { ...ask, got: info.n, ...(quote ? { quote } : {}) } });
      });
    }
    return () => { live = false; };
  }, [on, links, id, asks, dispatch]);
}
