import { describe, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { AUTO_GAP, AUTO_KEEP, autoDay, autoDue, autoFileName, autoPrune, isAutoFile } from '../../core/autobackup';
import { sampleProject } from '../demo';

const now = new Date(2026, 11, 18, 15, 30).getTime();
const project = (updated: number) => ({ ...newProject(blank(), 'Объект'), created: updated, updated });

describe('automatic backup schedule', () => {
  it('names a copy by the local calendar day', () => {
    expect(autoDay(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    expect(autoFileName('2026-01-05')).toBe('ampli-autobackup-2026-01-05.json');
  });

  it('recognises only its own files in a folder', () => {
    expect(isAutoFile('ampli-autobackup-2026-01-05.json')).toBe(true);
    expect(isAutoFile('ampli-backup-2026-01-05.json')).toBe(false);
    expect(isAutoFile('ampli-autobackup-latest.json')).toBe(false);
  });

  it('does nothing without own projects', () => {
    expect(autoDue([sampleProject()], 0, now)).toBe(false);
    expect(autoDue([], 0, now)).toBe(false);
  });

  it('makes the first copy right away', () => {
    expect(autoDue([project(now - 5000)], 0, now)).toBe(true);
  });

  it('copies again only after changes and not more often than the gap', () => {
    const last = now - AUTO_GAP;
    expect(autoDue([project(last - 1)], last, now)).toBe(false);
    expect(autoDue([project(last + 1)], last, now)).toBe(true);
    expect(autoDue([project(now - 1)], now - AUTO_GAP + 1, now)).toBe(false);
  });

  it('keeps the newest days and drops the rest', () => {
    const days = ['2026-12-10', '2026-12-18', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
    expect(AUTO_KEEP).toBe(7);
    expect(autoPrune(days)).toEqual(['2026-12-11', '2026-12-10']);
    expect(autoPrune(days.slice(0, 3))).toEqual([]);
    expect(autoPrune(days, 2)).toHaveLength(7);
  });
});
