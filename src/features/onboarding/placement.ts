export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export type CardSide = 'top' | 'bottom';

export interface CardPlace {
  side: CardSide;
  left: number;
  edge: number;
  room: number;
  arrow: number;
}

export const GAP = 14;
export const EDGE = 12;
export const SPOT_PAD = 2;
const ARROW_EDGE = 20;

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));

export function spotBox(target: Box | null, view: Size): Box | null {
  if (!target || target.width <= 0 || target.height <= 0) return null;
  const left = clamp(target.left - SPOT_PAD, 4, view.width - 4);
  const top = clamp(target.top - SPOT_PAD, 4, view.height - 4);
  const right = clamp(target.left + target.width + SPOT_PAD, 4, view.width - 4);
  const bottom = clamp(target.top + target.height + SPOT_PAD, 4, view.height - 4);
  if (right - left < 1 || bottom - top < 1) return null;
  return { left, top, width: right - left, height: bottom - top };
}

export function placeCard(spot: Box | null, view: Size, cardWidth: number): CardPlace | null {
  if (!spot) return null;
  const cx = spot.left + spot.width / 2;
  const above = spot.top;
  const below = view.height - spot.top - spot.height;
  const side: CardSide = below >= above ? 'bottom' : 'top';
  const left = clamp(cx - cardWidth / 2, EDGE, view.width - cardWidth - EDGE);
  return {
    side,
    left,
    edge: side === 'bottom' ? spot.top + spot.height + GAP : view.height - spot.top + GAP,
    room: Math.max(0, Math.max(above, below) - GAP - EDGE),
    arrow: clamp(cx - left, ARROW_EDGE, cardWidth - ARROW_EDGE)
  };
}

export type NearSide = CardSide | 'left' | 'right';

export interface NearPlace {
  side: NearSide;
  left: number;
  top: number;
  arrow: number;
}

export const needsRoom = (spot: Box, view: Size, card: Size): boolean => {
  const tall = card.height + GAP + EDGE;
  const wide = card.width + GAP + EDGE;
  return view.height - spot.top - spot.height < tall && spot.top < tall && view.width - spot.left - spot.width < wide && spot.left < wide;
};

export function placeNear(spot: Box | null, view: Size, card: Size): NearPlace | null {
  if (!spot || card.width <= 0) return null;
  const right = spot.left + spot.width;
  const bottom = spot.top + spot.height;
  const cx = spot.left + spot.width / 2;
  const cy = spot.top + spot.height / 2;
  const left = clamp(cx - card.width / 2, EDGE, view.width - card.width - EDGE);
  const top = clamp(cy - card.height / 2, EDGE, view.height - card.height - EDGE);
  const across = clamp(cx - left, ARROW_EDGE, card.width - ARROW_EDGE);
  const along = clamp(cy - top, ARROW_EDGE, card.height - ARROW_EDGE);
  const room = { bottom: view.height - bottom, top: spot.top, right: view.width - right, left: spot.left };
  const tall = card.height + GAP + EDGE;
  const wide = card.width + GAP + EDGE;
  if (room.bottom >= tall) return { side: 'bottom', left, top: bottom + GAP, arrow: across };
  if (room.top >= tall) return { side: 'top', left, top: spot.top - GAP - card.height, arrow: across };
  if (room.right >= wide) return { side: 'right', left: right + GAP, top, arrow: along };
  if (room.left >= wide) return { side: 'left', left: spot.left - GAP - card.width, top, arrow: along };
  const side = room.bottom >= room.top ? 'bottom' : 'top';
  return { side, left, top: side === 'bottom' ? Math.max(EDGE, view.height - card.height - EDGE) : EDGE, arrow: across };
}
