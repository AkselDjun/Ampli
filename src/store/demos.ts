import type { Project } from '../core/types';

export const DEMOS_KEY = 'ampli-demos';

let made: () => Project[] = () => [];

export const setBootDemos = (f: () => Project[]): void => { made = f; };
export const bootDemos = (): Project[] => made();

export const isOldSample = (p: Project): boolean => p.sample && !p.demo && p.lines.length > 0;

export function demosSeen(): boolean {
  try {
    return localStorage.getItem(DEMOS_KEY) !== null;
  } catch (e) {
    void e;
    return true;
  }
}

export function markDemos(): void {
  try {
    localStorage.setItem(DEMOS_KEY, '1');
  } catch (e) {
    void e;
  }
}

export async function loadDemos(now = Date.now()): Promise<Project[]> {
  const [{ examples }, { putExamplePhotos }] = await Promise.all([import('../core/examples'), import('./demophotos')]);
  const list = examples(now);
  await putExamplePhotos().catch(() => undefined);
  return list;
}
