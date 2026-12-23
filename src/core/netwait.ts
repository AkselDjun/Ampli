import { plural } from './format';
import { whenLabel } from './recent';

export const EDITS_WAIT_MS = 24 * 3_600_000;
export const MARKS_WAIT_MS = 2 * 3_600_000;
export const REMIND_MS = 24 * 3_600_000;

export interface NetWait {
  ok: number;
  told: number;
}

export function waitNote(w: NetWait, now: number, edits: number, marks: boolean): string {
  if (!w.ok || now - w.told < REMIND_MS) return '';
  const idle = now - w.ok;
  const since = 'Связи с аккаунтом не было с ' + (whenLabel(w.ok, now) === 'сегодня' ? new Date(w.ok).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }) : new Date(w.ok).toLocaleDateString('ru', { day: 'numeric', month: 'long' }));
  if (marks && idle >= MARKS_WAIT_MS) return since + '. Подключитесь к интернету, чтобы руководитель увидел ваши отметки';
  if (edits > 0 && idle >= EDITS_WAIT_MS) return since + '. Подключитесь к интернету: правки в ' + edits + ' ' + plural(edits, ['проекте', 'проектах', 'проектах']) + ' есть только на этом устройстве';
  return '';
}
