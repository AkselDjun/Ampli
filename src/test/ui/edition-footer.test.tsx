import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { SN_CH2_AT } from '../../core/norms';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Project } from '../../core/types';
import { KEY } from '../../store/storage';
import { App } from '../../ui/App';
import { wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 30)); });

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('qa-02 edition under the group list', () => {
  it('names the edition the delivered site is calculated by', async () => {
    wide(true);
    const p: Project = {
      ...newProject({ sample: false, cfg: defaultCfg(), lines: [mkLine('Бойлер', 'power', 8, [['Водонагреватель', 2000, 1]])] }, 'Сданная квартира'),
      created: SN_CH2_AT - 30 * 86400000,
      stage: 4,
      acts: { start: '2026-11-20', end: '2026-12-06', warranty: 12 }
    };
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    vi.setSystemTime(SN_CH2_AT + 10 * 86400000);
    render(<App />);
    await settle();
    const foot = document.querySelector('.lst-foot')?.textContent ?? '';
    expect(foot).toContain('СН 4.04.01-2019');
    expect(document.body.textContent).toContain('Сданная квартира');
    expect(foot).not.toContain('№ 1 и № 2');
  });
});
