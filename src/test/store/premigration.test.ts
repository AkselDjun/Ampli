import { describe, expect, it, vi } from 'vitest';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { BOOT_KEY, PREMIGRATE_KEY, writeProjects } from '../../store/storage';

describe('копия перед первой миграцией', () => {
  it('содержит все старые проекты, а не только открытый', async () => {
    const old = (name: string) => ({ ...newProject({ ...sample(), sample: false }, name), schema: 20 });
    const a = old('Первый');
    const b = old('Второй');
    await writeProjects([a, b], []);
    localStorage.setItem(BOOT_KEY, JSON.stringify({ schema: 20, cur: a.id, order: [a.id, b.id], project: a }));
    vi.resetModules();
    const { loadBoot, readStoredProjects } = await import('../../store/storage');
    loadBoot();
    await readStoredProjects();
    const kept = JSON.parse(localStorage.getItem(PREMIGRATE_KEY) as string) as { list: { name: string }[] };
    expect(kept.list.map(x => x.name).sort()).toEqual(['Второй', 'Первый']);
  });
});
