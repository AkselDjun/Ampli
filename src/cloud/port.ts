import type { AskMessage, CloudAsk, CloudReply, ReplyMessage } from './protocol';
import type { CloudCode } from './rest';

export interface Port {
  ask: (m: CloudAsk) => Promise<CloudReply>;
  close: () => void;
}

const WAIT_MS = 120_000;

export function openPort(): Port {
  const el = document.createElement('iframe');
  el.hidden = true;
  el.tabIndex = -1;
  el.title = 'Синхронизация проектов';
  el.setAttribute('aria-hidden', 'true');
  const loaded = new Promise<void>(done => el.addEventListener('load', () => done(), { once: true }));
  const waiting = new Map<number, (r: CloudReply) => void>();
  let n = 0;
  const onMessage = (e: MessageEvent<ReplyMessage>) => {
    if (e.source !== el.contentWindow || e.origin !== window.location.origin) return;
    waiting.get(e.data.n)?.(e.data);
  };
  window.addEventListener('message', onMessage);
  el.src = new URL('./sync.html', window.location.href).href;
  document.body.append(el);
  const no = (code: CloudCode): CloudReply => ({ ok: false, code });
  return {
    ask: async m => {
      const id = ++n;
      const reply = new Promise<CloudReply>(done => {
        const timer = setTimeout(() => finish(no('offline')), WAIT_MS);
        const finish = (r: CloudReply) => {
          clearTimeout(timer);
          waiting.delete(id);
          done(r);
        };
        waiting.set(id, finish);
      });
      void loaded.then(() => el.contentWindow?.postMessage({ n: id, ask: m } satisfies AskMessage, window.location.origin));
      return reply;
    },
    close: () => {
      window.removeEventListener('message', onMessage);
      [...waiting.values()].forEach(f => f(no('offline')));
      el.remove();
    }
  };
}
