export type SignRole = 'client' | 'master';

export interface Signs {
  client?: string;
  master?: string;
  at?: number;
}

export const SIGN_ROLES: SignRole[] = ['client', 'master'];

export const SIGN_LABEL: Record<SignRole, string> = {
  client: 'Заказчик',
  master: 'Исполнитель'
};

export const SIGN_MAX = 80_000;
const PREFIX = 'data:image/png;base64,';

export const isSignImage = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= SIGN_MAX && v.startsWith(PREFIX) && v.length > PREFIX.length && /^[A-Za-z0-9+/]+={0,2}$/.test(v.slice(PREFIX.length));

export function normSigns(v: unknown): Signs | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const out: Signs = {};
  for (const r of SIGN_ROLES) if (isSignImage(o[r])) out[r] = o[r] as string;
  if (!out.client && !out.master) return undefined;
  const at = typeof o.at === 'number' && Number.isFinite(o.at) && o.at > 0 && o.at < 8.64e15 ? o.at : undefined;
  return at ? { ...out, at } : out;
}

export function setSign(s: Signs | undefined, role: SignRole, img: string | null, at: number): Signs | undefined {
  const next: Signs = { ...(s ?? {}) };
  if (img && isSignImage(img)) {
    next[role] = img;
    next.at = at;
  } else delete next[role];
  return normSigns(next);
}
