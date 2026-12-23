import type { ReactNode } from 'react';
import type { HistoryItem } from '../core/panelpass';
import { ruDate } from '../core/acts';

export function WorkHistory({ items, act }: { items: HistoryItem[]; act?: (x: HistoryItem) => ReactNode }) {
  return (
    <ol className="pp-log">
      {items.map((x, i) => (
        <li key={x.own ?? x.date + i}>
          <time dateTime={x.date}>{ruDate(x.date)}</time>
          <div>
            <b>{x.title}</b>
            {x.text && <span>{x.text}</span>}
          </div>
          {act?.(x)}
        </li>
      ))}
    </ol>
  );
}
