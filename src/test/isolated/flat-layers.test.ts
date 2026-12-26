import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Camera, Group, Material, Mesh, Scene } from 'three';
import type { Cam } from '../../core/flatcam';
import type { Layer, Paint, Piece } from '../../core/flatpen';
import { LAYERS, STRIDE } from '../../core/flatpen';
import type { Look } from '../../ui/flat3d/painter';
import { colorsOf, makePainter } from '../../ui/flat3d/painter';

const seen = vi.hoisted(() => ({ render: vi.fn(), dispose: vi.fn(), shadow: { enabled: false, type: 0, autoUpdate: true, needsUpdate: false } }));
vi.mock('three', async load => {
  const own = await load<typeof import('three')>();
  return {
    ...own,
    WebGLRenderer: class {
      capabilities = { getMaxAnisotropy: () => 4 };
      shadowMap = seen.shadow;
      setPixelRatio() {}
      setSize() {}
      render(...a: unknown[]) { seen.render(...a, seen.shadow.needsUpdate); }
      dispose() { seen.dispose(); }
    },
    PMREMGenerator: class {
      fromScene() { return { texture: new own.Texture() }; }
      dispose() {}
    }
  };
});

const piece = (layer: Layer, paint: Paint = 'white'): Piece => ({ layer, paint, data: new Float32Array(STRIDE * 3), n: 3 });
const cam: Cam = { eye: [0, 10, 5], yaw: 0, pitch: -1, fov: 0.8 };
const look: Look = { through: false, view: 'doll', active: -1, cable: true, time: 'day' };

const start = () => {
  const cv = document.createElement('canvas');
  vi.spyOn(cv, 'getContext').mockReturnValue({} as never);
  const p = makePainter(cv, colorsOf(cv))!;
  p.load([...LAYERS.map(l => piece(l)), piece('floor', 'oak'), piece('mark', 'socket'), piece('item', 'lamp'), piece('glass', 'glass')], 10, 90);
  return p;
};
const meshes = (): Mesh[] => {
  const [scene] = seen.render.mock.lastCall as [Scene, Camera, boolean];
  return scene.children.filter((g): g is Group => g.type === 'Group').flatMap(g => g.children as Mesh[]);
};
const shown = (): Set<string> => new Set(meshes().filter(m => m.visible).map(m => m.userData.layer as string));
const wall = (): Material => meshes().find(m => m.userData.layer === 'wall')!.material as Material;
const shaded = (): boolean => (seen.render.mock.lastCall as [Scene, Camera, boolean])[2];

describe('слои рисунка 3D', () => {
  beforeEach(() => { seen.render.mockClear(); seen.dispose.mockClear(); });

  it('потолок виден только на прогулке, срез стен только сверху', () => {
    const p = start();
    p.draw(cam, 800, 600, look);
    expect(shown().has('ceil')).toBe(false);
    expect(shown().has('cut')).toBe(false);
    expect(shown().has('join')).toBe(true);
    p.draw(cam, 800, 600, { ...look, view: 'top' });
    expect(shown().has('cut')).toBe(true);
    expect(wall().clippingPlanes).toHaveLength(1);
    p.draw(cam, 800, 600, { ...look, view: 'walk' });
    expect(shown().has('ceil')).toBe(true);
    expect(shown().has('cut')).toBe(false);
    expect(wall().clippingPlanes).toBeNull();
  });

  it('кабель прячется вместе с метками групп, остальные точки остаются', () => {
    const p = start();
    p.draw(cam, 800, 600, { ...look, cable: false });
    expect(shown().has('wire')).toBe(false);
    expect(meshes().filter(m => m.userData.layer === 'mark').map(m => m.visible)).toEqual([true, false]);
    p.draw(cam, 800, 600, look);
    expect(shown().has('wire')).toBe(true);
  });

  it('«Сквозь стены» делает стены прозрачными и возвращает обратно', () => {
    const p = start();
    p.draw(cam, 800, 600, { ...look, through: true });
    expect(wall().transparent).toBe(true);
    expect(wall().opacity).toBeLessThan(0.5);
    expect(shown().has('cap')).toBe(false);
    p.draw(cam, 800, 600, look);
    expect(wall().opacity).toBe(1);
  });

  it('тени пересчитываются, только когда что-то изменилось', () => {
    const p = start();
    p.draw(cam, 800, 600, look);
    expect(shaded()).toBe(true);
    p.draw({ ...cam, yaw: 1 }, 800, 600, look);
    expect(shaded()).toBe(false);
    p.draw(cam, 800, 600, { ...look, time: 'evening' });
    expect(shaded()).toBe(true);
    p.hold([piece('item', 'fabric')]);
    p.place({ x: 1, z: 2, a: 0 });
    p.draw(cam, 800, 600, { ...look, time: 'evening' });
    expect(shaded()).toBe(true);
    const n = meshes().length;
    p.hold(null);
    p.dress([]);
    p.draw(cam, 800, 600, { ...look, view: 'walk', time: 'morning' });
    expect(meshes()).toHaveLength(n - 1);
    p.ease(true);
    p.draw(cam, 800, 600, { ...look, view: 'walk', time: 'morning' });
    expect(shaded()).toBe(true);
  });

  it('после закрытия видеопамять освобождается', () => {
    const p = start();
    p.draw(cam, 800, 600, look);
    p.free();
    expect(seen.dispose).toHaveBeenCalledTimes(1);
  });
});
