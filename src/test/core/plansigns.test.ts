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

  const read = (...lines: string[][]): string[] => signsOf([{
    turn: 0, w: 900, h: 900,
    lines: lines.map((line, j) => line.map((t, i) => ({ t, x: 10 + i * 40, y: 10 + j * 40, w: 36, h: 10 })))
  }], (_p, x, y) => [x, y]).map(s => (s.by ? s.t + 'x' + s.by : s.t));

  it('читает площадь, к которой прилип знак «м²»', () => {
    expect(read(['16.792'], ['7,392'], ['14.51', 'м2'], ['10.68м²'])).toEqual(['16.79', '7.39', '14.51', '10.68']);
  });

  it('целую площадь берёт только со знаком «м²»', () => {
    const got = signsOf([{ turn: 0, w: 900, h: 900, lines: [[{ t: '24', x: 10, y: 10, w: 20, h: 10 }, { t: 'м2', x: 34, y: 10, w: 20, h: 10 }], [{ t: '24', x: 10, y: 90, w: 20, h: 10 }]] }], (_p, x, y) => [x, y]);
    expect(got.map(s => [s.t, Boolean(s.sq)])).toEqual([['24', true], ['24', false]]);
  });

  it('читает размеры комнаты «2.2 x 2.5 м», даже если точки потерялись', () => {
    expect(read(['2.2', 'x', '2.5', 'м'], ['22х25м'], ['3,2x4,1'], ['3.20х4.15м'], ['3.24.6'])).toEqual(['2.2x2.5', '2.2x2.5', '3.2x4.1', '3.20x4.15', '3.2x4.6']);
  });

  it('читает размер с одним знаком и буквой «м»', () => {
    expect(read(['5,6м'], ['5,6', 'м'])).toEqual(['5.60', '5.60']);
  });

  const pair = (t: string, by: string, x: number, y: number): Sign => ({ ...sign(t, x, y), by });

  it('находит масштаб по размерам комнат «длина на ширину»', () => {
    const got = sizesOf(ROOMS, [pair('4.0', '3.0', 100, 70), pair('3.0', '3.2', 290, 70)], 25);
    expect(got?.mm).toBeCloseTo(20, 0);
    expect(got?.areas).toEqual([undefined, undefined, undefined]);
  });

  it('пара размеров, не похожая на форму комнаты, не голосует', () => {
    expect(sizesOf(ROOMS, [pair('4.0', '1.5', 100, 70), pair('3.0', '3.2', 290, 70)], 20)).toBeNull();
  });

  it('целая площадь со знаком голосует, но точной площадью не считается', () => {
    const got = sizesOf(ROOMS, [{ ...sign('12', 100, 70), sq: true }, sign('9.60', 290, 70)], 25);
    expect(got?.mm).toBeCloseTo(20, 0);
    expect(got?.areas[0]).toBeUndefined();
  });

  it('берёт размерные цепочки снаружи комнат', () => {
    const got = sizesOf(ROOMS, [sign('4000', 100, -40), sign('3200', 290, -40), sign('7400', 185, -70), sign('3000', -40, 75, true), sign('1800', -40, 205, true)], 24);
    expect(got?.mm).toBeCloseTo(20, 1);
  });

  it('число сбоку от плана, которое ничему не соответствует, масштаб не задаёт', () => {
    expect(sizesOf(ROOMS, [sign('4000', 100, -40), sign('1951', 640, 700), sign('2026', 700, 700), sign('220089', 300, -90)], 24)).toBeNull();
  });

  it('число с одним знаком это площадь: масштаб, при котором такие площади не сходятся, проигрывает', () => {
    const rooms = [rect(0, 0, 200, 60), rect(0, 70, 200, 190), rect(210, 0, 200, 240)];
    const got = sizesOf(rooms, [
      sign('1.20', 20, 30), sign('3.79', 20, 160), sign('4.82', 390, 110), sign('4.1', 150, 30), sign('13.0', 100, 160), sign('16.5', 300, 120)
    ], 10);
    expect(got?.mm).toBeCloseTo(18.5, 0);
    expect(got?.areas).toEqual([4.1, 13, 16.5]);
  });
});
