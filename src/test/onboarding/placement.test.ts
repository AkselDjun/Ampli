import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { EDGE, GAP, SPOT_PAD, needsRoom, placeCard, placeNear, spotBox } from '../../features/onboarding/placement';
import type { Box, Size } from '../../features/onboarding/placement';

const desk: Size = { width: 1366, height: 860 };
const phone: Size = { width: 412, height: 839 };

describe('spotlight box', () => {
  it('pads the target and keeps it on screen', () => {
    expect(spotBox({ left: 100, top: 100, width: 50, height: 20 }, desk)).toEqual({ left: 100 - SPOT_PAD, top: 100 - SPOT_PAD, width: 50 + SPOT_PAD * 2, height: 20 + SPOT_PAD * 2 });
    expect(spotBox({ left: -40, top: -10, width: 2000, height: 2000 }, desk)).toEqual({ left: 4, top: 4, width: desk.width - 8, height: desk.height - 8 });
  });

  it('hides the spotlight when there is nothing to show', () => {
    expect(spotBox(null, desk)).toBeNull();
    expect(spotBox({ left: 10, top: 10, width: 0, height: 20 }, desk)).toBeNull();
    expect(spotBox({ left: 10, top: 10, width: 20, height: 0 }, desk)).toBeNull();
    expect(spotBox({ left: 5000, top: 10, width: 20, height: 20 }, desk)).toBeNull();
  });
});

describe('card placement', () => {
  it('leaves the card in the centre without a target', () => {
    expect(placeCard(null, desk, 384)).toBeNull();
  });

  it('puts the card under a tab in the header', () => {
    expect(placeCard({ left: 520, top: 4, width: 100, height: 52 }, desk, 384)).toEqual({ side: 'bottom', left: 378, edge: 56 + GAP, room: 860 - 56 - GAP - EDGE, arrow: 192 });
  });

  it('puts the card above a tab at the bottom of a phone', () => {
    expect(placeCard({ left: 0, top: 780, width: 82, height: 55 }, phone, 388)).toEqual({ side: 'top', left: EDGE, edge: 839 - 780 + GAP, room: 780 - GAP - EDGE, arrow: 29 });
  });

  it('keeps the card inside the screen and off the target', () => {
    const view = fc.record({ width: fc.integer({ min: 320, max: 2560 }), height: fc.integer({ min: 320, max: 1440 }) });
    const pct = fc.integer({ min: 0, max: 90 });
    fc.assert(fc.property(view, pct, pct, (v, x, y) => {
      const spot: Box = { left: v.width * x / 100, top: v.height * y / 100, width: v.width / 10, height: v.height / 10 };
      const width = Math.min(384, v.width - EDGE * 2);
      const p = placeCard(spot, v, width);
      if (!p) throw new Error('no place');
      expect(p.left).toBeGreaterThanOrEqual(EDGE);
      expect(p.left + width).toBeLessThanOrEqual(v.width - EDGE + 0.001);
      expect(p.edge + p.room).toBeLessThanOrEqual(v.height - EDGE + 0.001);
      expect(p.edge).toBeGreaterThanOrEqual((p.side === 'bottom' ? spot.top + spot.height : v.height - spot.top) + GAP - 0.001);
      expect(p.arrow).toBeGreaterThanOrEqual(20);
      expect(p.arrow).toBeLessThanOrEqual(width - 20);
    }), { numRuns: 300 });
  });
});

describe('hint next to a button', () => {
  const card: Size = { width: 340, height: 190 };

  it('waits for a target and a measured card', () => {
    expect(placeNear(null, desk, card)).toBeNull();
    expect(placeNear({ left: 10, top: 10, width: 40, height: 40 }, desk, { width: 0, height: 0 })).toBeNull();
  });

  it.each([
    ['bottom', { left: 500, top: 100, width: 100, height: 40 }, desk],
    ['top', { left: 500, top: 780, width: 100, height: 40 }, desk],
    ['right', { left: 20, top: 160, width: 100, height: 60 }, { width: 844, height: 390 }],
    ['left', { left: 700, top: 160, width: 100, height: 60 }, { width: 844, height: 390 }]
  ] as const)('stands on the %s when there is room', (side, spot, view) => {
    expect(placeNear(spot, view, card)?.side).toBe(side);
  });

  it('asks to move the target only when the card fits on no side', () => {
    const low: Size = { width: 844, height: 390 };
    expect(needsRoom({ left: 31, top: 194, width: 782, height: 48 }, low, card)).toBe(true);
    expect(needsRoom({ left: 31, top: 72, width: 782, height: 48 }, low, card)).toBe(false);
    expect(needsRoom({ left: 20, top: 160, width: 100, height: 60 }, low, card)).toBe(false);
  });

  it('never leaves the screen and covers the target only when no side has room', () => {
    const view = fc.record({ width: fc.integer({ min: 370, max: 2560 }), height: fc.integer({ min: 320, max: 1440 }) });
    const pct = fc.integer({ min: 0, max: 90 });
    fc.assert(fc.property(view, pct, pct, (v, x, y) => {
      const s: Box = { left: v.width * x / 100, top: v.height * y / 100, width: v.width / 10, height: v.height / 10 };
      const p = placeNear(s, v, card);
      if (!p) throw new Error('no place');
      expect(p.left).toBeGreaterThanOrEqual(EDGE - 0.001);
      expect(p.top).toBeGreaterThanOrEqual(EDGE - 0.001);
      expect(p.left + card.width).toBeLessThanOrEqual(v.width - EDGE + 0.001);
      expect(p.top + card.height).toBeLessThanOrEqual(v.height - EDGE + 0.001);
      const tall = Math.max(s.top, v.height - s.top - s.height) >= card.height + GAP + EDGE;
      const apart = p.top >= s.top + s.height || p.top + card.height <= s.top || p.left >= s.left + s.width || p.left + card.width <= s.left;
      if (tall) expect(apart).toBe(true);
    }), { numRuns: 300 });
  });
});
