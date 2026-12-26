import { describe, expect, it, vi } from 'vitest';
import type { Pattern } from '../../ui/flat3d/textures';
import { SPAN, weave } from '../../ui/flat3d/textures';
import { scaleFor } from '../../ui/flat3d/scene';
import { colorsOf, makePainter } from '../../ui/flat3d/painter';

describe('рисование 3D', () => {
  it('без WebGL рисования нет', () => {
    const cv = document.createElement('canvas');
    vi.spyOn(cv, 'getContext').mockReturnValue(null);
    expect(makePainter(cv, colorsOf(cv))).toBeNull();
  });

  it('цвета берутся из токенов', () => {
    const el = document.createElement('div');
    el.style.setProperty('--v3-oak', '#ff8000');
    document.body.append(el);
    expect(colorsOf(el).oak).toBe('#ff8000');
    expect(colorsOf(el).walnut).toBe('#808080');
    el.remove();
  });

  it('рисунок каждого материала повторяется без шва и не пустой', () => {
    (Object.keys(SPAN) as Pattern[]).forEach(k => {
      const w = weave(k, 64);
      const maps = Object.values(w).filter((v): v is Uint8Array => ArrayBuffer.isView(v));
      expect(maps.length, k).toBeGreaterThan(0);
      expect(maps.some(m => new Set(m).size > 1), k).toBe(true);
      expect(weave(k, 64), k).toEqual(w);
    });
  });

  it('на медленном устройстве чёткость снижается уже за три кадра, на быстром возвращается', () => {
    expect(scaleFor([900, 1200], 1)).toBeNull();
    expect(scaleFor([900, 1200, 800], 1)).toBe(0.5);
    expect(scaleFor([900, 1200, 800], 0.5)).toBe(0.45);
    expect(scaleFor([40, 40, 40], 1)).toBeNull();
    expect(scaleFor(Array<number>(12).fill(40), 1)).toBeCloseTo(0.8);
    expect(scaleFor(Array<number>(12).fill(20), 0.8)).toBe(0.8);
    expect(scaleFor(Array<number>(12).fill(10), 0.8)).toBeCloseTo(0.88);
  });
});
