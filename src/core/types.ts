import type { Pay } from './paydata';
import type { Visit } from './visits';
import type { Walls } from './walls';
import type { Extra, Order } from './changes';
import type { Walk } from './walk';
import type { Call, Grid } from './svcdata';
import type { WorkQty } from './labor';
import type { Weak, WeakCalc } from './weak';
import type { FloorRoom } from './floor';
import type { House } from './house';
import type { Note } from './notes';
import type { Sent } from './sent';
import type { Deal } from './deal';
import type { Live, PassLink } from './links';
import type { PriceAsk } from './asks';
import type { LogEntry } from './worklog';
import type { Signs } from './signs';
import type { PlanRun, SitePlan } from './planpoints';
import type { TeamShare } from './team';
import type { Part } from './partdata';

export type DemoKind = 'house' | 'flat' | 'part';
export type LineType = 'light' | 'socket' | 'power';
export type Phase = 'L1' | 'L2' | 'L3' | '3';
export type Status = 'ok' | 'warn' | 'bad';
export type Num = number | string;
export type BoxType = 'brick' | 'gkl' | 'surface';
export type InCable = 'vvg' | 'frls' | 'nym';
export type AfddMode = 'off' | 'sock' | 'all';
export type LineProt = 'rcd' | 'rcbo';

export interface Appliance {
  id: string;
  name: string;
  w: Num;
  n: Num;
  br?: Num;
  m?: Num;
  cos?: Num;
  alt?: boolean;
}

export interface RoomApp {
  id: string;
  name: string;
  w: Num;
  n: Num;
  tag: 'l' | 's' | 'p';
}

export interface Room {
  id: string;
  name: string;
  kitchen?: boolean;
  apps: RoomApp[];
}

export interface Meas {
  zs?: Num;
  ins?: Num;
  leak?: Num;
  rcd?: Num;
}

export type PhotoTag = 'before' | 'after' | 'plate' | 'meas' | 'wall' | 'old';

export interface Trace {
  pts: number[];
  note: string;
}

export interface WallRef {
  pts: number[];
  w: number;
  h: number;
  up?: number;
  side?: number;
}

export interface Photo {
  id: string;
  tag: PhotoTag;
  line: string;
  note: string;
  at: number;
  traces?: Trace[];
  ref?: WallRef;
}

export interface Proto {
  date: string;
  device: string;
  by: string;
}

export interface Acts {
  start: string;
  end: string;
  warranty: number;
  recheck?: number;
}

export type OldSign = 'heat' | 'crumble' | 'twist' | 'trip';

export type ObsLevel = 'now' | 'fix' | 'adv' | 'check';

export interface OldObs {
  id: string;
  where: string;
  text: string;
  lvl: ObsLevel;
}

export interface OldWiring {
  metal: 'cu' | 'al' | '';
  sec: number;
  pe: 'yes' | 'no' | 'jumper' | '';
  net: 'tncs' | 'tnc' | '';
  panel: 'fuse' | 'old' | 'mod' | '';
  ins: string;
  age: string;
  signs: OldSign[];
  obs?: OldObs[];
}

export type RcdType = 'AC' | 'A' | 'F' | 'B';
export type Poles = '1P' | '1P+N' | '2P' | '3P' | '3P+N' | '4P';

export interface DevSet {
  curve?: 'B' | 'C' | 'D';
  In?: number;
  poles?: Poles;
  icu?: number;
  rt?: RcdType;
  brand?: string;
}

export interface UzoSet {
  rt?: RcdType;
  sel?: boolean;
  In?: number;
  brand?: string;
}

export interface Line {
  id: string;
  name: string;
  type: LineType;
  phase: Phase;
  wet?: boolean;
  out?: boolean;
  meas?: Meas;
  zone?: string;
  sockets?: Num;
  perSocket?: Num;
  len: Num;
  lenTyp?: true;
  byPlan?: PlanRun;
  apps: Appliance[];
  prio?: 'p' | 's';
  prot?: LineProt;
  dev?: DevSet;
  notes?: Note[];
  have?: HaveKey[];
  board?: string;
  feed?: Board;
}

export interface Board {
  prot?: LineProt;
  ko?: Num;
  box?: BoxType;
  vr?: true;
  spd?: true;
  away?: true;
  haveBox?: true;
  haveIn?: true;
  uzoSet?: Record<string, UzoSet>;
}

export type HaveKey = 'dev' | 'cab';

export interface Cfg {
  supply: Num;
  method: string;
  drop: Num;
  ko: Num;
  k: Num;
  alloc: Num;
  minS: string;
  zs: Num;
  feeder: Num;
  prot?: string;
  box?: string;
  inCable?: string;
  spd?: string;
  vr?: string;
  afdd?: string;
  margin?: Num;
  grpCable?: string;
  obj?: string;
  sip?: Num;
  rz?: Num;
  uzoSet?: Record<string, UzoSet>;
  haveBox?: string;
  haveIn?: string;
  walls?: string;
}

export type Region = 'minsk' | 'center' | 'town' | 'village';

export interface Market {
  ref?: true;
  region?: Region;
}

export interface Project {
  schema?: number;
  id: string;
  name: string;
  address: string;
  client: string;
  author: string;
  created: number;
  updated: number;
  sample: boolean;
  demo?: DemoKind;
  cfg: Cfg;
  lines: Line[];
  checks?: Record<string, boolean>;
  proto?: Proto;
  rooms?: Room[];
  photos?: Photo[];
  work?: WorkQty;
  acts?: Acts;
  old?: OldWiring;
  weak?: Weak;
  floor?: FloorRoom[];
  stage?: number;
  sent?: Sent;
  opt?: string[];
  deal?: Deal;
  signs?: Signs;
  market?: Market;
  extras?: Extra[];
  orders?: Order[];
  walk?: Walk;
  call?: Call;
  grid?: Grid;
  archived?: number;
  normsOk?: number;
  nudged?: number;
  live?: Live;
  signCode?: string;
  pass?: PassLink;
  asks?: PriceAsk[];
  log?: LogEntry[];
  plan?: SitePlan;
  show3d?: true;
  pay?: Pay;
  visits?: Visit[];
  team?: TeamShare;
  part?: Part;
}

export interface Content {
  sample: boolean;
  cfg: Cfg;
  lines: Line[];
  floor?: FloorRoom[];
  weak?: Weak;
}

export interface CfgN {
  supply: 1 | 3;
  method: 'wall' | 'open';
  drop: number;
  ko: number;
  k: number;
  alloc: number;
  safe: boolean;
  zs: number;
  feeder: number;
  rcdMode: boolean;
  box: BoxType;
  boxAuto: boolean;
  inCable: InCable;
  spd: boolean;
  vr: boolean;
  afdd: AfddMode;
  margin: number;
  grpCable: InCable;
  house: boolean;
  sip: number;
  rz: number | null;
  sn2?: boolean;
  out10?: boolean;
  light?: boolean;
  uzoSet?: Record<string, UzoSet>;
  haveBox: boolean;
  haveIn: boolean;
  walls: Walls;
  sub?: SubInput;
}

export interface SubInput {
  name: string;
  away: boolean;
  In: number | null;
  S: number | null;
  drop: number;
}

export interface LineResult {
  limit: number;
  pInst: number;
  pd: number;
  I: number;
  three: boolean;
  len: number;
  cos: number;
  load: number;
  cab: string;
  notes: string[];
  tips: string[];
  status: Status;
  rcd: boolean;
  rcbo: boolean;
  rcdA: boolean;
  rcdT: RcdType;
  poles: Poles;
  icu: number | null;
  brand: string;
  arc: boolean;
  zone: string;
  uzo: number | null;
  cable: number;
  sockets: number;
  ma: number;
  curve: string;
  In: number | null;
  S: number | null;
  drop: number;
  empty: boolean;
  mod: number;
  ik: number;
  ikNeed: number;
  ikSrc: 'calc' | 'meas';
  zsMeas: number | null;
  measTip?: string;
  insMeas: number | null;
  leakMeas: number | null;
  rcdMeas: number | null;
  rcdLim: number;
  leakLim: number;
  leakEst: number;
}

export interface Device {
  kind: 'in' | 'rcd' | 'uzo' | 'mcb' | 'spd' | 'vr' | 'prio';
  mod: number;
  label: string;
  sub: string;
  ma?: number;
  title: string;
  lid?: string;
  zone?: string;
  ph?: Phase;
  st?: Status;
  arc?: boolean;
}

export interface Row {
  l: Line;
  r: LineResult;
}

export interface Phases {
  L1: number;
  L2: number;
  L3: number;
}

export interface Uzo {
  zone: string;
  In: number;
  ma: number;
  four: boolean;
  typeA: boolean;
  rt: RcdType;
  sel: boolean;
  brand: string;
  groups: number[];
  leak: number;
  sumIn: number;
  load: number;
  tips: string[];
}

export interface Calc {
  c: CfgN;
  rows: Row[];
  sumInst: number;
  P: number;
  Itot: number;
  phases: Phases | null;
  imb: number;
  inIn: number | null;
  inS: number | null;
  devs: Device[];
  modSum: number;
  size: number;
  placed: number;
  fits: boolean;
  issues: number;
  inStep: number;
  hint3: boolean;
  uzos: Uzo[];
  boxes: number;
  weak?: WeakCalc;
  floor?: FloorRoom[];
  house?: House;
  prio?: { p: number[]; s: number[] };
  subs?: SubCalc[];
}

export interface SubCalc {
  l: Line;
  a: Calc;
}

export interface SpecItem {
  name: string;
  qty: string;
  note: string;
  n: number | null;
  unit: string;
}
