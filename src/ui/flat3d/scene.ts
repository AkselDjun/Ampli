import type { Flat3, Mark3, V2, V3 } from '../../core/flat3d';
import type { Cam, Orbit, Stand } from '../../core/flatcam';
import { EYE, FOV_OVER, FOV_WALK, PITCH_MAX, axesOf, clearWay, fitOrbit, hitFloor, hitWall, lowered, nearStand, orbitCam, panOrbit, pickMark, pickRoom, project, rayOf, roomIn, seen, standAt, standIn, turnOrbit, walkTo, zoomOrbit } from '../../core/flatcam';
import type { FlatMesh } from '../../core/flatmesh';
import type { Look, Painter } from './painter';

export type Step = 'fwd' | 'back' | 'left' | 'right' | 'turnL' | 'turnR' | 'up' | 'down' | 'in' | 'out';

export interface Spot {
  x: number;
  y: number;
  on: boolean;
}

export interface SceneEvents {
  onMark: (m: Mark3 | null) => void;
  onRoom: (room: number, inside: boolean) => void;
  onFrame: () => void;
}

interface Glide {
  from: Cam;
  to: Cam;
  t0: number;
  ms: number;
  done: () => void;
}

const TAP_PX = 8;
const TURN = 0.0055;
const SPEED = 1.7;
const SPIN = 1.7;
const FLY_MS = 650;
const CARD_ON_TOP = 480;
const CARD_DROP = 0.45;
const DPR_MAX = 2;
const LABEL_FAR = 9;

const KEYS: Record<string, Step> = {
  ArrowUp: 'fwd', ArrowDown: 'back', ArrowLeft: 'turnL', ArrowRight: 'turnR',
  PageUp: 'up', PageDown: 'down',
  KeyW: 'fwd', KeyS: 'back', KeyA: 'left', KeyD: 'right',
  Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out'
};

export const stepOf = (code: string): Step | undefined => KEYS[code];

const ease = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const nearTurn = (from: number, to: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class FlatScene {
  private painter: Painter | null = null;
  private mesh: FlatMesh | null = null;
  private orbit: Orbit;
  private far = 1;
  private home = true;
  private stand: Stand = { at: [0, 0], yaw: 0, pitch: 0 };
  private look: Look = { through: false, inside: false, active: -1, cable: true };
  private glide: Glide | null = null;
  private held = new Set<Step>();
  private frame = 0;
  private last = 0;
  private size: [number, number] = [0, 0];
  private room = -1;
  private fingers = new Map<number, { x: number; y: number; x0: number; y0: number }>();
  private moved = false;
  private right = false;
  private span = 0;
  private flat: Flat3;

  constructor(private cv: HTMLCanvasElement, flat: Flat3, private on: SceneEvents, private calm: () => boolean) {
    this.flat = flat;
    this.orbit = fitOrbit(flat, 1);
  }

  get inside(): boolean {
    return this.look.inside;
  }

  setPainter(p: Painter | null): void {
    this.painter = p;
    if (p && this.mesh) p.load(this.mesh);
    this.ask();
  }

  setFlat(flat: Flat3, mesh: FlatMesh, fresh: boolean): void {
    this.flat = flat;
    this.mesh = mesh;
    this.painter?.load(mesh);
    if (fresh) {
      this.glide = null;
      this.look = { ...this.look, inside: false };
      this.home = true;
      this.refit();
    } else if (this.look.inside) this.stand = { ...this.stand, at: nearStand(flat, this.stand.at) ?? flat.rooms[0].mid };
    this.tellRoom();
    this.ask();
  }

  setLook(v: Pick<Look, 'through' | 'active' | 'cable'>): void {
    this.look = { ...this.look, ...v };
    this.ask();
  }

  resize(w: number, h: number): void {
    const k = Math.min(DPR_MAX, window.devicePixelRatio || 1);
    this.size = [w, h];
    this.cv.width = Math.max(1, Math.round(w * k));
    this.cv.height = Math.max(1, Math.round(h * k));
    this.refit();
    this.ask();
  }

  private refit(): void {
    const [w, h] = this.size;
    if (!w || !h) return;
    const fit = fitOrbit(this.flat, w / h, this.orbit.yaw, this.orbit.pitch);
    this.far = fit.dist;
    if (this.home) this.orbit = fit;
  }

  cam(): Cam {
    if (this.glide) return this.glideCam(this.glide);
    if (!this.look.inside) return orbitCam(this.orbit, FOV_OVER);
    return this.eyeOf(this.stand);
  }

  private eyeOf(s: Stand): Cam {
    return { eye: [s.at[0], Math.min(EYE, this.flat.h - 0.2), s.at[1]], yaw: s.yaw, pitch: s.pitch, fov: FOV_WALK };
  }

  private glideCam(g: Glide): Cam {
    const k = ease(Math.min(1, Math.max(0, (this.last - g.t0) / g.ms)));
    const mix = (a: number, b: number): number => a + (b - a) * k;
    return {
      eye: [0, 1, 2].map(i => mix(g.from.eye[i], g.to.eye[i])) as V3,
      yaw: mix(g.from.yaw, nearTurn(g.from.yaw, g.to.yaw)), pitch: mix(g.from.pitch, g.to.pitch), fov: mix(g.from.fov, g.to.fov)
    };
  }

  private fly(to: Cam, ms: number, done: () => void): void {
    this.held.clear();
    if (this.calm() || !this.painter) {
      this.glide = null;
      done();
    } else {
      const from = this.cam();
      this.last = performance.now();
      this.glide = { from, to, t0: this.last, ms, done };
    }
    this.ask();
  }

  private settle(s: Stand): void {
    this.stand = s;
    this.look = { ...this.look, inside: true };
    this.tellRoom();
  }

  goTo(s: Stand): void {
    const straight = !this.look.inside || clearWay(this.flat, this.stand.at, s.at);
    if (!straight) {
      this.glide = null;
      this.held.clear();
      this.settle(s);
      this.ask();
      return;
    }
    const far = this.look.inside ? Math.hypot(s.at[0] - this.stand.at[0], s.at[1] - this.stand.at[1]) : 0;
    this.fly(this.eyeOf(s), this.look.inside ? Math.min(FLY_MS, 220 + far * 130) : FLY_MS, () => this.settle(s));
  }

  enter(room: number): void {
    if (this.flat.rooms[room]) this.goTo(standIn(this.flat, room));
  }

  face(id: string): void {
    const m = this.flat.marks.find(q => q.id === id);
    const s = m && standAt(this.flat, m);
    const [w, h] = this.size;
    if (s) this.goTo({ ...s, pitch: w && h && w <= CARD_ON_TOP ? lowered(s.pitch, FOV_WALK, w / h, CARD_DROP) : s.pitch });
  }

  leave(): void {
    if (!this.look.inside) return;
    const from = this.cam();
    this.look = { ...this.look, inside: false };
    this.room = -1;
    this.on.onRoom(-1, false);
    this.home = true;
    this.refit();
    const to = orbitCam(this.orbit, FOV_OVER);
    this.fly(to, FLY_MS, () => undefined);
    if (this.glide) this.glide.from = from;
  }

  private tellRoom(): void {
    const now = this.look.inside ? roomIn(this.flat, ...this.stand.at) : -1;
    if (now === this.room || (now < 0 && this.look.inside)) return;
    this.room = now;
    this.on.onRoom(now, this.look.inside);
  }

  hold(s: Step, on: boolean): void {
    if (on) {
      if (this.glide) return;
      this.held.add(s);
      this.last = performance.now();
    } else this.held.delete(s);
    this.ask();
  }

  letGo(): void {
    this.held.clear();
  }

  nudge(s: Step): void {
    if (this.glide) return;
    this.advance(s, 0.3);
    this.ask();
  }

  private advance(s: Step, dt: number): void {
    if (this.look.inside) {
      if (s === 'turnL' || s === 'turnR') this.stand = { ...this.stand, yaw: this.stand.yaw + (s === 'turnR' ? 1 : -1) * SPIN * dt };
      else if (s === 'up' || s === 'down') this.tilt((s === 'up' ? 1 : -1) * SPIN * 0.6 * dt);
      else {
        const { r, f } = axesOf(this.stand.yaw, 0);
        const [side, ahead] = [s === 'right' ? 1 : s === 'left' ? -1 : 0, s === 'fwd' || s === 'in' ? 1 : s === 'back' || s === 'out' ? -1 : 0];
        this.stroll([(r[0] * side + f[0] * ahead) * SPEED * dt, (r[2] * side + f[2] * ahead) * SPEED * dt]);
      }
      return;
    }
    this.home = false;
    if (s === 'turnL' || s === 'left') this.orbit = turnOrbit(this.orbit, SPIN * 0.7 * dt, 0);
    else if (s === 'turnR' || s === 'right') this.orbit = turnOrbit(this.orbit, -SPIN * 0.7 * dt, 0);
    else if (s === 'fwd' || s === 'up') this.orbit = turnOrbit(this.orbit, 0, -SPIN * 0.5 * dt);
    else if (s === 'back' || s === 'down') this.orbit = turnOrbit(this.orbit, 0, SPIN * 0.5 * dt);
    else this.orbit = zoomOrbit(this.orbit, s === 'in' ? 1 - 0.9 * dt : 1 + 0.9 * dt, this.far);
  }

  private stroll([dx, dz]: V2): void {
    const at = walkTo(this.flat, this.stand.at, [this.stand.at[0] + dx, this.stand.at[1] + dz]);
    this.stand = { ...this.stand, at };
    this.tellRoom();
  }

  private tilt(d: number): void {
    this.stand = { ...this.stand, pitch: Math.min(PITCH_MAX, Math.max(-PITCH_MAX, this.stand.pitch + d)) };
  }

  private spot(e: { clientX: number; clientY: number }): V2 {
    const b = this.cv.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  }

  down(e: PointerEvent): void {
    const [x, y] = this.spot(e);
    this.fingers.set(e.pointerId, { x, y, x0: x, y0: y });
    if (this.fingers.size === 1) {
      this.moved = false;
      this.right = e.button === 2 || e.shiftKey;
    } else {
      this.moved = true;
      this.span = this.spread();
    }
  }

  private spread(): number {
    const [a, b] = [...this.fingers.values()];
    return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
  }

  move(e: PointerEvent): boolean {
    const p = this.fingers.get(e.pointerId);
    if (!p) return false;
    const [x, y] = this.spot(e);
    const n = this.fingers.size;
    const [dx, dy] = [(x - p.x) / n, (y - p.y) / n];
    if (!this.moved && Math.hypot(x - p.x0, y - p.y0) < TAP_PX) return false;
    this.moved = true;
    p.x = x;
    p.y = y;
    if (this.glide) return true;
    if (this.look.inside) {
      if (n === 1) {
        this.stand = { ...this.stand, yaw: this.stand.yaw - dx * TURN };
        this.tilt(dy * TURN);
      } else {
        const { f } = axesOf(this.stand.yaw, 0);
        const go = (this.spread() - this.span) * 0.008;
        this.span = this.spread();
        this.stroll([f[0] * go, f[2] * go]);
      }
    } else {
      this.home = false;
      const m = (2 * this.orbit.dist * Math.tan(FOV_OVER / 2)) / Math.max(1, Math.min(...this.size));
      if (n > 1) {
        const now = this.spread();
        this.orbit = zoomOrbit(this.orbit, this.span / now, this.far);
        this.span = now;
      }
      if (n > 1 || this.right) this.orbit = panOrbit(this.orbit, -dx * m, dy * m, this.flat);
      else this.orbit = turnOrbit(this.orbit, -dx * TURN, -dy * TURN);
    }
    this.ask();
    return true;
  }

  up(e: PointerEvent, cancel = false): void {
    const p = this.fingers.get(e.pointerId);
    this.fingers.delete(e.pointerId);
    if (this.fingers.size === 2) this.span = this.spread();
    if (p && !this.moved && !cancel && e.button !== 2) this.tap(p.x, p.y);
  }

  wheel(e: WheelEvent): void {
    if (this.glide) return;
    const d = Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 24 : 1)));
    if (this.look.inside) {
      const { f } = axesOf(this.stand.yaw, 0);
      this.stroll([-f[0] * d * 0.004, -f[2] * d * 0.004]);
    } else {
      this.home = false;
      this.orbit = zoomOrbit(this.orbit, Math.exp(d * 0.0015), this.far);
    }
    this.ask();
  }

  tap(x: number, y: number): void {
    if (this.glide) return;
    const [w, h] = this.size;
    const c = this.cam();
    const m = pickMark(this.flat, c, w, h, x, y, this.look.through, q => this.shown(q));
    if (m) {
      this.on.onMark(m);
      return;
    }
    const [nx, ny] = [(x / w) * 2 - 1, 1 - (y / h) * 2];
    if (!this.look.inside) {
      this.on.onMark(null);
      const room = pickRoom(this.flat, c, w / h, nx, ny);
      if (room >= 0) this.enter(room);
      return;
    }
    const d = rayOf(c, w / h, nx, ny);
    const floor = hitFloor(c.eye, d);
    const wall = hitWall(this.flat, c.eye, d);
    this.on.onMark(null);
    const to = floor && (!wall || floor.t < wall.t) ? nearStand(this.flat, floor.at) : null;
    if (to) this.goTo({ ...this.stand, at: to });
  }

  private shown(m: Mark3): boolean {
    return m.k !== 'box' || this.look.cable;
  }

  spotOf(m: Mark3, near = false): Spot {
    const c = this.cam();
    const [w, h] = this.size;
    if (!w || !h) return { x: 0, y: 0, on: false };
    const [x, y, z] = project(c, w / h, m.at);
    const on = z > 0.1 && Math.abs(x) < 1 && Math.abs(y) < 1 && (!near || z < LABEL_FAR) && seen(this.flat, c.eye, m, this.look.through);
    return { x: ((x + 1) / 2) * w, y: ((1 - y) / 2) * h, on };
  }

  roomSpot(i: number): Spot {
    const [w, h] = this.size;
    const r = this.flat.rooms[i];
    if (!w || !h || !r || this.look.inside || this.glide) return { x: 0, y: 0, on: false };
    const [x, y, z] = project(this.cam(), w / h, [r.mid[0], 0, r.mid[1]]);
    return { x: ((x + 1) / 2) * w, y: ((1 - y) / 2) * h, on: z > 0.1 && Math.abs(x) < 1 && Math.abs(y) < 1 };
  }

  get flying(): boolean {
    return !!this.glide;
  }

  ask(): void {
    if (!this.frame) this.frame = requestAnimationFrame(t => this.tick(t));
  }

  private tick(t: number): void {
    this.frame = 0;
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000));
    this.last = Math.max(this.last, t);
    if (this.glide && t - this.glide.t0 >= this.glide.ms) {
      const { done } = this.glide;
      this.glide = null;
      done();
    }
    this.held.forEach(s => this.advance(s, dt));
    const [w, h] = this.size;
    if (w && h) this.painter?.draw(this.cam(), w, h, this.look);
    this.on.onFrame();
    if (this.glide || this.held.size) this.ask();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.held.clear();
    this.painter?.free();
    this.painter = null;
  }
}
