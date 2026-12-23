import { describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { SN_CH2_AT } from '../../core/norms';
import { KEY } from '../../store/storage';
import { click, dlg, openProjects, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 30)); });

describe('new edition of the norms on the projects page', () => {
  it('names the affected groups and forgets the project once it is acknowledged', async () => {
    wide(true);
    const p = {
      ...newProject({ sample: false, cfg: defaultCfg(), lines: [mkLine('Кухня', 'socket', 12, [['Чайник', 2000, 1]]), mkLine('Бойлер', 'power', 8, [['Водонагреватель', 2000, 1]])] }, 'Квартира'),
      created: SN_CH2_AT - 86400000
    };
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    vi.setSystemTime(SN_CH2_AT + 86400000);
    render(<App />);
    await settle();
    openProjects();
    await settle();
    const d = dlg('Проекты');
    const box = d.querySelector('.pjh-norms') as HTMLElement;
    expect(box.textContent).toContain('С 07.12.2026 действует изменение № 2 к СН 4.04.01-2019, п. 14.4.');
    expect(Array.from(box.querySelectorAll('li')).map(x => x.textContent)).toEqual(['02Бойлер']);
    expect(d.querySelector('.pjh-chips')?.textContent).toContain('Новая редакция норм 1');
    click(box, 'Отметить как учтённое');
    await settle();
    expect(d.querySelector('.pjh-norms')).toBeNull();
    expect(d.querySelector('.pjh-chips')?.textContent).not.toContain('Новая редакция норм');
  });
});
