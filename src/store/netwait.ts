import type { NetWait } from '../core/netwait';

export const NET_WAIT_KEY = 'ampli-net-wait';

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function readNetWait(): NetWait {
  try {
    const o = JSON.parse(localStorage.getItem(NET_WAIT_KEY) ?? '{}') as Partial<NetWait> | null;
    return { ok: num(o?.ok), told: num(o?.told) };
  } catch (e) {
    void e;
    return { ok: 0, told: 0 };
  }
}

export function saveNetWait(w: NetWait): void {
  try {
    localStorage.setItem(NET_WAIT_KEY, JSON.stringify(w));
  } catch (e) {
    void e;
  }
}
