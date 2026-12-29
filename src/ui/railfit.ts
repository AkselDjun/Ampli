import { useEffect, useState } from 'react';
import type { Device } from '../core/types';
import { layout } from '../core/calc';

export function fitCols(rl: number, avail: number, cell: number, gap: number): number {
  if (!(avail > 0)) return rl;
  let best = rl;
  for (let n = 1; n <= rl; n++) {
    if (rl % n) continue;
    const c = rl / n;
    best = c;
    if (c * cell + (c - 1) * gap <= avail) return c;
  }
  return best;
}

const flow = (devs: Device[], cols: number): { row: number; col: number }[] => {
  let row = 0;
  let col = 0;
  return devs.map(d => {
    if (col > 0 && col + d.mod > cols) {
      row++;
      col = 0;
    }
    const at = { row, col };
    col += d.mod;
    return at;
  });
};

export function railCells(devs: Device[], cols: number, rl: number, size: number): { gapBefore: number[]; free: number } {
  const slots = cols < rl ? flow(devs, cols) : layout(devs, cols);
  const gapBefore = slots.map((sl, i) => (i > 0 && sl.row > slots[i - 1].row ? sl.row * cols - (slots[i - 1].row * cols + slots[i - 1].col + devs[i - 1].mod) : 0));
  const last = slots[slots.length - 1];
  const used = last ? last.row * cols + last.col + devs[devs.length - 1].mod : 0;
  const free = Math.max(0, Math.max(size, Math.ceil(used / cols) * cols) - used);
  return { gapBefore, free };
}

export function useAvail<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const cs = window.getComputedStyle(el);
      setAvail(el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, avail];
}

export function useFitCols<T extends HTMLElement>(rl: number, cell: number, gap: number): [(el: T | null) => void, number] {
  const [ref, avail] = useAvail<T>();
  return [ref, fitCols(rl, avail, cell, gap)];
}

export interface RailRow {
  chunks: (number | null)[][];
  spare: number;
}

export function railRows(devs: Device[], cols: number, rl: number, size: number): RailRow[] {
  const slots = layout(devs, rl);
  const count = Math.max(1, Math.round(size / rl), slots.length ? slots[slots.length - 1].row + 1 : 0);
  const split = cols < rl;
  return Array.from({ length: count }, (_, r) => {
    const chunks: (number | null)[][] = [];
    let acc = 0;
    let used = 0;
    devs.forEach((d, i) => {
      if (slots[i].row !== r) return;
      if (!chunks.length || acc + d.mod > cols) {
        chunks.push([]);
        acc = 0;
      }
      chunks[chunks.length - 1].push(i);
      acc += d.mod;
      used += d.mod;
    });
    let left = Math.max(0, rl - used);
    if (!chunks.length && !split) {
      chunks.push([]);
      acc = 0;
    }
    if (chunks.length) {
      const room = split ? Math.min(left, Math.max(0, cols - acc)) : left;
      for (let k = 0; k < room; k++) chunks[chunks.length - 1].push(null);
      left -= room;
    }
    return { chunks, spare: left };
  });
}
