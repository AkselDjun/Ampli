import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { newProject } from '../src/core/project';
import type { Project } from '../src/core/types';
import { houseSample, sample } from '../src/test/demo';

interface SeedOptions {
  theme?: 'light' | 'dark' | 'auto';
  size?: 'm' | 'l';
}

export const houseProject = (): Project => ({ ...houseSample(), sample: false, id: 'seed-house', name: 'Дом в Лесном', live: undefined } as Project);

export const openHouse = async (page: Page): Promise<void> => {
  const p = { ...houseSample(), id: 'known-house' };
  await page.addInitScript(v => {
    if (window !== window.top || location.protocol === 'about:' || sessionStorage.getItem('house')) return;
    sessionStorage.setItem('house', '1');
    localStorage.setItem('ampli-v1', v);
  }, JSON.stringify({ cur: p.id, list: [p] }));
  await page.goto('about:blank');
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Проект: Пример: частный дом/ })).toBeVisible();
};

export const flatProject = (name = 'Квартира на Сурганова'): Project => {
  const s = sample();
  return { ...newProject({ ...s, sample: false }, name), id: 'seed-flat', address: 'Минск, ул. Сурганова, 5', client: 'Петрова А. А.' } as Project;
};

export const settled = (page: Page): Promise<void> => page.evaluate(async () => {
  await document.fonts.ready;
  for (let calm = 0; calm < 3;) {
    await new Promise(r => requestAnimationFrame(r));
    calm = document.getAnimations().some(a => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity) ? 0 : calm + 1;
  }
});

export const seed = async (page: Page, list: Project[], o: SeedOptions = {}): Promise<void> => {
  const data: Record<string, string> = {
    'ampli-v1': JSON.stringify({ cur: list[0]?.id, list }),
    'ampli-stats': 'no',
    'ampli-theme': o.theme ?? 'light',
    ...(o.size === 'l' ? { 'ampli-size': 'l' } : {}),
    'ampli-onboarding-v1': 'done',
    ...Object.fromEntries(['walk', 'estimate', 'steps', 'library'].map(k => ['ampli-section-hint-' + k, '1']))
  };
  await page.addInitScript(d => {
    if (window !== window.top || location.protocol === 'about:') return;
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v);
  }, data);
};
