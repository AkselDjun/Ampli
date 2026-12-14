export type Walls = 'gas' | 'brick' | 'concrete' | 'gkl';

export interface WallDef {
  id: Walls;
  name: string;
  k: number;
}

export const WALLS: readonly WallDef[] = [
  { id: 'gas', name: 'Газобетон, пеноблок', k: 0.8 },
  { id: 'brick', name: 'Кирпич', k: 1 },
  { id: 'concrete', name: 'Бетон, монолит', k: 1.5 },
  { id: 'gkl', name: 'Гипсокартон', k: 0.5 }
];

export const isWalls = (v: unknown): v is Walls => WALLS.some(w => w.id === v);

export const wallOf = (id: Walls): WallDef => WALLS.find(w => w.id === id) ?? WALLS[1];

export const wallK = (id: Walls): number => wallOf(id).k;
