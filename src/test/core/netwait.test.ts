import { describe, expect, it } from 'vitest';
import { EDITS_WAIT_MS, MARKS_WAIT_MS, REMIND_MS, waitNote } from '../../core/netwait';

const NOW = new Date(2026, 11, 23, 18, 0).getTime();

describe('reminder to go online', () => {
  it('stays silent while nothing waits, the break is short or no sync has happened yet', () => {
    expect(waitNote({ ok: NOW - 5 * EDITS_WAIT_MS, told: 0 }, NOW, 0, false)).toBe('');
    expect(waitNote({ ok: NOW - EDITS_WAIT_MS + 1, told: 0 }, NOW, 3, false)).toBe('');
    expect(waitNote({ ok: NOW - MARKS_WAIT_MS + 1, told: 0 }, NOW, 0, true)).toBe('');
    expect(waitNote({ ok: 0, told: 0 }, NOW, 3, true)).toBe('');
  });
  it('names the day of the last sync and the number of projects after a day', () => {
    const w = { ok: NOW - 2 * EDITS_WAIT_MS, told: 0 };
    expect(waitNote(w, NOW, 3, false)).toBe('Связи с аккаунтом не было с 21 декабря. Подключитесь к интернету: правки в 3 проектах есть только на этом устройстве');
    expect(waitNote(w, NOW, 1, false)).toContain('правки в 1 проекте');
  });
  it('asks sooner when the crew leader waits for marks', () => {
    expect(waitNote({ ok: NOW - MARKS_WAIT_MS, told: 0 }, NOW, 0, true)).toBe('Связи с аккаунтом не было с 16:00. Подключитесь к интернету, чтобы руководитель увидел ваши отметки');
  });
  it('repeats once a day at most', () => {
    const ok = NOW - 5 * EDITS_WAIT_MS;
    expect(waitNote({ ok, told: NOW - REMIND_MS + 1 }, NOW, 1, true)).toBe('');
    expect(waitNote({ ok, told: NOW - REMIND_MS }, NOW, 1, true)).not.toBe('');
  });
});
