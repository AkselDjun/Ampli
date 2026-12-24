import { describe, expect, it, vi } from 'vitest';
import type { FlatMesh, Paint } from '../../core/flatmesh';
import { PAINTS, STRIDE } from '../../core/flatmesh';
import { orbitCam, project } from '../../core/flatcam';
import { colorsOf, makePainter, matrixOf, rgbOf } from '../../ui/flat3d/painter';

const colors = Object.fromEntries([...PAINTS, 'sky'].map(k => [k, '#336699'])) as Record<Paint | 'sky', string>;
const part = (n: number) => ({ data: new Float32Array(n * STRIDE), n });
const mesh = (): FlatMesh => ({ body: part(3), walls: part(6), tops: part(9), glass: part(12), things: part(15), wires: part(18), shades: part(0) });

function screenOf(linked = true) {
  const calls: Record<string, unknown[][]> = {};
  const gl = new Proxy({} as Record<string, unknown>, {
    get: (_t, k: string) => /^[A-Z_0-9]+$/.test(k) ? k : k.startsWith('drawingBuffer') ? 100 : (...a: unknown[]) => {
      (calls[k] ??= []).push(a);
      return k === 'getProgramParameter' ? linked : {};
    }
  });
  const cv = document.createElement('canvas');
  vi.spyOn(cv, 'getContext').mockReturnValue(gl as never);
  return { cv, calls, drawn: () => (calls.drawArrays ?? []).splice(0).map(a => a[2]) };
}

const cam = orbitCam({ to: [0, 1, 0], yaw: 0.4, pitch: -0.9, dist: 9 });

describe('рисование 3D', () => {
  it('сверху видны торцы стен, внутри нет, сквозь стены они рисуются последними', () => {
    const s = screenOf();
    const p = makePainter(s.cv, colors)!;
    p.load(mesh());
    const look = { through: false, inside: false, active: -1, cable: true };
    p.draw(cam, 400, 300, look);
    expect(s.drawn()).toEqual([3, 6, 9, 15, 18, 12]);
    p.draw(cam, 400, 300, { ...look, inside: true, cable: false });
    expect(s.drawn()).toEqual([3, 6, 15, 12]);
    p.draw(cam, 400, 300, { ...look, through: true });
    expect(s.drawn()).toEqual([3, 9, 15, 18, 6, 12]);
  });

  it('новый план заменяет старый в видеопамяти, закрытие освобождает всё', () => {
    const s = screenOf();
    const p = makePainter(s.cv, colors)!;
    p.load(mesh());
    p.load(mesh());
    p.free();
    expect(s.calls.createBuffer).toHaveLength(14);
    expect(s.calls.deleteBuffer).toHaveLength(14);
    expect(s.calls.deleteVertexArray).toHaveLength(14);
    expect(s.calls.deleteProgram).toHaveLength(1);
  });

  it('без WebGL или с непринятой программой рисования нет', () => {
    const cv = document.createElement('canvas');
    vi.spyOn(cv, 'getContext').mockReturnValue(null);
    expect(makePainter(cv, colors)).toBeNull();
    expect(makePainter(screenOf(false).cv, colors)).toBeNull();
  });

  it('матрица кадра ставит точку туда же, где её ищет нажатие', () => {
    const m = matrixOf(cam, 1.5);
    const p = [1.2, 0.4, -0.7] as [number, number, number];
    const at = [0, 1, 2, 3].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
    const [x, y, z] = project(cam, 1.5, p);
    expect(at[0] / at[3]).toBeCloseTo(x, 4);
    expect(at[1] / at[3]).toBeCloseTo(y, 4);
    expect(at[3]).toBeCloseTo(z, 4);
  });

  it('цвета берутся из токенов', () => {
    const el = document.createElement('div');
    el.style.setProperty('--v3-wall', '#ff8000');
    document.body.append(el);
    expect(rgbOf(colorsOf(el).wall)).toEqual([1, 128 / 255, 0]);
    expect(rgbOf('')).toEqual([128 / 255, 128 / 255, 128 / 255]);
    el.remove();
  });
});
