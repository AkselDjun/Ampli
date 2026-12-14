import { isSignImage } from './signs';

export type ExecKind = 'self' | 'ip' | 'org';

export interface Tool {
  id: string;
  name: string;
  serial: string;
  until: string;
}

export interface Profile {
  kind: ExecKind;
  name: string;
  post: string;
  company: string;
  unp: string;
  phone: string;
  email: string;
  msg: string;
  address: string;
  iban: string;
  bank: string;
  bic: string;
  logo: string;
  sign: string;
  stamp: string;
  tools: Tool[];
  measBy: string;
  warranty: number;
  recheck: number;
}

export type ProfileField = Exclude<keyof Profile, 'kind' | 'logo' | 'sign' | 'stamp' | 'tools' | 'warranty' | 'recheck'>;

export const EXEC_KINDS: ExecKind[] = ['self', 'ip', 'org'];

export const EXEC_KIND_LABEL: Record<ExecKind, string> = { self: 'Физлицо', ip: 'ИП', org: 'Юрлицо' };

export const PROFILE_MAX: Record<ProfileField, number> = {
  name: 80,
  post: 60,
  company: 120,
  unp: 9,
  phone: 40,
  email: 80,
  msg: 80,
  address: 160,
  iban: 28,
  bank: 120,
  bic: 11,
  measBy: 80
};

export const TOOLS_MAX = 10;
export const WARRANTY_MAX = 120;
export const RECHECK_YEARS_MAX = 10;

export const emptyProfile = (): Profile => ({ kind: 'ip', name: '', post: '', company: '', unp: '', phone: '', email: '', msg: '', address: '', iban: '', bank: '', bic: '', logo: '', sign: '', stamp: '', tools: [], measBy: '', warranty: 12, recheck: 0 });

const LOOK = 'АВЕКМНОРСТ';
const LAT = 'ABEKMHOPCT';

export function normUnp(v: string): string {
  let s = String(v ?? '').toUpperCase().replace(/[\s-]/g, '');
  for (const pre of ['УНП', 'UNP']) if (s.startsWith(pre)) s = s.slice(pre.length);
  return [...s].map(c => (LOOK.includes(c) ? LAT[LOOK.indexOf(c)] : c)).join('');
}

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const UNP_W = [29, 23, 19, 17, 13, 7, 5, 3];
const UNP_L = 'ABCEHKMOPT';

export function unpValid(v: string): boolean {
  const s = normUnp(v);
  if (!/^[0-9A-Z]{2}\d{7}$/.test(s)) return false;
  const digits = /^\d{2}$/.test(s.slice(0, 2));
  if (!digits && ![...s.slice(0, 2)].every(c => UNP_L.includes(c))) return false;
  if (!'1234567ABCEHKM'.includes(s[0])) return false;
  const body = digits ? s : s[0] + String(UNP_L.indexOf(s[1])) + s.slice(2);
  const c = UNP_W.reduce((sum, w, i) => sum + w * ALNUM.indexOf(body[i]), 0) % 11;
  return c <= 9 && String(c) === s[8];
}

export const normIban = (v: string): string => String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');

export const fmtIban = (v: string): string => normIban(v).replace(/(.{4})(?=.)/g, '$1 ');

export function ibanValid(v: string): boolean {
  const s = normIban(v);
  if (!/^BY\d{2}[A-Z0-9]{4}\d{4}[A-Z0-9]{16}$/.test(s)) return false;
  const r = s.slice(4) + s.slice(0, 4);
  let m = 0;
  for (const ch of r) {
    const n = ALNUM.indexOf(ch);
    m = Number(String(m) + String(n)) % 97;
  }
  return m === 1;
}

const ORG = /^(ООО|ОАО|ЗАО|ЧУП|ЧТУП|УП|ОДО|СООО|ИООО|ЧП|ТЧУП|УЧП)\s|[«"]/;
const PHONE = /(?:\+?375|8\s*0)[\d\s()-]{8,}\d/;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const IMG_MAX = 2_000_000;

const img = (v: unknown): string => (typeof v === 'string' && v.length <= IMG_MAX && /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(v) ? v : '');

const int = (v: unknown, max: number, def: number): number => {
  const n = Number(v);
  return v === undefined || v === null || v === '' || !Number.isFinite(n) ? def : Math.min(max, Math.max(0, Math.round(n)));
};

let seq = 0;
export const toolId = (): string => 't' + Date.now().toString(36) + (seq++).toString(36);

function normTools(v: unknown): Tool[] {
  if (!Array.isArray(v)) return [];
  const out: Tool[] = [];
  for (const t of v) {
    if (!t || typeof t !== 'object') continue;
    const o = t as Record<string, unknown>;
    const name = str(o.name, 60);
    if (!name) continue;
    const until = str(o.until, 10);
    out.push({ id: str(o.id, 40) || toolId(), name, serial: str(o.serial, 30), until: DAY.test(until) ? until : '' });
    if (out.length >= TOOLS_MAX) break;
  }
  return out;
}

function normExtra(x: Record<string, unknown>): Pick<Profile, 'sign' | 'stamp' | 'tools' | 'measBy' | 'warranty' | 'recheck'> {
  return {
    sign: isSignImage(x.sign) ? x.sign : '',
    stamp: img(x.stamp),
    tools: normTools(x.tools),
    measBy: str(x.measBy, PROFILE_MAX.measBy),
    warranty: int(x.warranty, WARRANTY_MAX, 12),
    recheck: int(x.recheck, RECHECK_YEARS_MAX, 0)
  };
}

function fromOld(x: Record<string, unknown>): Profile {
  const p = emptyProfile();
  const company = str(x.company, PROFILE_MAX.company);
  const signer = str(x.signer, 140);
  let rest = str(x.contacts, 160);
  const ph = rest.match(PHONE);
  if (ph) { p.phone = ph[0].trim().slice(0, PROFILE_MAX.phone); rest = rest.replace(ph[0], ''); }
  const em = rest.match(EMAIL);
  if (em) { p.email = em[0].slice(0, PROFILE_MAX.email); rest = rest.replace(em[0], ''); }
  p.msg = rest.replace(/^[\s,;·|]+|[\s,;·|]+$/g, '').replace(/\s*[,;]\s*[,;]\s*/g, ', ').slice(0, PROFILE_MAX.msg);
  const cut = signer.indexOf(',');
  p.name = (cut < 0 ? signer : signer.slice(0, cut)).trim().slice(0, PROFILE_MAX.name);
  p.post = cut < 0 ? '' : signer.slice(cut + 1).trim().slice(0, PROFILE_MAX.post);
  if (/^ИП\s/i.test(company)) {
    p.kind = 'ip';
    if (!p.name) p.name = company.replace(/^ИП\s+/i, '').slice(0, PROFILE_MAX.name);
    else p.company = company;
  } else if (ORG.test(company)) {
    p.kind = 'org';
    p.company = company;
  } else if (company && !p.name) {
    p.kind = 'self';
    p.name = company.slice(0, PROFILE_MAX.name);
  } else if (company) {
    p.kind = 'org';
    p.company = company;
  }
  return p;
}

export function normProfile(v: unknown): Profile {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return emptyProfile();
  const x = v as Record<string, unknown>;
  const logo = img(x.logo);
  if (!('kind' in x) && ('signer' in x || 'contacts' in x || 'company' in x)) return { ...fromOld(x), logo, ...normExtra(x) };
  const p = emptyProfile();
  if (EXEC_KINDS.includes(x.kind as ExecKind)) p.kind = x.kind as ExecKind;
  for (const k of Object.keys(PROFILE_MAX) as ProfileField[]) p[k] = str(x[k], PROFILE_MAX[k]);
  p.unp = normUnp(p.unp).slice(0, PROFILE_MAX.unp);
  p.iban = normIban(p.iban).slice(0, PROFILE_MAX.iban);
  p.logo = logo;
  return { ...p, ...normExtra(x) };
}

export function profileValue(f: ProfileField, v: string): string {
  if (f === 'unp') return normUnp(v).slice(0, PROFILE_MAX.unp);
  if (f === 'iban') return normIban(v).slice(0, PROFILE_MAX.iban);
  return String(v).slice(0, PROFILE_MAX[f]);
}

export function execTitle(p: Profile): string {
  const name = p.name.trim();
  const co = p.company.trim();
  if (p.kind === 'org') return co || name;
  if (p.kind === 'ip') return name ? 'ИП ' + name : co;
  return name || co;
}

export function execShort(n: string): string {
  const w = n.trim().split(/\s+/).filter(Boolean);
  if (w.length < 2 || w.slice(1).every(x => x.endsWith('.'))) return w.join(' ');
  return w[0] + ' ' + w.slice(1, 3).map(x => x[0].toUpperCase() + '.').join(' ');
}

export const execSigner = (p: Profile): string => [p.name.trim(), p.post.trim()].filter(Boolean).join(', ');

export const execContacts = (p: Profile): string => [p.phone, p.email, p.msg].map(s => s.trim()).filter(Boolean).join(', ');

export function execReqs(p: Profile): string[] {
  const out: string[] = [];
  if (p.kind !== 'self' && p.unp) out.push('УНП ' + p.unp);
  if (p.address.trim()) out.push(p.address.trim());
  if (p.iban) out.push('р/с ' + fmtIban(p.iban) + (p.bank.trim() ? ' в ' + p.bank.trim() : '') + (p.bic.trim() ? ', БИК ' + p.bic.trim() : ''));
  return out;
}

export function execInPerson(p: Profile): string {
  if (p.kind !== 'org') return '';
  const who = [p.post.trim(), p.name.trim()].filter(Boolean).join(' ');
  return who ? ' (' + who + ')' : '';
}

export type StepId = 'who' | 'unp' | 'contacts' | 'address' | 'logo' | 'sign' | 'tool';

export interface Step {
  id: StepId;
  label: string;
  done: boolean;
}

export function execInitials(p: Profile): string {
  const w = execTitle(p).replace(/^ИП\s+/, '').replace(/[«»"]/g, '').split(/\s+/).filter(x => /^[A-Za-zА-Яа-яЁё]/.test(x) && !/^(ООО|ОАО|ЗАО|ЧУП|УП|ОДО|ЧТУП)$/.test(x));
  return w.slice(0, 2).map(x => x[0].toUpperCase()).join('');
}

export const profileBasicsMissing = (p: Profile): boolean => !execTitle(p) || (p.kind !== 'self' && !unpValid(p.unp)) || !(p.phone.trim() || p.email.trim());

export function profileSteps(p: Profile): Step[] {
  const out: Step[] = [{ id: 'who', label: p.kind === 'org' ? 'Название организации' : 'ФИО', done: !!execTitle(p) }];
  if (p.kind !== 'self') out.push({ id: 'unp', label: 'УНП', done: unpValid(p.unp) });
  out.push(
    { id: 'contacts', label: 'Телефон или почта', done: !!(p.phone.trim() || p.email.trim()) },
    { id: 'address', label: 'Адрес', done: !!p.address.trim() },
    { id: 'logo', label: 'Логотип', done: !!p.logo },
    { id: 'sign', label: 'Подпись', done: !!p.sign },
    { id: 'tool', label: 'Прибор для замеров', done: p.tools.length > 0 }
  );
  return out;
}

export type DocId = 'estimate' | 'acts' | 'a3';

export interface DocReady {
  id: DocId;
  label: string;
  missing: string[];
}

export function profileDocs(p: Profile): DocReady[] {
  const title = execTitle(p) ? [] : ['название или ФИО'];
  const contact = p.phone.trim() || p.email.trim() ? [] : ['телефон или почта'];
  const unp = p.kind === 'self' || unpValid(p.unp) ? [] : ['УНП'];
  const addr = p.address.trim() ? [] : ['адрес'];
  return [
    { id: 'estimate', label: 'Смета и ссылка для клиента', missing: [...title, ...contact] },
    { id: 'acts', label: 'Акты, протокол, заключение', missing: [...title, ...unp, ...addr] },
    { id: 'a3', label: 'Штамп схемы А3', missing: title }
  ];
}

const ru = (iso: string): string => (DAY.test(iso) ? iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4) : '');

export function toolLabel(t: Tool): string {
  const tail = [t.serial ? '№ ' + t.serial : '', t.until ? 'поверка до ' + ru(t.until) : ''].filter(Boolean);
  const room = 80 - tail.join(', ').length - (tail.length ? 2 : 0);
  return [t.name.slice(0, Math.max(10, room)), ...tail].join(', ').slice(0, 80);
}

export type ToolState = 'none' | 'ok' | 'soon' | 'expired';

export const TOOL_SOON_DAYS = 30;

export function toolState(t: Tool, today: string): ToolState {
  if (!t.until) return 'none';
  if (today > t.until) return 'expired';
  const left = (Date.parse(t.until) - Date.parse(today)) / 86400000;
  return left <= TOOL_SOON_DAYS ? 'soon' : 'ok';
}

export const toolOf = (tools: Tool[], device: string): Tool | undefined => tools.find(t => toolLabel(t) === device.trim());

export interface NewDefaults {
  author: string;
  acts: { start: string; end: string; warranty: number; recheck?: number };
  proto: { date: string; device: string; by: string };
}

export function newProjectDefaults(p: Profile, today: string): NewDefaults {
  const author = execShort(p.name);
  const tool = p.tools.find(t => toolState(t, today) !== 'expired');
  return {
    author,
    acts: { start: '', end: '', warranty: p.warranty, ...(p.recheck ? { recheck: p.recheck } : {}) },
    proto: { date: '', device: tool ? toolLabel(tool) : '', by: p.measBy.trim() || author }
  };
}
