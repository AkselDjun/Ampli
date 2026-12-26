import type { Item3 } from './flat3d';
import type { ItemKind } from './planpoints';
import type { Frame, Kit, Paint } from './flatpen';
import { frameAt, spot } from './flatpen';

interface Bench {
  w: number;
  d: number;
  h: number;
  q: Frame;
  box: (p: Paint, x: number, y: number, z: number, w: number, h: number, d: number) => void;
  soft: (p: Paint, x: number, y: number, z: number, w: number, h: number, d: number, rad?: number) => void;
  turn: (p: Paint, x: number, z: number, rings: [number, number][], wide?: number, sides?: number) => void;
  kit: Kit;
}

type Make = (b: Bench) => void;

const legs = ({ w, d, box }: Bench, p: Paint, h: number, t = 0.05, inset = 0.02): void =>
  [-1, 1].forEach(i => [-1, 1].forEach(k => box(p, i * (w / 2 - inset - t / 2), 0, k * (d / 2 - inset - t / 2), t, h, t)));

const pull = ({ box }: Bench, x: number, y: number, z: number, w: number, h: number): void => box('steel', x, y, z + 0.012, w, h, 0.016);

function fronts(b: Bench, p: Paint, x0: number, x1: number, y0: number, y1: number, n: number, bars: 'side' | 'top' | 'none'): void {
  const wide = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + wide * (i + 0.5);
    b.box(p, x, y0 + 0.002, b.d / 2 - 0.009, wide - 0.004, y1 - y0 - 0.004, 0.018);
    if (bars === 'top') pull(b, x, y1 - 0.05, b.d / 2, Math.min(0.16, wide * 0.5), 0.012);
    if (bars === 'side') pull(b, x + (wide / 2 - 0.035) * (i % 2 ? -1 : 1), (y0 + y1) / 2 - 0.09, b.d / 2, 0.012, 0.18);
  }
}

const count = (w: number, each: number): number => Math.max(1, Math.round(w / each));

function tap({ box }: Bench, y: number, z: number, x = 0): void {
  box('steel', x, y, z, 0.03, 0.2, 0.03);
  box('steel', x, y + 0.185, z + 0.07, 0.022, 0.018, 0.16);
  box('steel', x + 0.03, y + 0.07, z, 0.05, 0.014, 0.014);
}

const kitchen = (b: Bench, x0: number, x1: number): void => {
  const top = b.h - 0.04;
  b.box('detail', 0, 0, -0.03, b.w, 0.1, b.d - 0.1);
  b.box('board', 0, 0.1, -0.012, b.w, top - 0.1, b.d - 0.03);
  fronts(b, 'board', x0, x1, 0.1, top, count(x1 - x0, 0.5), 'top');
};

const worktop = (b: Bench): void => b.box('wood', 0, b.h - 0.04, 0.005, b.w, 0.04, b.d + 0.01);

const bedding = (b: Bench, n: number): void => {
  const { w, d, soft, box } = b;
  box('wood', 0, 0.08, 0.02, w, 0.2, d - 0.04);
  soft('fabric', 0, 0, -d / 2 + 0.05, w, Math.max(0.6, b.h), 0.1, 0.035);
  soft('linen', 0, 0.26, 0.03, w - 0.06, 0.22, d - 0.14, 0.05);
  const each = (w - 0.16) / n;
  for (let i = 0; i < n; i++) soft('linen', -(w - 0.16) / 2 + each * (i + 0.5), 0.46, -d / 2 + 0.33, each - 0.06, 0.13, 0.4, 0.06);
  soft('fabric', 0, 0.3, 0.33, w + 0.02, 0.22, d - 0.72, 0.05);
};

const cupboard = (b: Bench): void => {
  const { w, d, h, box } = b;
  box('board', 0, 0.06, -0.01, w, h - 0.06, d - 0.02);
  box('detail', 0, 0, -0.02, w - 0.04, 0.06, d - 0.06);
  fronts(b, w > 1 ? 'wood' : 'board', -w / 2, w / 2, 0.06, h, count(w, 0.5), 'side');
};

const MAKE: Record<ItemKind, Make> = {
  bed: b => bedding(b, b.w > 1.2 ? 2 : 1),
  cot: b => {
    const { w, d, h, box, soft } = b;
    legs(b, 'wood', h, 0.04, 0);
    [-1, 1].forEach(k => {
      box('wood', 0, h - 0.04, k * (d / 2 - 0.02), w, 0.04, 0.03);
      box('wood', 0, 0.28, k * (d / 2 - 0.02), w, 0.04, 0.03);
      const n = count(w, 0.1);
      for (let i = 1; i < n; i++) box('wood', -w / 2 + (w * i) / n, 0.32, k * (d / 2 - 0.02), 0.014, h - 0.36, 0.014);
      box('wood', k * (w / 2 - 0.02), 0.28, 0, 0.025, h - 0.28, d - 0.06);
    });
    soft('linen', 0, 0.3, 0, w - 0.06, 0.12, d - 0.06, 0.04);
  },
  night: b => {
    b.box('wood', 0, 0.12, 0, b.w, b.h - 0.12, b.d - 0.02);
    legs(b, 'detail', 0.12, 0.03);
    b.box('board', 0, 0.14, b.d / 2 - 0.006, b.w - 0.02, (b.h - 0.16) / 2 - 0.004, 0.016);
    b.box('board', 0, 0.14 + (b.h - 0.16) / 2, b.d / 2 - 0.006, b.w - 0.02, (b.h - 0.16) / 2 - 0.004, 0.016);
    b.turn('ceramic', 0, 0, [[0.05, b.h], [0.06, b.h + 0.02], [0.015, b.h + 0.04], [0.015, b.h + 0.2]]);
    b.turn('lamp', 0, 0, [[0.11, b.h + 0.18], [0.08, b.h + 0.36], [0, b.h + 0.36]]);
  },
  wardrobe: cupboard,
  dresser: b => {
    const { w, d, h, box } = b;
    box('wood', 0, 0.08, -0.01, w, h - 0.08, d - 0.02);
    legs(b, 'detail', 0.08, 0.035);
    const n = count(h, 0.24);
    const m = w > 0.9 ? 2 : 1;
    for (let i = 0; i < n; i++) fronts(b, 'board', -w / 2 + 0.01, w / 2 - 0.01, 0.1 + ((h - 0.13) * i) / n, 0.1 + ((h - 0.13) * (i + 1)) / n, m, 'top');
  },
  sofa: b => {
    const { w, d, h, soft } = b;
    const upTo = (y: number, most: number): number => Math.max(0.05, Math.min(most, h - y - 0.01));
    legs(b, 'detail', 0.1, 0.04, 0.05);
    soft('fabric', 0, 0.09, 0, w, 0.2, d, 0.04);
    [-1, 1].forEach(k => soft('fabric', k * (w / 2 - 0.09), 0.15, 0.01, 0.18, upTo(0.15, 0.45), d - 0.02, 0.06));
    soft('fabric', 0, 0.2, -d / 2 + 0.11, w - 0.3, h - 0.24, 0.22, 0.07);
    const n = count(w - 0.36, 0.75);
    const each = (w - 0.36) / n;
    for (let i = 0; i < n; i++) {
      const x = -(w - 0.36) / 2 + each * (i + 0.5);
      soft('fabric', x, 0.27, 0.09, each - 0.012, 0.17, d - 0.22, 0.05);
      soft('fabric', x, 0.42, -d / 2 + 0.28, each - 0.03, upTo(0.42, 0.38), 0.17, 0.07);
    }
    soft('linen', -w / 2 + 0.34, 0.44, 0.0, 0.36, upTo(0.44, 0.34), 0.13, 0.06);
  },
  chair: b => {
    const { w, d, soft } = b;
    legs(b, 'wood', 0.18, 0.04, 0.06);
    soft('fabric', 0, 0.16, 0, w - 0.08, 0.24, d - 0.06, 0.06);
    soft('fabric', 0, 0.36, 0.05, w - 0.28, 0.12, d - 0.24, 0.05);
    soft('fabric', 0, 0.3, -d / 2 + 0.11, w - 0.12, b.h - 0.3, 0.2, 0.08);
    [-1, 1].forEach(k => soft('fabric', k * (w / 2 - 0.08), 0.2, 0.03, 0.14, 0.4, d - 0.1, 0.06));
  },
  seat: b => {
    const { w, d, h, box, soft } = b;
    legs(b, 'wood', 0.44, 0.035, 0.015);
    soft('fabric', 0, 0.43, 0.01, w - 0.02, 0.06, d - 0.03, 0.025);
    [-1, 1].forEach(k => box('wood', k * (w / 2 - 0.035), 0.44, -d / 2 + 0.03, 0.03, h - 0.44, 0.03));
    soft('wood', 0, h - 0.24, -d / 2 + 0.03, w - 0.03, 0.22, 0.03, 0.014);
  },
  tv: b => {
    const { w, d, h, box } = b;
    box('wood', 0, 0.08, -0.01, w, 0.37, d - 0.02);
    legs(b, 'detail', 0.08, 0.04);
    fronts(b, 'board', -w / 2 + 0.01, w / 2 - 0.01, 0.1, 0.43, count(w, 0.6), 'none');
    const s = Math.max(0.2, Math.min(1.45, w * 0.8, (h - 0.55) / 0.565));
    box('detail', 0, 0.45, -d / 2 + 0.16, 0.36, 0.015, 0.2);
    box('detail', 0, 0.46, -d / 2 + 0.13, 0.06, 0.1, 0.03);
    box('detail', 0, 0.54, -d / 2 + 0.15, s, s * 0.565, 0.035);
    box('screen', 0, 0.55, -d / 2 + 0.17, s - 0.02, s * 0.565 - 0.02, 0.004);
  },
  coffee: b => {
    b.box('wood', 0, b.h - 0.035, 0, b.w, 0.035, b.d);
    b.box('wood', 0, 0.14, 0, b.w - 0.1, 0.02, b.d - 0.1);
    legs(b, 'detail', b.h - 0.035, 0.03, 0.02);
    b.turn('ceramic', b.w * 0.15, 0, [[0.05, b.h], [0.07, b.h + 0.07], [0.035, b.h + 0.16], [0.045, b.h + 0.19]]);
  },
  table: b => {
    b.soft('wood', 0, b.h - 0.04, 0, b.w, 0.04, b.d, 0.015);
    b.box('wood', 0, b.h - 0.11, 0, b.w - 0.16, 0.07, b.d - 0.16);
    legs(b, 'wood', b.h - 0.04, 0.06, 0.04);
    b.turn('ceramic', 0, 0, [[0.07, b.h], [0.15, b.h + 0.06], [0.145, b.h + 0.06], [0, b.h + 0.02]]);
  },
  desk: b => {
    const { w, d, h, box } = b;
    box('wood', 0, h - 0.03, 0, w, 0.03, d);
    box('board', -w / 2 + 0.2, 0.02, -0.01, 0.4, h - 0.05, d - 0.06);
    [0, 1, 2].forEach(i => {
      box('board', -w / 2 + 0.2, 0.04 + (i * (h - 0.09)) / 3, d / 2 - 0.032, 0.38, (h - 0.09) / 3 - 0.006, 0.018);
      box('steel', -w / 2 + 0.2, (i + 1) * ((h - 0.09) / 3) - 0.02, d / 2 - 0.016, 0.12, 0.012, 0.014);
    });
    box('detail', w / 2 - 0.03, 0, -d / 2 + 0.06, 0.04, h - 0.03, 0.04);
    box('detail', w / 2 - 0.03, 0, d / 2 - 0.06, 0.04, h - 0.03, 0.04);
    const x = w * 0.12;
    box('steel', x, h, -d / 2 + 0.17, 0.2, 0.01, 0.16);
    box('steel', x, h + 0.01, -d / 2 + 0.14, 0.04, 0.12, 0.02);
    box('detail', x, h + 0.1, -d / 2 + 0.16, 0.56, 0.33, 0.025);
    box('screen', x, h + 0.11, -d / 2 + 0.174, 0.54, 0.31, 0.004);
    box('detail', x, h, 0.08, 0.42, 0.015, 0.13);
  },
  shelf: ({ w, d, h, box }) => {
    [-1, 1].forEach(k => box('wood', k * (w / 2 - 0.0125), 0, 0, 0.025, h, d));
    box('wood', 0, 0, -d / 2 + 0.004, w - 0.05, h, 0.008);
    const n = count(h, 0.36);
    const paints: Paint[] = ['fabric', 'board', 'leaf', 'linen', 'entry', 'ceramic'];
    for (let i = 0; i <= n; i++) {
      const y = i === n ? h - 0.022 : (h * i) / n;
      box('wood', 0, y, 0, w - 0.05, 0.022, d);
      if (i === n) continue;
      let x = -w / 2 + 0.04;
      for (let k = 0; x < w / 2 - 0.12 - ((i * 7) % 4) * 0.08; k++) {
        const t = 0.024 + ((i * 5 + k * 3) % 4) * 0.007;
        box(paints[(i * 2 + k) % paints.length], x + t / 2, y + 0.022, -0.02, t - 0.002, Math.min(h / n - 0.05, 0.2 + ((k * 5 + i) % 5) * 0.018), Math.min(d - 0.07, 0.19));
        x += t;
      }
    }
  },
  kit: b => {
    kitchen(b, -b.w / 2, b.w / 2);
    worktop(b);
  },
  sink: b => {
    kitchen(b, -b.w / 2, b.w / 2);
    const { w, d, h, box } = b;
    const [bw, bd] = [Math.min(0.5, w - 0.1), Math.min(0.4, d - 0.16)];
    [-1, 1].forEach(k => {
      box('wood', k * (w + bw) / 4, h - 0.04, 0.005, (w - bw) / 2, 0.04, d + 0.01);
      box('wood', 0, h - 0.04, k * (d + bd) / 4, bw, 0.04, (d - bd) / 2);
      box('steel', k * (bw / 2 - 0.005), h - 0.18, 0, 0.01, 0.185, bd);
      box('steel', 0, h - 0.18, k * (bd / 2 - 0.005), bw, 0.185, 0.01);
    });
    box('steel', 0, h - 0.18, 0, bw, 0.01, bd);
    tap(b, h, -bd / 2 - 0.035);
  },
  stove: b => {
    const { w, d, h, box, turn } = b;
    box('detail', 0, 0, -0.03, w, 0.1, d - 0.1);
    box('board', 0, 0.1, -0.012, w, h - 0.14, d - 0.03);
    box('screen', 0, 0.2, d / 2 - 0.012, w - 0.006, 0.5, 0.022);
    box('steel', 0, 0.7, d / 2 - 0.012, w - 0.006, h - 0.745, 0.022);
    box('steel', 0, 0.63, d / 2 + 0.03, w - 0.1, 0.016, 0.018);
    [-1, 1].forEach(k => box('steel', k * (w / 2 - 0.07), 0.63, d / 2 + 0.012, 0.016, 0.016, 0.036));
    worktop(b);
    box('screen', 0, h, 0, w - 0.03, 0.006, Math.min(0.51, d - 0.05));
    [-1, 1].forEach(i => [-1, 1].forEach(k => turn('detail', i * w * 0.22, k * 0.12, [[0.085, h + 0.0062], [0.083, h + 0.0068], [0.078, h + 0.0068], [0.076, h + 0.0062]])));
  },
  fridge: b => {
    const { w, d, h, box } = b;
    box('steel', 0, 0.03, -0.03, w, h - 0.03, d - 0.06);
    box('detail', 0, 0, -0.05, w - 0.04, 0.03, d - 0.12);
    box('steel', 0, 0.04, d / 2 - 0.028, w, h * 0.36 - 0.045, 0.05);
    box('steel', 0, h * 0.36, d / 2 - 0.028, w, h * 0.64, 0.05);
    box('detail', -w / 2 + 0.05, h * 0.2, d / 2 + 0.014, 0.018, 0.2, 0.03);
    box('detail', -w / 2 + 0.05, h * 0.4, d / 2 + 0.014, 0.018, 0.42, 0.03);
  },
  washer: b => {
    const { w, d, h, box, q, turn } = b;
    box('plate', 0, 0.015, -0.01, w, h - 0.015, d - 0.02);
    box('jamb', 0, h - 0.13, d / 2 - 0.006, w - 0.01, 0.115, 0.012);
    box('screen', w * 0.18, h - 0.105, d / 2 + 0.002, 0.14, 0.05, 0.006);
    const door: Frame = { o: spot(q, 0, h * 0.44, d / 2), r: q.r, u: q.f, f: [0, -1, 0] };
    const was = b.q;
    b.q = door;
    turn('steel', 0, 0, [[0.19, 0], [0.18, 0.022], [0.145, 0.026]], 1, 24);
    turn('screen', 0, 0, [[0.145, 0.02], [0.08, 0.008], [0, 0.004]], 1, 24);
    b.q = { ...door, o: spot(q, -w * 0.24, h - 0.075, d / 2) };
    turn('steel', 0, 0, [[0.03, 0], [0.027, 0.025], [0, 0.025]]);
    b.q = was;
  },
  bath: ({ w, d, h, box, soft }) => {
    const t = 0.07;
    box('ceramic', 0, 0, d / 2 - t / 2, w, h - 0.02, t);
    box('ceramic', 0, 0, -d / 2 + t / 2, w, h - 0.02, t);
    [-1, 1].forEach(k => {
      box('ceramic', k * (w / 2 - t / 2), 0, 0, t, h - 0.02, d - t * 2);
      soft('ceramic', k * (w / 2 - t / 2), h - 0.03, 0, t, 0.03, d, 0.014);
      soft('ceramic', 0, h - 0.03, k * (d / 2 - t / 2), w, 0.03, t, 0.014);
    });
    box('ceramic', 0, 0.1, 0, w - t * 2, 0.04, d - t * 2);
    box('steel', -w / 2 + 0.035, h, 0, 0.03, 0.09, 0.03);
    box('steel', -w / 2 + 0.1, h + 0.075, 0, 0.16, 0.02, 0.03);
    box('steel', -w / 2 + 0.02, h + 0.02, -d * 0.25, 0.018, 1.2, 0.018);
    box('steel', -w / 2 + 0.1, h + 1.2, -d * 0.25, 0.18, 0.018, 0.018);
    box('steel', -w / 2 + 0.17, h + 1.18, -d * 0.25, 0.12, 0.014, 0.12);
  },
  shower: ({ w, d, h, box, soft }) => {
    soft('ceramic', 0, 0, 0, w, 0.08, d, 0.02);
    box('steel', 0, 0.081, 0, 0.12, 0.004, 0.12);
    [[w / 2 - 0.01, d / 2 - 0.01], [-w / 2 + 0.01, d / 2 - 0.01], [w / 2 - 0.01, -d / 2 + 0.01]].forEach(([x, z]) => box('steel', x, 0.08, z, 0.02, h - 0.08, 0.02));
    box('steel', 0, h - 0.02, d / 2 - 0.01, w - 0.04, 0.02, 0.02);
    box('steel', w / 2 - 0.01, h - 0.02, 0, 0.02, 0.02, d - 0.04);
    box('glass', 0, 0.09, d / 2 - 0.01, w - 0.04, h - 0.11, 0.006);
    box('glass', w / 2 - 0.01, 0.09, 0, 0.006, h - 0.11, d - 0.04);
    box('steel', -w / 4, 0.95, -d / 2 + 0.02, 0.018, h - 1, 0.018);
    box('steel', -w / 4, h - 0.07, -d / 2 + 0.16, 0.018, 0.018, 0.3);
    box('steel', -w / 4, h - 0.085, -d / 2 + 0.3, 0.2, 0.014, 0.2);
    box('steel', -w / 4, 1.02, -d / 2 + 0.03, 0.26, 0.04, 0.04);
  },
  toilet: b => {
    const { w, d, h, box, soft, turn } = b;
    const back = -d / 2 + 0.09;
    soft('ceramic', 0, 0, -0.02, w * 0.62, 0.32, d * 0.62, 0.06);
    const z = d / 2 - w * 0.605;
    turn('ceramic', 0, z, [[w * 0.3, 0], [w * 0.28, 0.12], [w * 0.36, 0.26], [w * 0.48, 0.38], [w * 0.48, 0.4], [w * 0.36, 0.4], [w * 0.2, 0.24], [0, 0.22]], 1.22, 24);
    soft('ceramic', 0, 0.3, (z - d / 2 + 0.18) / 2 - 0.02, w * 0.8, 0.1, Math.max(0.1, z + d / 2 - 0.16), 0.03);
    turn('plate', 0, z, [[w * 0.49, 0.4], [w * 0.49, 0.425], [w * 0.46, 0.435], [0, 0.44]], 1.22, 24);
    soft('ceramic', 0, 0.38, back, w, h - 0.38, 0.17, 0.03);
    box('steel', 0, h, back, 0.05, 0.006, 0.05);
  },
  basin: b => {
    const { w, d, h, box, soft } = b;
    box('board', 0, 0.22, -0.02, w - 0.02, h - 0.36, d - 0.05);
    fronts({ ...b, d: d - 0.03 }, 'board', -w / 2 + 0.01, w / 2 - 0.01, 0.22, h - 0.14, w > 0.75 ? 2 : 1, 'top');
    const t = 0.05;
    soft('ceramic', 0, h - 0.14, 0, w, 0.03, d, 0.012);
    [-1, 1].forEach(k => soft('ceramic', k * (w / 2 - t / 2), h - 0.14, 0, t, 0.14, d, 0.018));
    soft('ceramic', 0, h - 0.14, d / 2 - t / 2, w, 0.14, t, 0.018);
    soft('ceramic', 0, h - 0.14, -d / 2 + 0.05, w, 0.14, 0.1, 0.018);
    tap(b, h, -d / 2 + 0.05);
    box('steel', 0, h + 0.25, -d / 2 + 0.012, w - 0.02, 0.8, 0.02);
    box('mirror', 0, h + 0.26, -d / 2 + 0.024, w - 0.04, 0.78, 0.004);
  },
  shoe: b => {
    b.box('wood', 0, 0.05, -0.01, b.w, b.h - 0.05, b.d - 0.02);
    legs(b, 'detail', 0.05, 0.03);
    fronts(b, 'board', -b.w / 2 + 0.01, b.w / 2 - 0.01, 0.07, b.h - 0.02, count(b.w, 0.5), 'top');
  },
  rug: ({ w, d, h, soft }) => soft('rug', 0, 0.001, 0, w, h, d, 0.004),
  plant: ({ w, h, turn, q, box, kit }) => {
    const r = w / 2;
    turn('ceramic', 0, 0, [[r * 0.5, 0], [r * 0.72, h * 0.28], [r * 0.64, h * 0.28], [r * 0.62, h * 0.25], [0, h * 0.25]]);
    box('wood', 0, h * 0.24, 0, 0.02, h * 0.3, 0.02);
    for (let i = 0; i < 16; i++) leaf(kit, i, r, h, q);
  },
  rad: ({ w, d, h, soft, box }) => {
    const n = count(w, 0.08);
    for (let i = 0; i < n; i++) soft('plate', -w / 2 + (w * (i + 0.5)) / n, 0, 0, w / n - 0.008, h, d, 0.018);
    [0.05, h - 0.09].forEach(y => box('plate', 0, y, 0, w - 0.02, 0.035, 0.03));
  },
  vent: ({ w, d, h, box }) => {
    box('white', 0, 0, 0, w, h, d);
    box('plate', 0, h - 0.32, d / 2 + 0.004, 0.17, 0.17, 0.008);
    for (let i = 0; i < 6; i++) box('jamb', 0, h - 0.305 + i * 0.024, d / 2 + 0.011, 0.14, 0.008, 0.008);
  },
  post: ({ w, d, h, box }) => box('white', 0, 0, 0, w, h, d)
};

function leaf(kit: Kit, i: number, r: number, h: number, q: Frame): void {
  const pen = kit.pen('item', 'leaf');
  const a = i * 2.399;
  const rise = 0.42 + ((i * 7) % 16) / 28;
  const [cx, cz] = [Math.cos(a), Math.sin(a)];
  const base = spot(q, cx * 0.015, h * (0.36 + (i % 5) * 0.045), cz * 0.015);
  const mid = spot(q, cx * r * 0.6, h * Math.min(0.97, rise + 0.02), cz * r * 0.6);
  const tip = spot(q, cx * r * 0.98, h * Math.min(1, rise - 0.03), cz * r * 0.98);
  const [sx, sz] = [-cz * r * 0.3, cx * r * 0.3];
  const l = [mid[0] + q.r[0] * sx + q.f[0] * sz, mid[1] - 0.015, mid[2] + q.r[2] * sx + q.f[2] * sz] as [number, number, number];
  const k = [mid[0] - q.r[0] * sx - q.f[0] * sz, mid[1] - 0.015, mid[2] - q.r[2] * sx - q.f[2] * sz] as [number, number, number];
  [1, -1].forEach(way => {
    const n: [number, number, number] = [-cx * 0.35 * way, 0.93 * way, -cz * 0.35 * way];
    pen.tri(base, l, mid, n);
    pen.tri(base, k, mid, n);
    pen.tri(tip, l, mid, n);
    pen.tri(tip, k, mid, n);
  });
}

export const itemFrame = (i: Pick<Item3, 'at' | 'a'>): Frame => frameAt([i.at[0], 0, i.at[1]], [-Math.sin(i.a), Math.cos(i.a)]);

export function furnish3(kit: Kit, i: Item3): void {
  const b: Bench = {
    w: i.w, d: i.d, h: i.h, q: itemFrame(i), kit,
    box: (p, ...at) => kit.pen(p === 'glass' ? 'glass' : 'item', p).box(b.q, ...at),
    soft: (p, x, y, z, w, h, d, rad) => kit.pen('item', p).soft(b.q, x, y, z, w, h, d, rad),
    turn: (p, x, z, rings, wide, sides) => kit.pen('item', p).turn(b.q, x, z, rings, wide, sides)
  };
  MAKE[i.k](b);
  if (i.k !== 'rad') blob(kit, i);
}

const SPILL = 0.22;

function blob(kit: Kit, i: Item3): void {
  const q = itemFrame(i);
  const pen = kit.pen('shade', 'shade');
  const xs = [-i.w / 2 - SPILL, -i.w / 2, i.w / 2, i.w / 2 + SPILL];
  const zs = [-i.d / 2 - SPILL, -i.d / 2, i.d / 2, i.d / 2 + SPILL];
  const dark = i.k === 'rug' ? 0.12 : 0.42;
  const tone = (a: number, b: number): number => (a > 0 && a < 3 && b > 0 && b < 3 ? dark : 0);
  for (let a = 0; a < 3; a++) {
    for (let b = 0; b < 3; b++) {
      const at = (m: number, n: number): [number, number, number] => spot(q, xs[m], 0.004, zs[n]);
      if ((a === 0 && b === 2) || (a === 2 && b === 0)) pen.quad(at(a + 1, b), at(a + 1, b + 1), at(a, b + 1), at(a, b), [0, 1, 0], [tone(a + 1, b), tone(a + 1, b + 1), tone(a, b + 1), tone(a, b)]);
      else pen.quad(at(a, b), at(a + 1, b), at(a + 1, b + 1), at(a, b + 1), [0, 1, 0], [tone(a, b), tone(a + 1, b), tone(a + 1, b + 1), tone(a, b + 1)]);
    }
  }
}
