import type { JSX } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { AddKind } from '../core/gensock';
import { GEN_NAME, GEN_SOCKETS, GEN_SOCKET_W } from '../core/gensock';
import { TYPES } from '../core/norms';
import { IconBolt, IconBulb, IconHeat, IconLan, IconPanel, IconPlus, IconRooms, IconSocket } from './Icons';
import { useScrollHide } from './useScrollHide';
import { useMenuKeys, usePopLayer } from './menu';
import { Button } from './kit';

export function AddMenu({ onAdd, onRooms, onFloor, onWeak, onBoard, fab, down }: { onAdd: (t: AddKind) => void; onRooms?: () => void; onBoard?: () => void; onFloor?: () => void; onWeak?: () => void; fab?: boolean; down?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const { listRef, triggerRef, onKeyDown, back } = useMenuKeys(open, () => setOpen(false));
  usePopLayer(open, triggerRef, listRef, { up: !down, end: true });
  const hide = useScrollHide(!!fab);
  const pick = (t: AddKind) => {
    back();
    onAdd(t);
  };
  const extra: [string, string, JSX.Element, () => void][] = [
    ...(onFloor ? [['floor', 'Тёплый пол', <IconHeat key="i" />, onFloor] as [string, string, JSX.Element, () => void]] : []),
    ...(onWeak ? [['weak', 'Слаботочка', <IconLan key="i" />, onWeak] as [string, string, JSX.Element, () => void]] : [])
  ];
  const types: [AddKind, string, string, JSX.Element][] = [
    ['light', TYPES.light.label, 'Светильники, LED-лента · B10, 1,5 мм²', <IconBulb key="i" />],
    ['socket', TYPES.socket.label, 'Под свои приборы · C16, 2,5 мм²', <IconSocket key="i" />],
    ['general', GEN_NAME, GEN_SOCKETS + ' шт. по ' + GEN_SOCKET_W + ' Вт · C16, 2,5 мм², УЗО', <IconSocket key="i" />],
    ['power', TYPES.power.label, 'Плита, бойлер, стиральная машина', <IconBolt key="i" />]
  ];
  return (
    <div className={'addmenu' + (fab ? ' fab' : '') + (down ? ' down' : '') + (hide && !open ? ' hide' : '')} ref={ref} data-tour="add">
      {open && (
        <ul className="am-list" popover="manual" role="menu" aria-label="Добавить в проект" ref={el => { listRef.current = el; }} onKeyDown={onKeyDown}>
          {types.map(([t, label, hint, icon]) => (
            <li key={t} role="none">
              <button type="button" role="menuitem" className={'am-' + t} aria-label={label} onClick={() => pick(t)}>
                <span className="am-ic">{icon}</span>
                <span className="am-tx">{label}<small>{hint}</small></span>
              </button>
            </li>
          ))}
          {onRooms && <li role="none">
            <button type="button" role="menuitem" className="am-rooms" aria-label="Из комнат" onClick={() => { back(); onRooms(); }}>
              <span className="am-ic"><IconRooms /></span>
              <span className="am-tx">Из комнат<small>Отметьте помещения, группы соберутся сами</small></span>
            </button>
          </li>}
          {onBoard && <li role="none">
            <button type="button" role="menuitem" className="am-board" aria-label="Подщиток" onClick={() => { back(); onBoard(); }}>
              <span className="am-ic"><IconPanel /></span>
              <span className="am-tx">Подщиток<small>Баня, гараж, второй этаж: свои группы и вводной</small></span>
            </button>
          </li>}
          {extra.length > 0 && <li role="separator" className="am-sep" />}
          {extra.length > 0 && (
            <li role="none" className="am-pair">
              {extra.map(([k, label, icon, run]) => (
                <button key={k} type="button" role="menuitem" className={'am-' + k} aria-label={label} onClick={() => { back(); run(); }}>
                  <span className="am-ic">{icon}</span>
                  <span className="am-tx">{label}</span>
                </button>
              ))}
            </li>
          )}
        </ul>
      )}
      {fab ? (
        <button className="fab-b" ref={triggerRef} type="button" aria-haspopup="menu" aria-expanded={open} aria-label="Добавить группу" onClick={() => setOpen(v => !v)}>+</button>
      ) : (
        <Button variant="primary" size="sm" className="add-b" ref={triggerRef} aria-haspopup="menu" aria-expanded={open} aria-label="Добавить группу" data-tip="Новая группа" onClick={() => setOpen(v => !v)}><IconPlus /><span className="add-t">Добавить</span></Button>
      )}
    </div>
  );
}
