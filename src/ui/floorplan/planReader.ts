import type { PlanPass } from '../../core/planlabels';
import { roomNames } from '../../core/planlabels';
import type { ReadPlan, Shift } from '../../core/planread';
import { planFrom } from '../../core/planread';
import type { Sign, Sizes } from '../../core/plansigns';
import { signsOf, sizesOf } from '../../core/plansigns';
import { boxOf, insideRoom } from '../../core/roomplan';
import { nid } from '../../core/ids';
import type { Cut, RoomReader } from '../planOcr';
import { evenLight, openReader, prepare } from '../planOcr';
import type { BadShot, LookStep, Looked } from './planLook';
import type { LookSay } from './planLook.worker';

export type ReadStep = LookStep | 'signs';

export interface ReadFloor extends ReadPlan, Shift {
  image: Blob | null;
  turned: boolean;
  bad?: BadShot;
}

const HOLD_MS = 60_000;
const SRC_MAX = 3000;
const DIGITS = '0123456789,.х';
const DIGIT_SIDE = 2400;
const DIGIT_ZOOM = 4;
const AROUND = 0.2;
const WALL_EDGE_MM = 135;

let hand: Worker | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;

function drop(): void {
  clearTimeout(idle);
  hand?.terminate();
  hand = null;
}

async function shrunk(file: Blob): Promise<ImageBitmap> {
  const bmp = await createImageBitmap(file);
  const long = Math.max(bmp.width, bmp.height);
  if (long <= SRC_MAX) return bmp;
  const k = SRC_MAX / long;
  const small = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high' });
  bmp.close();
  return small;
}

export async function lookAt(file: Blob, onStep: (s: ReadStep) => void, stop?: AbortSignal): Promise<Looked> {
  const bmp = await shrunk(file);
  clearTimeout(idle);
  const w = hand ??= new Worker(new URL('./planLook.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Looked>((ok, no) => {
    const end = (): void => {
      w.onmessage = null;
      w.onerror = null;
      stop?.removeEventListener('abort', quit);
      idle = setTimeout(drop, HOLD_MS);
    };
    const quit = (): void => {
      end();
      drop();
      no(new Error('stopped'));
    };
    stop?.addEventListener('abort', quit);
    w.onmessage = ({ data }: MessageEvent<LookSay>) => {
      if ('step' in data) {
        onStep(data.step);
        return;
      }
      end();
      if ('done' in data) ok(data.done);
      else no(new Error(data.fail));
    };
    w.onerror = e => {
      end();
      drop();
      no(new Error(e.message || 'worker'));
    };
    if (stop?.aborted) {
      quit();
      return;
    }
    w.postMessage({ base: new URL('ocr/', document.baseURI).href, bmp }, [bmp]);
  });
}

const placeOf = (turn: PlanPass['turn'], cv: HTMLCanvasElement, l: number, t: number, k: number) => (_p: PlanPass, x: number, y: number): [number, number] => {
  const [u, v] = turn === 90 ? [y, cv.height - x] : turn === 270 ? [cv.width - y, x] : [x, y];
  return [l + u / k, t + v / k];
};

export interface Signs {
  signs: Sign[];
  names: string[];
}

export async function digitsOf(image: Blob, rooms: number[][], mm: number, [l, t, r, b]: Cut, inside: boolean): Promise<{ cv: HTMLCanvasElement; k: number }> {
  const bmp = await createImageBitmap(image);
  const k = Math.min(DIGIT_ZOOM, DIGIT_SIDE / Math.max(r - l, b - t));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round((r - l) * k));
  cv.height = Math.max(1, Math.round((b - t) * k));
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no canvas');
  const walls = new Path2D();
  for (const at of rooms) {
    for (let i = 0; i < at.length; i += 2) walls[i ? 'lineTo' : 'moveTo']((at[i] - l) * k, (at[i + 1] - t) * k);
    walls.closePath();
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.save();
  if (inside) ctx.clip(walls);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, -l * k, -t * k, bmp.width * k, bmp.height * k);
  ctx.restore();
  bmp.close();
  if (!inside) ctx.fill(walls);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = (WALL_EDGE_MM / mm) * k;
  ctx.stroke(walls);
  const data = ctx.getImageData(0, 0, cv.width, cv.height);
  evenLight(data.data, cv.width, cv.height);
  ctx.putImageData(data, 0, 0);
  return { cv, k };
}

const frameOf = (look: Looked, pad: number): Cut => {
  const all = look.found.rooms.map(boxOf);
  const [l, t, r, b] = [Math.min(...all.map(q => q[0])), Math.min(...all.map(q => q[1])), Math.max(...all.map(q => q[2])), Math.max(...all.map(q => q[3]))];
  const out = pad * Math.max(r - l, b - t);
  return [Math.max(0, Math.floor(l - out)), Math.max(0, Math.floor(t - out)), Math.min(look.w, Math.ceil(r + out)), Math.min(look.h, Math.ceil(b + out))];
};

async function readOutside(image: Blob, look: Looked, readers: Promise<RoomReader>[]): Promise<Sign[]> {
  const box = frameOf(look, AROUND);
  const { cv, k } = await digitsOf(image, look.found.rooms, look.found.mm, box, false);
  const got = await Promise.all(([0, 90] as const).map(async (turn, i) => signsOf([await (await (readers[i] ?? readers[0])).read(cv, false, turn, DIGITS)], placeOf(turn, cv, box[0], box[1], k))));
  return got.flat();
}

async function readSigns(image: Blob, look: Looked, readers: Promise<RoomReader>[]): Promise<Signs> {
  const { rooms, mm } = look.found;
  const box = frameOf(look, 0);
  const [text, clean] = await Promise.all([prepare(image, box), digitsOf(image, rooms, mm, box, true)]);
  const read = async (r: Promise<RoomReader>, cv: HTMLCanvasElement, k: number, turn: PlanPass['turn'], only?: string) => ({ pass: await (await r).read(cv, false, turn, only), place: placeOf(turn, cv, box[0], box[1], k) });
  const [first, second] = [readers[0], readers[1] ?? readers[0]];
  const k = text.width / (box[2] - box[0]);
  const [flat, [level, up]] = await Promise.all([
    read(first, text, k, 0),
    (async () => [await read(second, clean.cv, clean.k, 0, DIGITS), await read(second, clean.cv, clean.k, 90, DIGITS)])()
  ]);
  const signs = [level, up, flat].flatMap(({ pass, place }) => signsOf([pass], place));
  const names = rooms.map(at => {
    const { pass, place } = flat;
    const said = roomNames([{ ...pass, lines: pass.lines.map(line => line.filter(q => insideRoom(at, ...place(pass, q.x + q.w / 2, q.y + q.h / 2)))).filter(line => line.length) }]);
    return said.length === 1 ? said[0] : '';
  });
  return { signs, names };
}

async function readNow(file: Blob, onStep: (s: ReadStep) => void, stop?: AbortSignal): Promise<ReadFloor> {
  const readers = [openReader(), openReader()];
  readers.forEach(r => r.catch(() => undefined));
  try {
    const look = await lookAt(file, onStep, stop);
    let sizes: Sizes | null = null;
    let names: string[] = [];
    if (look.found.rooms.length) {
      onStep('signs');
      try {
        const got = await readSigns(look.image ?? file, look, readers);
        names = got.names;
        sizes = sizesOf(look.found.rooms, got.signs, look.found.mm)
          ?? sizesOf(look.found.rooms, [...got.signs, ...await readOutside(look.image ?? file, look, readers)], look.found.mm);
      } catch (e) {
        if (stop?.aborted) throw e;
      }
    }
    if (stop?.aborted) throw new Error('stopped');
    return {
      ...planFrom(look.found, sizes, names, look.w, look.h, nid),
      image: look.image,
      size: [look.w, look.h],
      from: look.from,
      warp: look.warp,
      turned: look.turned,
      ...(look.bad ? { bad: look.bad } : {})
    };
  } finally {
    readers.forEach(r => void r.then(x => x.close(), () => undefined));
  }
}

const KEPT = 4;
const kept = new Map<string, ReadFloor>();

async function printOf(file: Blob): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(sum), v => v.toString(16).padStart(2, '0')).join('');
}

function renewed(got: ReadFloor): ReadFloor {
  const ids = new Map([...got.rooms, ...got.gaps].map(q => [q.id, nid()]));
  const own = <T extends { id: string }>(q: T): T => ({ ...q, id: ids.get(q.id) ?? q.id });
  return { ...got, rooms: got.rooms.map(own), gaps: got.gaps.map(own), doubts: Object.fromEntries(Object.entries(got.doubts).map(([k, v]) => [ids.get(k) ?? k, v])) };
}

export async function readFloor(file: Blob, onStep: (s: ReadStep) => void, stop?: AbortSignal): Promise<ReadFloor> {
  const key = await printOf(file).catch(() => '');
  const was = kept.get(key);
  if (was) return renewed(was);
  const got = await readNow(file, onStep, stop);
  if (!key) return got;
  kept.set(key, got);
  const [first] = kept.keys();
  if (kept.size > KEPT) kept.delete(first);
  return renewed(got);
}
