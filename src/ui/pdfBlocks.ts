import type { Block, Cell, Look, Piece, Run } from '../core/pdflayout';

const SIG_H = 34;
const STAMP_H = 85;
const HALF = [0.5, 0.5];
const LABELED = [0.36, 0.64];

const LOOK: Record<string, Look> = { 'pd-sub': 'sub', 'act-c': 'center', 'pd-note': 'note' };
const BOX = new Set(['DIV', 'P', 'UL', 'OL', 'TABLE', 'H1', 'H2', 'H3', 'SECTION', 'FIGURE']);

const isImg = (q: Piece): q is { img: string; h: number } => 'img' in q;
const kids = (el: Element): Element[] => Array.from(el.children);

function pieces(node: Node, bold = false, dim = false): Piece[] {
  return Array.from(node.childNodes).flatMap((n): Piece[] => {
    if (n.nodeType === 3) return n.textContent ? [{ t: n.textContent, ...(bold ? { b: true } : {}), ...(dim ? { dim: true } : {}) }] : [];
    if (n.nodeType !== 1) return [];
    const el = n as Element;
    if (el.tagName === 'BR') return [{ t: ' ' }];
    if (el.tagName === 'IMG') return el.getAttribute('src') ? [{ img: el.getAttribute('src') as string, h: el.classList.contains('stamp-img') ? STAMP_H : SIG_H }] : [];
    return pieces(el, bold || el.tagName === 'B' || el.tagName === 'STRONG', dim || el.classList.contains('pd-lb'));
  });
}

const runs = (node: Node): Run[] => pieces(node).filter((q): q is Run => !isImg(q));
const plain = (list: readonly Run[]): string => list.map(r => r.t).join('');

const cells = (rows: ArrayLike<Element>): Cell[][] => Array.from(rows).map(r => kids(r).map((c): Cell => {
  const span = Number(c.getAttribute('colspan') ?? 1);
  return { t: plain(runs(c)).trim(), ...(c.classList.contains('r') ? { r: true } : {}), ...(c.classList.contains('nw') ? { nw: true } : {}), ...(span > 1 ? { span } : {}) };
}));

function list(el: Element, deep: number): Block[] {
  const checks = el.classList.contains('pd-ck');
  return kids(el).flatMap((li, n) => {
    const out: Block[] = [];
    let cur: Run[] = [];
    let mark = checks ? '' : el.tagName === 'OL' ? n + 1 + '.' : '•';
    const flush = (): void => {
      if (!plain(cur).trim()) return;
      if (checks) {
        const text = plain(cur).trim();
        out.push({ k: 'item', mark: text.charAt(0), runs: [{ t: text.slice(1).trim() }], deep });
      } else out.push({ k: 'item', mark, runs: cur, deep });
      mark = '';
      cur = [];
    };
    li.childNodes.forEach(n2 => {
      const tag = (n2 as Element).tagName;
      if (tag === 'UL' || tag === 'OL') {
        flush();
        out.push(...list(n2 as Element, deep + 1));
      } else if (n2.nodeType === 3) cur.push({ t: n2.textContent ?? '' });
      else cur.push(...(tag === 'B' ? runs(n2).map(r => ({ ...r, b: true })) : runs(n2)));
    });
    flush();
    return out;
  });
}

const meta = (el: Element): Block[] => {
  const all = kids(el).map(d => kids(d).length && d.firstElementChild?.tagName === 'SPAN' ? pieces(d).map((q, i) => (i || isImg(q) ? q : { ...q, dim: true })) : pieces(d));
  const out: Block[] = [];
  for (let i = 0; i < all.length; i += 2) out.push({ k: 'row', cols: all.slice(i, i + 2), at: HALF, gap: i ? 1 : 5 });
  return out;
};

const line = (el: Element, at: number[], more: { gap?: number; rule?: boolean; ends?: boolean } = {}): Block => ({ k: 'row', cols: kids(el).map(c => pieces(c)), at, ...more });

function block(el: Element): Block[] {
  const has = (c: string): boolean => el.classList.contains(c);
  if (has('pd-brand')) return [...Array.from(el.querySelectorAll('b, span')).map((x): Block => ({ k: 'text', runs: x.tagName === 'B' ? runs(x).map(r => ({ ...r, b: true })) : runs(x), look: x.tagName === 'B' ? 'body' : 'foot' })), { k: 'rule' }, { k: 'text', runs: [], look: 'h2' }];
  if (has('pd-meta')) return meta(el);
  if (has('act-top')) return [line(el, [0.7, 0.3], { gap: 8, rule: true, ends: true })];
  if (has('act-sig')) return kids(el).map((d, i) => line(d, LABELED, { gap: i ? 10 : 18 }));
  if (has('pd-sign')) return [line(el, HALF, { gap: 20 })];
  if (has('pd-foot')) return [{ k: 'rule' }, { k: 'text', runs: runs(el), look: 'foot' }];
  if (has('pd-photo')) {
    const img = el.querySelector('img')?.getAttribute('src');
    const note = plain(runs(el.querySelector('figcaption') ?? el)).trim();
    return [img ? { k: 'photo', img, note } : { k: 'text', runs: [{ t: note + ' (фото не найдено на этом устройстве)' }], look: 'note' }];
  }
  const tag = el.tagName;
  if (tag === 'H1') return [{ k: 'text', runs: runs(el), look: has('act-h') ? 'title' : 'h1' }];
  if (tag === 'H2' || tag === 'H3') return [{ k: 'text', runs: runs(el), look: 'h2' }];
  if (tag === 'P') return [{ k: 'text', runs: runs(el), look: Object.entries(LOOK).find(([c]) => has(c))?.[1] ?? 'body' }];
  if (tag === 'UL' || tag === 'OL') return list(el, 0);
  if (tag === 'TABLE') return [{ k: 'table', head: cells(el.querySelectorAll('thead > tr')), body: cells(el.querySelectorAll('tbody > tr')), foot: cells(el.querySelectorAll('tfoot > tr')) }];
  if (kids(el).some(c => BOX.has(c.tagName))) return kids(el).flatMap(block);
  return plain(runs(el)).trim() ? [{ k: 'text', runs: runs(el) }] : [];
}

export const blocksOf = (doc: Element): Block[] => kids(doc).flatMap(block);

export const imagesOf = (blocks: readonly Block[]): string[] => [...new Set(blocks.flatMap(b => (b.k === 'photo' ? [b.img] : b.k === 'row' ? b.cols.flat().filter(isImg).map(q => q.img) : [])))];
