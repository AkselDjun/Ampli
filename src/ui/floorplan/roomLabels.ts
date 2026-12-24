import type { PlanPass } from '../../core/planlabels';
import { roomNames } from '../../core/planlabels';
import { insideRoom } from '../../core/roomplan';
import { getPhoto } from '../../store/photos';
import type { RoomReader } from '../planOcr';
import { openReader } from '../planOcr';
import { loadImage } from './planImage';
import { cropRoom } from './roomCrop';

export const IDLE_MS = 30_000;

type Spot = readonly [name: string, x: number, y: number];

interface Session {
  reader: Promise<RoomReader>;
  shot: { id: string; img: Promise<HTMLImageElement> } | null;
  line: Promise<unknown>;
  left: number;
  idle: ReturnType<typeof setTimeout> | undefined;
  ended: Promise<never>;
  end: () => void;
}

const WAYS: readonly [block: boolean, turn: PlanPass['turn']][] = [[false, 0], [true, 0], [false, 90], [false, 270]];

const seeds = new Map<string, readonly Spot[]>();
let now: Session | null = null;

export const seedLabels = (img: string, spots: readonly Spot[]): void => { seeds.set(img, spots); };

function start(): Session {
  let end = (): void => undefined;
  const ended = new Promise<never>((_ok, no) => { end = () => no(new Error('stopped')); });
  ended.catch(() => undefined);
  return { reader: openReader(), shot: null, line: Promise.resolve(), left: 0, idle: undefined, ended, end };
}

function stop(s: Session): void {
  if (now !== s) return;
  now = null;
  clearTimeout(s.idle);
  s.end();
  s.reader.then(r => r.close(), () => undefined);
}

export const stopReading = (): void => { if (now) stop(now); };

async function open(id: string): Promise<HTMLImageElement> {
  const blob = await getPhoto(id);
  if (!blob) throw new Error('no plan image');
  return loadImage(blob);
}

async function read(s: Session, id: string, at: number[]): Promise<string[]> {
  const reader = await s.reader;
  if (s.shot?.id !== id) s.shot = { id, img: open(id) };
  const cv = cropRoom(await s.shot.img, at);
  const passes: PlanPass[] = [];
  for (const [block, turn] of WAYS) {
    if (now !== s) break;
    passes.push(await reader.read(cv, block, turn));
    const names = roomNames(passes);
    if (names.length) return names;
  }
  return [];
}

export async function readRoomNames(id: string, at: number[]): Promise<string[]> {
  const known = seeds.get(id);
  if (known) return known.filter(([, x, y]) => insideRoom(at, x, y)).map(([name]) => name);
  const s = (now ??= start());
  clearTimeout(s.idle);
  s.left++;
  const job = s.line.then(() => read(s, id, at));
  s.line = job.catch(() => undefined);
  try {
    return await Promise.race([job, s.ended]);
  } catch (e) {
    stop(s);
    throw e;
  } finally {
    s.left--;
    if (now === s && !s.left) s.idle = setTimeout(() => stop(s), IDLE_MS);
  }
}
