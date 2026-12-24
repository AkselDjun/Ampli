import type { Cam } from '../../core/flatcam';
import { axesOf, tanOf } from '../../core/flatcam';
import type { FlatMesh, Paint, Part } from '../../core/flatmesh';
import { CABLE, PAINTS, STRIDE } from '../../core/flatmesh';

const NEAR = 0.04;
const FAR = 250;
const MARK_PX = 15;
const MARK_VIEW = 44;
const MARK_M = 0.1;
const CABLE_PX = 1.6;
const GHOST = 0.2;

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec3 c;layout(location=3) in vec2 h;layout(location=4) in vec4 e;
uniform mat4 M;uniform vec3 E;uniform float T;uniform float G;uniform float C;
out vec3 w;out vec3 m;flat out int k;out float s;flat out float l;
void main(){
float d=distance(E,c);vec3 q=p;vec2 to=E.xz-c.xz;float f=dot(to,h);
if(e.w>1.5)q.y=mix(.012,p.y,smoothstep(0.,.5,f));
else if(e.w>0.)q=c+(p-c)*max(1.,mix(1.,G*d,e.w));
else if(e.w<0.)q=p+n*max(0.,C*distance(E,p)-${CABLE});
w=q;m=n;k=int(e.x+.5);s=e.y;l=e.z;
bool off=dot(h,h)>.1&&T<.5&&f<=0.&&e.w<1.5;
gl_Position=off?vec4(2.,2.,2.,1.):M*vec4(q,1.);
}`;

const FRAG = `#version 300 es
precision highp float;precision highp int;
in vec3 w;in vec3 m;flat in int k;in float s;flat in float l;
uniform vec3 P[${PAINTS.length}];uniform float A;uniform float O;uniform float D;uniform vec3 B;
out vec4 o;
float seam(vec2 v){vec2 a=fwidth(v);vec2 g=abs(fract(v-.5)-.5);vec2 r=1.-smoothstep(a*.4,a*1.4+.006,g);float fade=1.-smoothstep(.12,.45,max(a.x,a.y));return max(r.x,r.y)*fade;}
void main(){
vec3 c=P[k];
if(D>.5){o=vec4(0.,0.,0.,s);return;}
if(k==1){vec2 v=vec2(w.x/1.2,w.z/.16);v.x+=fract(floor(v.y)*.37);float r=fract(sin(dot(floor(v),vec2(12.9,78.2)))*4375.5);c*=(.95+.08*r)*(1.-.16*seam(v));}
if(k==2)c*=1.-.14*seam(w.xz/.3);
float a=O;
if(k==6)a=.35;
if(k!=11){vec3 t=normalize(m);c*=.8+.14*max(0.,dot(t,normalize(vec3(.45,.75,.55))))+.07*max(0.,dot(t,normalize(vec3(-.8,.3,-.2))));c*=s;}
if(A>=0.&&l>-.5&&abs(l-A)>.5)c=mix(c,B,.78);
o=vec4(c,a);
}`;

export interface Look {
  through: boolean;
  inside: boolean;
  active: number;
  cable: boolean;
}

export interface Painter {
  load: (m: FlatMesh) => void;
  draw: (c: Cam, w: number, h: number, look: Look) => void;
  free: () => void;
}

type Colors = Record<Paint | 'sky', string>;

const TOKEN: Colors = {
  wall: '--v3-wall', wood: '--v3-wood', tile: '--v3-tile', ceil: '--v3-ceil',
  top: '--v3-top', jamb: '--v3-jamb', glass: '--v3-glass', door: '--v3-door',
  groove: '--v3-groove', plate: '--v3-plate', detail: '--v3-detail', lamp: '--v3-lamp',
  light: '--v3-light', socket: '--v3-socket', power: '--v3-power', main: '--v3-main',
  sky: '--v3-sky'
};

export const rgbOf = (hex: string): [number, number, number] => {
  const v = /^#([0-9a-f]{6})$/i.exec(hex.trim())?.[1];
  const n = v ? parseInt(v, 16) : 0x808080;
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function colorsOf(el: Element): Colors {
  const css = getComputedStyle(el);
  return Object.fromEntries([...PAINTS, 'sky' as const].map(k => [k, css.getPropertyValue(TOKEN[k])])) as Colors;
}

export function matrixOf(c: Cam, aspect: number): Float32Array {
  const { r, u, f } = axesOf(c.yaw, c.pitch);
  const [tx, ty] = tanOf(c.fov, aspect);
  const [a, b] = [(FAR + NEAR) / (FAR - NEAR), (2 * FAR * NEAR) / (FAR - NEAR)];
  const out = new Float32Array(16);
  const at = [r, u, f].map(v => v[0] * c.eye[0] + v[1] * c.eye[1] + v[2] * c.eye[2]);
  for (let i = 0; i < 3; i++) {
    out[i * 4] = r[i] / tx;
    out[i * 4 + 1] = u[i] / ty;
    out[i * 4 + 2] = f[i] * a;
    out[i * 4 + 3] = f[i];
  }
  out[12] = -at[0] / tx;
  out[13] = -at[1] / ty;
  out[14] = -at[2] * a - b;
  out[15] = -at[2];
  return out;
}

function build(gl: WebGL2RenderingContext): WebGLProgram | null {
  const prog = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const sh = gl.createShader(kind);
    if (!sh) return null;
    gl.shaderSource(sh, text);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
    gl.deleteShader(sh);
  }
  gl.linkProgram(prog);
  return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
}

interface Piece {
  vao: WebGLVertexArrayObject;
  buf: WebGLBuffer;
  n: number;
}

export function makePainter(cv: HTMLCanvasElement, colors: Colors): Painter | null {
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
  const prog = gl && build(gl);
  if (!gl || !prog) return null;
  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, name);
  const u = { M: at('M'), E: at('E'), T: at('T'), G: at('G'), C: at('C'), P: at('P'), A: at('A'), O: at('O'), D: at('D'), B: at('B') };
  const sky = rgbOf(colors.sky);
  const paints = new Float32Array(PAINTS.flatMap(k => rgbOf(colors[k])));
  const calm = rgbOf(colors.top);
  let pieces: Partial<Record<keyof FlatMesh, Piece>> = {};

  const drop = (): void => {
    Object.values(pieces).forEach(q => {
      gl.deleteVertexArray(q.vao);
      gl.deleteBuffer(q.buf);
    });
    pieces = {};
  };
  const upload = (part: Part): Piece => {
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, part.data, gl.STATIC_DRAW);
    let off = 0;
    [3, 3, 3, 2, 4].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, off * 4);
      off += size;
    });
    gl.bindVertexArray(null);
    return { vao, buf, n: part.n };
  };
  const show = (k: keyof FlatMesh): void => {
    const q = pieces[k];
    if (!q?.n) return;
    gl.bindVertexArray(q.vao);
    gl.drawArrays(gl.TRIANGLES, 0, q.n);
  };
  const glassy = (on: boolean): void => {
    (on ? gl.enable : gl.disable).call(gl, gl.BLEND);
    gl.depthMask(!on);
  };

  return {
    load: mesh => {
      drop();
      (Object.keys(mesh) as (keyof FlatMesh)[]).forEach(k => { pieces[k] = upload(mesh[k]); });
    },
    draw: (c, w, h, look) => {
      const px = (2 * tanOf(c.fov, w / h)[1]) / h;
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(...sky, 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(u.M, false, matrixOf(c, w / h));
      gl.uniform3f(u.E, ...c.eye);
      gl.uniform1f(u.T, look.through ? 1 : 0);
      gl.uniform1f(u.G, look.inside ? 0 : (Math.min(MARK_PX, Math.min(w, h) / MARK_VIEW) * px) / MARK_M);
      gl.uniform1f(u.C, look.inside ? 0 : CABLE_PX * px);
      gl.uniform3fv(u.P, paints);
      gl.uniform3f(u.B, ...calm);
      gl.uniform1f(u.A, look.active);
      gl.uniform1f(u.O, 1);
      gl.uniform1f(u.D, 0);
      glassy(false);
      show('body');
      if (!look.through) show('walls');
      if (!look.inside) show('tops');
      glassy(true);
      gl.uniform1f(u.D, 1);
      show('shades');
      gl.uniform1f(u.D, 0);
      glassy(false);
      show('things');
      if (look.cable) show('wires');
      glassy(true);
      if (look.through) {
        gl.uniform1f(u.O, GHOST);
        show('walls');
        gl.uniform1f(u.O, 1);
      }
      show('glass');
      glassy(false);
      gl.bindVertexArray(null);
    },
    free: () => {
      drop();
      gl.deleteProgram(prog);
    }
  };
}
