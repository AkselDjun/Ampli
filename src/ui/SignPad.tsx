import { useEffect, useRef, useState } from 'react';
import type { SignRole } from '../core/signs';
import { SIGN_LABEL, SIGN_MAX, isSignImage } from '../core/signs';
import { Sheet } from './common';
import { Button } from './kit';
import { toastBad } from './toast';
import '../styles/client.css';

const OUT_W = 480;
const OUT_H = 160;

const ink = (): string => getComputedStyle(document.documentElement).getPropertyValue('--print-ink').trim() || 'black';

function exportSign(src: HTMLCanvasElement): string | null {
  for (const k of [1, 0.75, 0.5]) {
    const c = document.createElement('canvas');
    c.width = Math.round(OUT_W * k);
    c.height = Math.round(OUT_H * k);
    const g = c.getContext('2d');
    if (!g) return null;
    g.drawImage(src, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/png');
    if (url.length <= SIGN_MAX && isSignImage(url)) return url;
  }
  return null;
}

export function SignPad({ role, open, onSave, onClose }: { role: SignRole; open: boolean; onSave: (img: string) => void; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const c = cv.current;
    if (!open || !c) return;
    const g = c.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 6;
    g.strokeStyle = ink();
  }, [open]);
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = at(e);
    const g = e.currentTarget.getContext('2d');
    if (g) {
      g.beginPath();
      g.arc(last.current.x, last.current.y, 3, 0, Math.PI * 2);
      g.fillStyle = g.strokeStyle;
      g.fill();
    }
    setDrawn(true);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const g = e.currentTarget.getContext('2d');
    const p = at(e);
    if (g) {
      g.beginPath();
      g.moveTo(last.current.x, last.current.y);
      g.lineTo(p.x, p.y);
      g.stroke();
    }
    last.current = p;
  };
  const up = () => { last.current = null; };
  const clear = () => {
    const c = cv.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setDrawn(false);
  };
  const save = () => {
    if (!drawn) {
      toastBad('Подписи ещё нет. Распишитесь в рамке');
      return;
    }
    const c = cv.current;
    const img = c && exportSign(c);
    if (!img) {
      toastBad('Не удалось сохранить подпись. Очистите поле и распишитесь ещё раз.');
      return;
    }
    onSave(img);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={'Подпись: ' + SIGN_LABEL[role].toLowerCase()}
      kind="dialog"
      footer={(
        <>
          <Button variant="ghost" onClick={clear} disabled={!drawn}>Очистить</Button>
          <span className="foot-st" />
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button variant="primary" onClick={save}>Сохранить подпись</Button>
        </>
      )}
    >
      <p className="muted">Распишитесь пальцем или стилусом в рамке.</p>
      <canvas
        ref={cv}
        className="sign-pad"
        width={OUT_W * 2}
        height={OUT_H * 2}
        role="img"
        aria-label="Поле для подписи"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
    </Sheet>
  );
}
