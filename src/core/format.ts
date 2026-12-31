export const NB = ' ';

export const pn = (v: unknown, d: number): number => {
  const x = parseFloat(String(v).replace(',', '.'));
  return isFinite(x) ? x : d;
};

const NF = new Map<number, Intl.NumberFormat>();

export const fmt = (n: number, d = 1): string => {
  let f = NF.get(d);
  if (!f) {
    f = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
    NF.set(d, f);
  }
  return f.format(n);
};

export const fs = (s: number | string): string => String(s).replace('.', ',');

export const round2 = (x: number): number => Math.round(Number((x * 100).toPrecision(12))) / 100;

export const fmtQty = (q: number): string => {
  const c = Math.round(q * 100);
  return fmt(c / 100, c % 100 === 0 ? 0 : c % 10 === 0 ? 1 : 2);
};

export const plusTenth = (m: number): number => Math.ceil(Math.round(m * 110) / 100);

export const plural = (n: number, f: [string, string, string]): string => {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return f[2];
  if (b > 1 && b < 5) return f[1];
  if (b === 1) return f[0];
  return f[2];
};

export const ymd = (s: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? m[3] + '.' + m[2] + '.' + m[1] : s;
};

export const dfmt = (t: number): string => new Date(t).toLocaleDateString('ru-RU');

export const groupNo = (i: number): string => String(i + 1).padStart(2, '0');

export const screenNo = (s: string): string => s.replace(/Г(\d+)/g, (_, n: string) => groupNo(Number(n) - 1));

export const overKw = (kw: number): string => (kw < 0.05 ? fmt(Math.max(1, Math.round(kw * 1000)), 0) + NB + 'Вт' : fmt(kw, 1).replace(/,0$/, '') + NB + 'кВт');
export function apart(v: number, lim: number, d = 1): [string, string] {
  let n = d;
  while (n < 3 && v !== lim && fmt(v, n) === fmt(lim, n)) n++;
  return [fmt(v, n), fmt(lim, n)];
}
export const numIn = (v: unknown): string => String(v ?? '').replace('.', ',');
