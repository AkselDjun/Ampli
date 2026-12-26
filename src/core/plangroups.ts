import type { Line, Room } from './types';
import type { SitePlan } from './planpoints';
import type { FillMiss } from './planfill';
import { isPlainName } from './roomplan';
import type { AppDef } from './plan';
import { DEFS, EXTRAS, ROOMS_ZONE, mk, zoneLines } from './plan';
import type { RoomKind } from './roomkinds';
import { kindOf, plainText } from './roomkinds';
import { isWetRoom } from './wet';

export interface Gear {
  id: string;
  name: string;
  room: string;
}

const WASHING: readonly RoomKind[] = ['laundry', 'bath', 'toilet', 'wc'];
const COOK: readonly RoomKind[] = ['kitchen', 'kl'];
const GEAR: [string, readonly RoomKind[], RegExp?][] = [
  ['hob', COOK, /(?<![а-яё])варочн|электроплит|индукц/],
  ['oven', COOK],
  ['dish', COOK],
  ['wash', WASHING],
  ['heater', ['boiler', 'bath', 'toilet', 'laundry', 'wc']],
  ['floor', ['bath', 'toilet']],
  ['ac', ['living', 'kl', 'bedroom', 'room']]
];
const ANY_SOCKET: AppDef[] = [['Розетка', 500, 's']];

const roomsOf = (plan: SitePlan): string[] => plan.levels.flatMap(lv => (lv.rooms ?? []).map(r => r.name).filter(n => !isPlainName(n)));

export function gearFor(plan: SitePlan, lines: Line[]): Gear[] {
  const rooms = roomsOf(plan);
  const said = plainText(lines.map(l => [l.name, ...l.apps.map(a => a.name)].join(', ')).join('; '));
  return GEAR.flatMap(([id, kinds, rx]): Gear[] => {
    const ex = EXTRAS.find(x => x.id === id);
    if (!ex || (rx ?? ex.rx).test(said)) return [];
    const kind = kinds.find(k => rooms.some(n => kindOf(n) === k));
    const room = rooms.find(n => kindOf(n) === kind);
    return room ? [{ id, name: ex.name, room }] : [];
  });
}

const cooking = (name: string): boolean => COOK.includes(kindOf(name));

export function groupsFor(plan: SitePlan, lines: Line[], miss: FillMiss[], gear: string[], house: boolean): Line[] {
  const rooms = new Map<string, Room>();
  const roomOf = (name: string): Room => {
    const was = rooms.get(name);
    if (was) return was;
    const r = mk(name, [], cooking(name));
    rooms.set(name, r);
    return r;
  };
  const push = (name: string, defs: AppDef[]): void => { roomOf(name).apps.push(...mk(name, defs).apps); };
  roomsOf(plan).forEach(name => {
    const all = DEFS[kindOf(name)];
    const lacks = (what: FillMiss['what']): boolean => !!miss.some(m => m.what === what && m.room === name) && !rooms.get(name)?.apps.some(a => a.tag === (what === 'light' ? 'l' : 's'));
    if (lacks('light')) push(name, all.filter(d => d[2] === 'l'));
    if (lacks('socket')) {
      const own = all.filter(d => d[2] === 's');
      push(name, own.length ? own : ANY_SOCKET);
    }
  });
  gearFor(plan, lines).filter(g => gear.includes(g.id)).forEach(g => {
    const ex = EXTRAS.find(x => x.id === g.id);
    if (ex) push(g.room, [[ex.name, ex.w, 'p']]);
  });
  const all = [...rooms.values()];
  const dry = lines.filter(l => !l.feed && !l.out && !l.wet && !isWetRoom(l.zone) && l.zone?.trim());
  const byRoom = dry.length > 0 && !dry.some(l => l.zone === ROOMS_ZONE);
  if (!byRoom) return zoneLines(all, house);
  return all.flatMap(r => zoneLines([r], house).map(l => (l.zone === ROOMS_ZONE ? { ...l, zone: r.name } : l)));
}
