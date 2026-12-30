import { useEffect, useRef, useState } from 'react';
import { TALK_MAX_S, VoiceError, canTalk, talk, warmVoice, wordsFrom } from './voice';
import type { Talk, VoiceWhy } from './voice';
import { voiceReady } from '../ocrCache';
import { NeedNet } from '../NeedNet';
import { IconMic } from '../Icons';
import { Button } from '../kit';
import '../../styles/part.css';
import '../../styles/partsay.css';

type State = { k: 'idle' | 'ask' | 'on' | 'read' | 'done' } | { k: 'bad'; why: VoiceWhy };

const WHY: Record<VoiceWhy, string> = {
  denied: 'Нет доступа к микрофону. Разрешите его для этого сайта в настройках браузера или напишите фразу.',
  none: 'Микрофон не найден или занят другим приложением. Напишите фразу.',
  quiet: 'Слов не слышно. Поднесите телефон ближе и продиктуйте ещё раз.',
  fail: 'Не получилось распознать запись. Она осталась на этом экране, повторите или напишите фразу.'
};
const clock = (s: number): string => '0:' + String(s).padStart(2, '0');

export function Dictate({ onText }: { onText: (text: string) => void }) {
  const [state, setState] = useState<State>({ k: 'idle' });
  const [sec, setSec] = useState(0);
  const [kept, setKept] = useState(true);
  const live = useRef<Talk | null>(null);
  const last = useRef<Blob | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => {
    let on = true;
    void voiceReady().then(x => { if (on) setKept(x); });
    return () => {
      on = false;
      stop.current?.abort();
      live.current?.stop();
    };
  }, []);
  useEffect(() => {
    if (state.k !== 'on') return;
    const from = Date.now();
    const t = setInterval(() => setSec(Math.min(TALK_MAX_S, Math.floor((Date.now() - from) / 1000))), 250);
    return () => clearInterval(t);
  }, [state.k]);

  const bad = (e: unknown, my: AbortController) => {
    if (!my.signal.aborted) setState({ k: 'bad', why: e instanceof VoiceError ? e.why : 'fail' });
  };
  const read = async (blob: Blob, my: AbortController) => {
    setState({ k: 'read' });
    try {
      const text = await wordsFrom(blob, my.signal);
      if (my.signal.aborted) return;
      last.current = null;
      setKept(true);
      setState({ k: 'done' });
      onText(text);
    } catch (e) {
      bad(e, my);
    }
  };
  const start = async () => {
    const my = new AbortController();
    stop.current = my;
    last.current = null;
    setSec(0);
    setState({ k: 'ask' });
    try {
      const t = await talk();
      if (my.signal.aborted) {
        t.stop();
        return;
      }
      live.current = t;
      setState({ k: 'on' });
      warmVoice();
      const blob = await t.done;
      live.current = null;
      if (my.signal.aborted) return;
      last.current = blob;
      await read(blob, my);
    } catch (e) {
      bad(e, my);
    }
  };
  const cancel = () => {
    stop.current?.abort();
    live.current?.stop();
    live.current = null;
    last.current = null;
    setState({ k: 'idle' });
  };
  const again = () => {
    if (!last.current) return;
    const my = new AbortController();
    stop.current = my;
    void read(last.current, my);
  };

  if (!canTalk()) return null;
  const busy = state.k === 'ask' || state.k === 'read';
  const retry = state.k === 'bad' && state.why === 'fail';
  return (
    <div className="sy-mic">
      <div className="pw-row">
        {state.k === 'on'
          ? <Button variant="primary" onClick={() => live.current?.stop()}>Закончить диктовку</Button>
          : <Button variant="tonal" busy={busy} onClick={() => { if (!busy) void start(); }}><IconMic />{retry ? 'Продиктовать заново' : 'Продиктовать'}</Button>}
        {retry && <Button onClick={again}>Распознать ещё раз</Button>}
        {(state.k === 'on' || state.k === 'read') && <Button variant="ghost" onClick={cancel}>Отменить</Button>}
        {state.k === 'on' && <span className="sy-rec"><i aria-hidden="true" /><b className="num">{clock(sec)}</b> из {clock(TALK_MAX_S)}</span>}
      </div>
      <p role="status" className={state.k === 'bad' ? 'sy-bad' : 'sy-hint'}>
        {state.k === 'on' && 'Слушаю. Говорите обычным голосом, между делами делайте паузу.'}
        {state.k === 'ask' && 'Разрешите доступ к микрофону.'}
        {state.k === 'read' && (kept ? 'Распознаю запись.' : 'Распознаю запись. В первый раз загружается 25 МБ, потом интернет не нужен.')}
        {state.k === 'done' && 'Проверьте слова и числа в поле: распознавание ошибается.'}
        {state.k === 'bad' && WHY[state.why]}
      </p>
      {state.k === 'idle' && <p className="sy-hint">{kept ? '' : 'В первый раз загрузится 25 МБ. '}Звук распознаётся на этом устройстве, никуда не отправляется и не сохраняется.</p>}
      {!kept && <NeedNet>Для первой диктовки нужен интернет. Фразу можно написать.</NeedNet>}
    </div>
  );
}
