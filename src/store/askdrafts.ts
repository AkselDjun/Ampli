import type { Stock } from '../core/asks';
import { STOCKS } from '../core/asks';

export const ASK_DRAFTS_KEY = 'ampli-ask-drafts';

const KEEP = 3;

export interface DraftRow {
  price: string;
  stock: Stock;
  note: string;
}

export interface AskDraft {
  id: string;
  at: number;
  who: string;
  note: string;
  rows: Record<string, DraftRow>;
}

const isRow = (x: Partial<Record<keyof DraftRow, unknown>> | null): x is DraftRow =>
  typeof x?.price === 'string' && typeof x.note === 'string' && STOCKS.some(([id]) => id === x.stock);

const isDraft = (x: Partial<Record<keyof AskDraft, unknown>> | null): x is AskDraft =>
  typeof x?.id === 'string' && typeof x.at === 'number' && typeof x.who === 'string' && typeof x.note === 'string' && !!x.rows && typeof x.rows === 'object' && Object.values(x.rows).every(isRow);

function read(): AskDraft[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(ASK_DRAFTS_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(isDraft) : [];
  } catch (e) {
    void e;
    return [];
  }
}

export const askDraft = (id: string): AskDraft | null => read().find(d => d.id === id) ?? null;

export function saveAskDraft(d: AskDraft): boolean {
  try {
    localStorage.setItem(ASK_DRAFTS_KEY, JSON.stringify([d, ...read().filter(x => x.id !== d.id)].slice(0, KEEP)));
    return true;
  } catch (e) {
    void e;
    return false;
  }
}
