import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { normProject } from '../../core/project';
import type { Project } from '../../core/types';

describe('чужой файл с невозможной площадью тёплого пола', () => {
  it('не роняет расчёт: площадь ограничена, как при вводе', () => {
    const p = normProject({ cfg: {}, lines: [], floor: [{ name: 'Ванная', use: 'bath', sys: 'cable', area: 1e308, wpm: 150 }] }) as Project;
    expect(() => calcAll(p.lines, p.cfg, p)).not.toThrow();
    expect(Number(p.floor?.[0].area)).toBeLessThanOrEqual(200);
  });
});
