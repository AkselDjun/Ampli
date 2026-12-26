import type { FloorKind, WallKind } from './planpoints';
import type { RoomKind } from './roomkinds';
import { kindOf } from './roomkinds';

const TILED: readonly RoomKind[] = ['bath', 'toilet', 'wc', 'laundry', 'boiler', 'sauna', 'pool'];
const HARD: readonly RoomKind[] = ['balcony', 'terrace', 'garage', 'workshop', 'stairs'];

export function floorOf(name: string): FloorKind {
  const k = kindOf(name);
  return TILED.includes(k) || k === 'kitchen' ? 'tile' : HARD.includes(k) ? 'slate' : 'oak';
}

export function wallOf(name: string): WallKind {
  const k = kindOf(name);
  return TILED.includes(k) ? 'tiles' : k === 'bedroom' ? 'sage' : k === 'child' ? 'blue' : k === 'living' || k === 'kl' ? 'cream' : 'white';
}

export const FLOOR_NAME: Record<FloorKind, string> = { oak: 'Дуб', walnut: 'Орех', ash: 'Ясень', tile: 'Плитка', slate: 'Тёмный камень', marble: 'Мрамор' };
export const WALL_NAME: Record<WallKind, string> = { white: 'Белая краска', cream: 'Кремовая краска', grey: 'Серая краска', sage: 'Шалфей', blue: 'Голубая краска', tiles: 'Плитка' };
