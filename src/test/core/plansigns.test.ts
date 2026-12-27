import { describe, expect, it } from 'vitest';
import type { PlanPass } from '../../core/planlabels';
import type { Sign } from '../../core/plansigns';
import { signsOf, sizesOf } from '../../core/plansigns';

const rect = (l: number, t: number, w: number, h: number): number[] => [l, t, l + w, t, l + w, t + h, l, t + h];
const ROOMS = [rect(0, 0, 200, 150), rect(210, 0, 160, 150), rect(0, 160, 120, 90)];
const sign = (t: string, x: number, y: number, up = false): Sign => ({ t, x, y, h: 10, up });

describe('масштаб по подписям на плане', () => {
  it('находит масштаб по площадям', () => {
    const got = sizesOf(ROOMS, [sign('12.00', 100, 70), sign('9.60', 290, 70), sign('4.32', 60, 200)], 25);
    expect(got?.mm).toBeCloseTo(20, 1);
    expect(got?.areas).toEqual([12, 9.6, 4.32]);
  });

  it('находит масштаб по размерам стен и привязывает их к сторонам', () => {
    const got = sizesOf(ROOMS, [sign('4000', 100, 12), sign('3000', 12, 70, true), sign('3200', 290, 12), sign('2.40', 60, 170)], 15);
    expect(got?.mm).toBeCloseTo(20, 1);
    expect(got?.sides[0]).toContain(4000);
    expect(got?.sides[0]).toContain(3000);
    expect(got?.sides[2]).toContain(2400);
  });

  it('ошибка чтения одной подписи не меняет масштаб, но видна по площади комнаты', () => {
    const got = sizesOf(ROOMS, [sign('12.00', 100, 70), sign('9.60', 290, 70), sign('7.32', 60, 200)], 25);
    expect(got?.mm).toBeCloseTo(20, 1);
    expect(got?.areas[2]).toBe(7.32);
  });

  it('одной подписи мало: масштаб не придумывается', () => {
    expect(sizesOf(ROOMS, [sign('12.00', 100, 70)], 20)).toBeNull();
    expect(sizesOf(ROOMS, [sign('12.00', 100, 70), sign('5.10', 290, 70)], 20)).toBeNull();
    expect(sizesOf(ROOMS, [], 20)).toBeNull();
  });

  it('размер стены не принимает за площадь, а из двух масштабов берёт близкий к дверям', () => {
    expect(sizesOf(ROOMS, [sign('3.00', 12, 70, true), sign('2.40', 340, 70, true)], 10)).toBeNull();
    const both = [sign('12.00', 100, 70), sign('3.20', 290, 12), sign('2.40', 60, 170)];
    expect(sizesOf(ROOMS, both, 24)?.mm).toBeCloseTo(20, 1);
  });

  it('подпись стены, которая подошла к масштабу, не становится площадью комнаты', () => {
    const got = sizesOf(ROOMS, [sign('12.00', 100, 70), sign('9.60', 290, 70), sign('2.40', 60, 170)], 20);
    expect(got?.mm).toBeCloseTo(20, 1);
    expect(got?.areas[2]).toBeUndefined();
  });

  it('склеивает «2, 83», прочитанное двумя словами', () => {
    const pass: PlanPass = { turn: 0, w: 500, h: 500, lines: [[{ t: '2,', x: 10, y: 10, w: 9, h: 10 }, { t: '83', x: 24, y: 10, w: 12, h: 10 }]] };
    expect(signsOf([pass], (_p, x, y) => [x, y]).map(s => s.t)).toEqual(['2.83']);
  });

  it('масштаб вне разумных пределов не берётся', () => {
    expect(sizesOf(ROOMS, [sign('12.00', 100, 70), sign('9.60', 290, 70)], 200)).toBeNull();
  });

  it('склеивает «1 890» и не повторяет одно число из двух чтений', () => {
    const pass = (turn: 0 | 90): PlanPass => ({ turn, w: 500, h: 500, lines: [[{ t: '1', x: 10, y: 10, w: 5, h: 10 }, { t: '890', x: 18, y: 10, w: 20, h: 10 }, { t: 'кухня', x: 60, y: 10, w: 40, h: 10 }]] });
    const got = signsOf([pass(0), pass(0)], (_p, x, y) => [x, y]);
    expect(got.map(s => s.t)).toEqual(['1890']);
  });
});
