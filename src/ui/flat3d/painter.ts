import {
  BufferGeometry, Color, DirectionalLight, DoubleSide, FrontSide, Group, InterleavedBuffer, InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  LinearSRGBColorSpace, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, NoColorSpace, PCFShadowMap, PerspectiveCamera, Plane, PMREMGenerator,
  RepeatWrapping, Scene, SphereGeometry, BufferAttribute, DataTexture, RGBAFormat, SRGBColorSpace, Vector2, Vector3, WebGLRenderer
} from 'three';
import type { Material, Texture } from 'three';
import type { Cam } from '../../core/flatcam';
import type { Layer, Paint, Piece } from '../../core/flatpen';
import type { DayTime } from '../../core/flatlight';
import type { Pattern } from './textures';
import { tanOf } from '../../core/flatcam';
import { CUT_H } from '../../core/flat3d';
import { CABLE } from '../../core/flatmesh';
import { AT, PAINTS, STRIDE } from '../../core/flatpen';
import { sunOf } from '../../core/flatlight';
import { SPAN, weave } from './textures';

const NEAR = 0.05;
const FAR = 400;
const MARK_PX = 15;
const MARK_VIEW = 44;
const MARK_M = 0.1;
const CABLE_PX = 1.6;
const GHOST = 0.2;
const GLASS_IN = 0.16;
const GLASS_OVER = 0.62;
const TRADES: readonly Paint[] = ['light', 'socket', 'power'];

export type View = 'top' | 'doll' | 'walk';

export interface Look {
  through: boolean;
  view: View;
  active: number;
  cable: boolean;
  time: DayTime;
}

export interface Place {
  x: number;
  z: number;
  a: number;
}

export interface Painter {
  load: (pieces: Piece[], span: number, north?: number) => void;
  dress: (pieces: Piece[]) => void;
  hold: (pieces: Piece[] | null) => void;
  place: (p: Place) => void;
  draw: (c: Cam, w: number, h: number, look: Look) => void;
  ease: (rough: boolean) => void;
  free: () => void;
}

export type Colors = Record<Paint | 'sky' | 'dusk' | 'ground', string>;

export function colorsOf(el: Element): Colors {
  const css = getComputedStyle(el);
  return Object.fromEntries([...PAINTS, 'sky', 'dusk', 'ground'].map(k => [k, css.getPropertyValue('--v3-' + (k === 'wood' ? 'furn' : k)).trim() || '#808080'])) as Colors;
}

interface Stuff {
  pat?: Pattern;
  rough: number;
  metal?: number;
  shine?: true;
  bump?: number;
}

const STUFF: Partial<Record<Paint, Stuff>> = {
  oak: { pat: 'planks', rough: 0.5, shine: true, bump: 0.5 }, walnut: { pat: 'planks', rough: 0.45, shine: true, bump: 0.5 }, ash: { pat: 'planks', rough: 0.55, shine: true, bump: 0.5 },
  tile: { pat: 'tiles', rough: 0.32, shine: true, bump: 0.7 }, tiles: { pat: 'tiles', rough: 0.2, shine: true, bump: 0.7 }, slate: { pat: 'stone', rough: 0.6, shine: true, bump: 0.8 }, marble: { pat: 'marble', rough: 0.16, shine: true, bump: 0.6 },
  white: { pat: 'paint', rough: 0.95, bump: 0.35 }, cream: { pat: 'paint', rough: 0.95, bump: 0.35 }, grey: { pat: 'paint', rough: 0.95, bump: 0.35 }, sage: { pat: 'paint', rough: 0.95, bump: 0.35 }, blue: { pat: 'paint', rough: 0.95, bump: 0.35 },
  facade: { pat: 'render', rough: 1, bump: 0.8 }, wood: { pat: 'grain', rough: 0.55, shine: true, bump: 0.5 }, entry: { pat: 'grain', rough: 0.5, shine: true, bump: 0.4 },
  fabric: { pat: 'cloth', rough: 1, bump: 0.8 }, linen: { pat: 'cloth', rough: 1, bump: 0.5 }, rug: { pat: 'pile', rough: 1, bump: 1 },
  board: { rough: 0.42, shine: true }, door: { pat: 'grain', rough: 0.45, shine: true, bump: 0.4 }, plate: { rough: 0.4, shine: true }, jamb: { rough: 0.6 },
  steel: { rough: 0.32, metal: 0.55, shine: true }, metal: { rough: 0.45, metal: 0.6, shine: true }, mirror: { rough: 0.03, metal: 1, shine: true },
  ceramic: { rough: 0.1, shine: true }, screen: { rough: 0.12, shine: true }, glass: { rough: 0.04, shine: true }, water: { rough: 0.05, shine: true }, leaf: { rough: 0.7 }, detail: { rough: 0.6 }
};

interface Sky {
  sun: string;
  power: number;
  day: string;
  dayK: number;
  eveK: number;
  back: number;
}

const SKY: Record<DayTime, Sky> = {
  morning: { sun: '#FFE2B8', power: 3.4, day: '#FFF6EA', dayK: 2.2, eveK: 0, back: 1 },
  day: { sun: '#FFF6E8', power: 3.6, day: '#FFFDF8', dayK: 2.5, eveK: 0, back: 1 },
  evening: { sun: '#FFC58A', power: 0, day: '#8FA3CC', dayK: 0.34, eveK: 1.35, back: 0.2 }
};
const LAMP = '#FFEDD6';

const HEAD = `attribute vec3 aCtr;attribute vec2 aHost;attribute vec4 aMore;attribute vec2 aBake;
uniform vec3 uEye;uniform float uAll;uniform float uGrow;uniform float uWire;
varying vec2 vBake;varying float vAo;varying float vLine;varying vec2 vWorld;`;

const MOVE = `
vBake=aBake;vAo=aMore.w;vLine=aMore.x;
float eyeFar=distance(uEye,aCtr);float eyeSide=dot(uEye.xz-aCtr.xz,aHost);
if(aMore.y>2.5)transformed.y=mix(.014+transformed.y*.004,transformed.y,smoothstep(0.,.5,uAll>.5?1.:eyeSide));
else if(aMore.y>1.5)transformed.y=mix(.012,transformed.y,smoothstep(0.,.5,uAll>.5?1.:eyeSide));
else if(aMore.y>0.)transformed=aCtr+(transformed-aCtr)*max(1.,mix(1.,uGrow*eyeFar,aMore.y));
else if(aMore.y<0.)transformed+=normal*max(0.,uWire*distance(uEye,transformed)-${CABLE});
bool gone=uAll<.5&&dot(aHost,aHost)>.1&&eyeSide<=0.&&aMore.y<1.5;`;

const LIGHT = `
#if defined( RE_IndirectDiffuse )
irradiance += (mix(vBake.x,.62+.38*vAo,uOpen)*uDay + mix(vBake.y,.5,uOpen*.6)*uEve)*vAo*PI;
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )*vAo*clamp(dot(mix(vBake,vec2(.8,.5),uOpen),uShine),.05,1.3);
#endif`;

export function makePainter(cv: HTMLCanvasElement, colors: Colors): Painter | null {
  const probe = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!probe) return null;
  const gl = new WebGLRenderer({ canvas: cv, context: probe });
  gl.outputColorSpace = SRGBColorSpace;
  gl.toneMapping = NeutralToneMapping;
  gl.localClippingEnabled = true;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = PCFShadowMap;
  gl.shadowMap.autoUpdate = false;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const pixels = small ? 512 : 1024;

  const u = {
    uEye: { value: new Vector3() }, uAll: { value: 0 }, uGrow: { value: 0 }, uWire: { value: 0 }, uOpen: { value: 0 }, uActive: { value: -1 },
    uDay: { value: new Color() }, uEve: { value: new Color() }, uShine: { value: new Vector2(1, 0) }, uCalm: { value: new Color(colors.top) }
  };
  const scene = new Scene();
  const cam = new PerspectiveCamera();
  cam.rotation.order = 'YXZ';
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1536 : 2048, small ? 1536 : 2048);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.014;
  sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);

  const skin = new Map<Pattern, { map: Texture; bump: Texture }>();
  const texture = (data: Uint8Array, size: number, color: boolean): Texture => {
    const t = new DataTexture(data, size, size, RGBAFormat);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    t.colorSpace = color ? LinearSRGBColorSpace : NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const cover = (pat: Pattern): { map: Texture; bump: Texture } => {
    const was = skin.get(pat);
    if (was) return was;
    const { size, map, bump } = weave(pat, pat === 'paint' || pat === 'render' ? 256 : pat === 'planks' ? pixels : 512);
    const got = { map: texture(map, size, true), bump: texture(bump, size, false) };
    [got.map, got.bump].forEach(t => t.repeat.setScalar(1 / SPAN[pat]));
    skin.set(pat, got);
    return got;
  };

  const room = (): Texture => {
    const inner = new Scene();
    const ball = new SphereGeometry(10, 24, 16);
    const tone = new Float32Array(ball.attributes.position.count * 3);
    for (let i = 0; i < ball.attributes.position.count; i++) {
      const [x, y, z] = [ball.attributes.position.getX(i) / 10, ball.attributes.position.getY(i) / 10, ball.attributes.position.getZ(i) / 10];
      const window = Math.abs(y - 0.15) < 0.35 && Math.abs(Math.abs(Math.atan2(z, x)) - 1.4) < 0.45 ? 2.4 : 0;
      const v = 0.42 + y * 0.3 + window;
      tone.set([v, v * 0.985, v * 0.96], i * 3);
    }
    ball.setAttribute('color', new BufferAttribute(tone, 3));
    const paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
    inner.add(new Mesh(ball, paint));
    const made = new PMREMGenerator(gl);
    const got = made.fromScene(inner, 0.02).texture;
    made.dispose();
    ball.dispose();
    paint.dispose();
    return got;
  };
  const gleam = room();

  const dome = new Mesh(new SphereGeometry(180, 32, 24), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, depthWrite: false, toneMapped: false }));
  dome.renderOrder = -1;
  scene.add(dome);
  const paintDome = (time: DayTime): void => {
    const p = dome.geometry.attributes.position;
    const [high, low, land] = [new Color(time === 'evening' ? colors.dusk : '#9CC3E6'), new Color(time === 'morning' ? '#F7E3C8' : time === 'evening' ? '#8A7A8C' : colors.sky), new Color(colors.ground)];
    if (time === 'evening') land.multiplyScalar(0.22);
    const c = new Color();
    const out = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 180;
      if (y < 0) c.copy(low).lerp(land, Math.min(1, -y * 9));
      else c.copy(low).lerp(high, Math.min(1, y * 1.8));
      out.set([c.r, c.g, c.b], i * 3);
    }
    dome.geometry.setAttribute('color', new BufferAttribute(out, 3));
  };

  const mats = new Map<string, MeshStandardMaterial | MeshBasicMaterial>();
  const material = (layer: Layer, paint: Paint, loose = false): MeshStandardMaterial | MeshBasicMaterial => {
    const wall = layer === 'wall';
    const key = (loose ? 'g-' : wall ? 'w-' : layer === 'shade' ? 's-' : layer === 'cut' ? 'c-' : '') + paint;
    const was = mats.get(key);
    if (was) return was;
    const s = STUFF[paint] ?? { rough: 0.85 };
    const flat = layer === 'shade' || layer === 'cut';
    const tex = s.pat ? cover(s.pat) : null;
    const m = flat
      ? new MeshBasicMaterial({ color: colors[paint], transparent: layer === 'shade', depthWrite: layer !== 'shade', toneMapped: layer !== 'cut' })
      : new MeshStandardMaterial({
        color: colors[paint], roughness: s.rough, metalness: s.metal ?? 0, side: layer === 'glass' ? DoubleSide : FrontSide,
        ...(tex ? { map: tex.map, normalMap: tex.bump, normalScale: new Vector2(s.bump ?? 1, s.bump ?? 1) } : {}),
        ...(s.shine ? { envMap: gleam, envMapIntensity: paint === 'mirror' ? 0.5 : 1 } : {}),
        ...(paint === 'glass' ? { transparent: true, opacity: GLASS_IN, depthWrite: false } : {}),
        ...(paint === 'lamp' ? { emissive: LAMP, emissiveIntensity: 0 } : {})
      });
    if (!loose && (layer === 'ceil' || layer === 'cap' || wall)) m.shadowSide = DoubleSide;
    m.onBeforeCompile = p => {
      Object.assign(p.uniforms, u);
      p.vertexShader = HEAD + '\n' + p.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>' + MOVE)
        .replace('#include <project_vertex>', '#include <project_vertex>\nif(gone)gl_Position=vec4(2.,2.,2.,1.);');
      p.fragmentShader = 'varying vec2 vBake;varying float vAo;varying float vLine;uniform float uActive;uniform float uOpen;uniform vec3 uDay;uniform vec3 uEve;uniform vec2 uShine;uniform vec3 uCalm;\n' + p.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\nif(uActive>-.5&&vLine>-.5&&abs(vLine-uActive)>.5)diffuseColor.rgb=mix(diffuseColor.rgb,uCalm,.78);' + (layer === 'shade' ? 'diffuseColor.a=vAo;' : ''))
        .replace('#include <lights_fragment_maps>', LIGHT);
    };
    m.customProgramCacheKey = () => (layer === 'shade' ? 'shade' : 'v3');
    mats.set(key, m);
    return m;
  };

  const LAYER: Partial<Record<Layer, { cast?: true; get?: true; order?: number }>> = {
    floor: { get: true }, wall: { cast: true, get: true }, ceil: { cast: true }, cap: { cast: true }, join: {}, item: { cast: true, get: true }, glass: { order: 3 }, shade: { order: 1 }, mark: { get: true }
  };
  const main = new Group();
  const goods = new Group();
  const held = new Group();
  scene.add(main, goods, held);
  const clear = (g: Group): void => {
    g.children.forEach(c => { if (c instanceof Mesh) (c.geometry as BufferGeometry).dispose(); });
    g.clear();
  };
  const fill = (g: Group, pieces: Piece[]): void => {
    clear(g);
    pieces.forEach(p => {
      const buf = new InterleavedBuffer(p.data, STRIDE);
      const geo = new BufferGeometry();
      ([['position', 3, AT.pos], ['normal', 3, AT.normal], ['aCtr', 3, AT.ctr], ['aHost', 2, AT.host], ['uv', 2, AT.uv], ['aMore', 4, AT.extra], ['aBake', 2, AT.bake]] as const)
        .forEach(([name, size, off]) => geo.setAttribute(name, new InterleavedBufferAttribute(buf, size, off)));
      const mesh = new Mesh(geo, material(p.layer, p.paint, g !== main));
      const how = LAYER[p.layer] ?? {};
      mesh.frustumCulled = false;
      mesh.castShadow = how.cast === true && p.paint !== 'glass';
      mesh.receiveShadow = how.get === true;
      mesh.renderOrder = how.order ?? 0;
      mesh.userData.layer = p.layer;
      mesh.userData.tint = p.layer === 'mark' && TRADES.includes(p.paint);
      if (p.layer === 'cut') mesh.position.y = CUT_H - 0.004;
      g.add(mesh);
    });
    stale = true;
  };

  const slice = new Plane(new Vector3(0, -1, 0), CUT_H);
  let stale = true;
  let span = 10;
  let north = 0;
  let last = '';
  let size = '';

  const relight = (look: Look): void => {
    const s = SKY[look.time];
    const over = look.view !== 'walk';
    const [x, y, z] = look.view === 'top' ? [-0.16, 0.97, 0.16] : over ? [-0.42, 0.82, 0.38] : sunOf(look.time, north);
    const far = span * 0.8 + 4;
    sun.position.set(x * far * 2, y * far * 2, z * far * 2);
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();
    const c = sun.shadow.camera;
    c.left = c.bottom = -span / 2 - 1.5;
    c.right = c.top = span / 2 + 1.5;
    c.near = far * 2 - span;
    c.far = far * 2 + span;
    c.updateProjectionMatrix();
    sun.color.set(over && look.time !== 'morning' ? '#FFF6E8' : s.sun);
    sun.intensity = over ? (look.time === 'evening' ? 0.25 : 2.1) : s.power;
    u.uDay.value.set(s.day).multiplyScalar(over && look.time !== 'evening' ? 0.86 : s.dayK * 0.62);
    u.uEve.value.set(LAMP).multiplyScalar(s.eveK);
    u.uShine.value.set(s.dayK * 0.62, s.eveK);
    u.uOpen.value = over ? (look.time === 'evening' ? 0.35 : 0.72) : 0;
    const lamp = mats.get('lamp');
    if (lamp instanceof MeshStandardMaterial) lamp.emissiveIntensity = look.time === 'evening' ? 2.2 : 0.12;
    paintDome(look.time);
    dome.visible = !over;
    scene.background = over ? new Color(look.time === 'evening' ? colors.dusk : colors.sky) : null;
  };

  return {
    load: (pieces, wide, turn = 0) => {
      span = wide;
      north = turn;
      fill(main, pieces);
      last = '';
    },
    dress: pieces => fill(goods, pieces),
    hold: pieces => {
      if (pieces) fill(held, pieces);
      else clear(held);
      stale = true;
    },
    place: p => {
      held.position.set(p.x, 0, p.z);
      held.rotation.y = -p.a;
      stale = true;
    },
    ease: rough => {
      gl.shadowMap.type = PCFShadowMap;
      if (rough && sun.shadow.mapSize.x > 1024) {
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        stale = true;
      }
    },
    draw: (c, w, h, look) => {
      const now = [cv.width, cv.height].join();
      if (now !== size) {
        size = now;
        gl.setPixelRatio(1);
        gl.setSize(cv.width, cv.height, false);
      }
      const mood = [look.view, look.time, look.through].join();
      const over = look.view !== 'walk';
      if (mood !== last) {
        last = mood;
        relight(look);
        const pane = mats.get('glass');
        if (pane) pane.opacity = over ? GLASS_OVER : GLASS_IN;
        mats.forEach((m, key) => {
          if (!key.startsWith('w-')) return;
          m.transparent = look.through;
          m.opacity = look.through ? GHOST : 1;
          m.depthWrite = !look.through;
          m.needsUpdate = true;
        });
        stale = true;
      }
      [main, goods, held].forEach(g => g.children.forEach(m => {
        const layer = m.userData.layer as Layer;
        m.visible = layer === 'wire' || m.userData.tint ? look.cable : layer === 'cut' ? look.view === 'top' && !look.through : layer === 'join' ? over && !look.through : layer === 'cap' ? !look.through : layer === 'ceil' ? !over : true;
      }));
      const cuts = look.view === 'top' ? [slice] : null;
      mats.forEach((m, key) => { if (!key.startsWith('g-')) m.clippingPlanes = cuts; });
      const [, ty] = tanOf(c.fov, w / h);
      const px = (2 * ty) / h;
      cam.fov = (Math.atan(ty) * 360) / Math.PI;
      cam.aspect = w / h;
      cam.near = over ? Math.max(0.1, c.eye[1] - 12) : NEAR;
      cam.far = over ? c.eye[1] * 3 + 60 : FAR;
      cam.position.set(...c.eye);
      cam.rotation.set(c.pitch, -c.yaw, 0);
      cam.updateProjectionMatrix();
      dome.position.copy(cam.position);
      u.uEye.value.set(...c.eye);
      u.uAll.value = look.through || !over || look.view === 'top' ? 1 : 0;
      u.uActive.value = look.active;
      u.uGrow.value = over && look.cable ? (Math.min(MARK_PX, Math.min(w, h) / MARK_VIEW) * px) / MARK_M : 0;
      u.uWire.value = over ? CABLE_PX * px : 0;
      gl.shadowMap.needsUpdate = stale;
      stale = false;
      gl.render(scene, cam);
    },
    free: () => {
      [main, goods, held].forEach(clear);
      mats.forEach((m: Material) => m.dispose());
      skin.forEach(t => {
        t.map.dispose();
        t.bump.dispose();
      });
      gleam.dispose();
      dome.geometry.dispose();
      dome.material.dispose();
      sun.shadow.map?.dispose();
      gl.dispose();
    }
  };
}
