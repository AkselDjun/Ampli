import { zlibSync } from 'fflate';

export interface Face {
  data: Uint8Array;
  asc: number;
  desc: number;
  cap: number;
  box: number[];
  gid: (code: number) => number;
  adv: (gid: number) => number;
}

export interface PdfImage {
  w: number;
  h: number;
  jpeg?: Uint8Array;
  rgb?: Uint8Array;
  alpha?: Uint8Array;
}

export interface TextStyle {
  bold?: boolean;
  ink?: number;
}

export const A4 = { w: 595.28, h: 841.89 };

const SAME: Record<string, string> = { '\u202f': '\u00a0', '\u2007': '\u00a0', '\u2009': ' ', '\t': ' ', '\n': ' ', '\r': ' ', '☑': '[✓]', '☐': '[\u00a0\u00a0]', '\u200b': '', '\ufeff': '', '\u00ad': '', '\ufe0f': '', '\u200d': '' };

export function clean(text: string, face?: Face): string {
  let out = '';
  for (const ch of text.normalize('NFC')) {
    const x = SAME[ch] ?? ch;
    out += face && x.length === 1 && !face.gid(x.charCodeAt(0)) ? '?' : x.length > 1 && x === ch ? '?' : x;
  }
  return out;
}

export function readFace(data: Uint8Array): Face {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const at: Record<string, number> = {};
  for (let i = 0; i < v.getUint16(4); i++) {
    const p = 12 + i * 16;
    at[String.fromCharCode(...data.subarray(p, p + 4))] = v.getUint32(p + 8);
  }
  const k = 1000 / v.getUint16(at.head + 18);
  const long = v.getUint16(at.hhea + 34);
  const map = new Map<number, number>();
  const sub = at.cmap + v.getUint32(at.cmap + 8);
  if (v.getUint16(sub) !== 4) throw new Error('font cmap');
  const n = v.getUint16(sub + 6) / 2;
  for (let i = 0; i < n; i++) {
    const end = v.getUint16(sub + 14 + i * 2);
    const start = v.getUint16(sub + 16 + n * 2 + i * 2);
    const delta = v.getUint16(sub + 16 + n * 4 + i * 2);
    const rp = sub + 16 + n * 6 + i * 2;
    const range = v.getUint16(rp);
    for (let c = start; c <= end && c < 0xffff; c++) {
      const g = range ? v.getUint16(rp + range + (c - start) * 2) : c;
      if (g) map.set(c, (g + delta) & 0xffff);
    }
  }
  return {
    data,
    asc: v.getInt16(at.hhea + 4) * k,
    desc: v.getInt16(at.hhea + 6) * k,
    cap: v.getInt16(at['OS/2'] + 88) * k,
    box: [36, 38, 40, 42].map(o => Math.round(v.getInt16(at.head + o) * k)),
    gid: c => map.get(c) ?? 0,
    adv: g => v.getUint16(at.hmtx + Math.min(g, long - 1) * 4) * k
  };
}

export function widthOf(f: Face, text: string, size: number): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) w += f.adv(f.gid(text.charCodeAt(i)));
  return w * size / 1000;
}

export function chop(f: Face, word: string, size: number, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of word) {
    if (cur && widthOf(f, cur + ch, size) > max) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

export function wrap(f: Face, text: string, size: number, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(/ +/).filter(Boolean)) {
    const next = cur ? cur + ' ' + word : word;
    if (widthOf(f, next, size) <= max) {
      cur = next;
      continue;
    }
    if (cur) out.push(cur);
    const parts = chop(f, word, size, max);
    out.push(...parts.slice(0, -1));
    cur = parts[parts.length - 1] ?? '';
  }
  if (cur) out.push(cur);
  return out.length ? out : [''];
}

const num = (v: number): string => String(Math.round(v * 100) / 100);
const hex4 = (v: number): string => v.toString(16).padStart(4, '0');
const utf16 = (s: string): string => 'FEFF' + Array.from({ length: s.length }, (_, i) => hex4(s.charCodeAt(i))).join('');
const ascii = (s: string): Uint8Array => Uint8Array.from(s, c => c.charCodeAt(0));
const gray = (v: number): string => num(v / 255);

export class PdfDoc {
  private pages: string[][] = [];
  private pics: PdfImage[] = [];
  private used = [new Map<number, number>(), new Map<number, number>()];
  private faces: [Face, Face];
  private title: string;

  constructor(reg: Face, bold: Face, title: string) {
    this.faces = [reg, bold];
    this.title = title;
  }

  get count(): number {
    return this.pages.length;
  }

  page(): void {
    this.pages.push([]);
  }

  private put(s: string, page?: number): void {
    this.pages[page ?? this.pages.length - 1].push(s);
  }

  text(x: number, y: number, s: string, size: number, st: TextStyle = {}, page?: number): void {
    if (!s) return;
    const n = st.bold ? 1 : 0;
    let ids = '';
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      const g = this.faces[n].gid(c);
      if (!this.used[n].has(g)) this.used[n].set(g, c);
      ids += hex4(g);
    }
    this.put(`BT /F${n} ${num(size)} Tf ${gray(st.ink ?? 0x1f)} g ${num(x)} ${num(A4.h - y)} Td <${ids}> Tj ET`, page);
  }

  line(x1: number, y1: number, x2: number, y2: number, ink = 0xb4, w = 0.6): void {
    this.put(`${gray(ink)} G ${num(w)} w ${num(x1)} ${num(A4.h - y1)} m ${num(x2)} ${num(A4.h - y2)} l S`);
  }

  fill(x: number, y: number, w: number, h: number, ink: number): void {
    this.put(`${gray(ink)} g ${num(x)} ${num(A4.h - y - h)} ${num(w)} ${num(h)} re f`);
  }

  image(img: PdfImage): number {
    this.pics.push(img);
    return this.pics.length - 1;
  }

  draw(id: number, x: number, y: number, w: number, h: number): void {
    this.put(`q /M gs ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(A4.h - y - h)} cm /I${id} Do Q`);
  }

  bytes(): Uint8Array {
    const parts: Uint8Array[] = [];
    const offs: number[] = [];
    let len = 0;
    const push = (b: Uint8Array): void => {
      parts.push(b);
      len += b.length;
    };
    const obj = (id: number, dict: string, body?: Uint8Array): void => {
      offs[id] = len;
      push(ascii(`${id} 0 obj\n${dict}\n`));
      if (body) {
        push(ascii('stream\n'));
        push(body);
        push(ascii('\nendstream\n'));
      }
      push(ascii('endobj\n'));
    };
    const flate = (id: number, data: Uint8Array, extra = ''): void => {
      const z = zlibSync(data, { level: 6 });
      obj(id, `<< /Length ${z.length}${extra} /Filter /FlateDecode >>`, z);
    };
    push(Uint8Array.from([...ascii('%PDF-1.7\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 10]));
    let id = 4;
    const fonts = this.faces.map((f, n) => {
      const used = [...this.used[n]].sort((a, b) => a[0] - b[0]);
      const name = n ? 'AmpliSans-Bold' : 'AmpliSans-Regular';
      const [root, cid, desc, file, uni] = [id++, id++, id++, id++, id++];
      const rows: string[] = [];
      for (let i = 0; i < used.length; i += 100) {
        const part = used.slice(i, i + 100);
        rows.push(`${part.length} beginbfchar\n${part.map(([g, c]) => `<${hex4(g)}> <${hex4(c)}>`).join('\n')}\nendbfchar`);
      }
      obj(root, `<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R >>`);
      obj(cid, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /CIDToGIDMap /Identity /DW 600 /W [${used.map(([g]) => `${g} [${Math.round(f.adv(g))}]`).join(' ')}] >>`);
      obj(desc, `<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${f.box.join(' ')}] /ItalicAngle 0 /Ascent ${Math.round(f.asc)} /Descent ${Math.round(f.desc)} /CapHeight ${Math.round(f.cap)} /StemV ${n ? 140 : 80} /FontFile2 ${file} 0 R >>`);
      flate(file, f.data, ` /Length1 ${f.data.length}`);
      flate(uni, ascii(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${rows.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`));
      return `/F${n} ${root} 0 R`;
    });
    const pics = this.pics.map((x, n) => {
      const main = id++;
      const head = ` /Type /XObject /Subtype /Image /Width ${x.w} /Height ${x.h} /BitsPerComponent 8`;
      if (x.jpeg) obj(main, `<< /Length ${x.jpeg.length}${head} /ColorSpace /DeviceRGB /Filter /DCTDecode >>`, x.jpeg);
      else {
        const mask = x.alpha ? id++ : 0;
        flate(main, x.rgb ?? new Uint8Array(x.w * x.h * 3), `${head} /ColorSpace /DeviceRGB${mask ? ` /SMask ${mask} 0 R` : ''}`);
        if (x.alpha) flate(mask, x.alpha, `${head} /ColorSpace /DeviceGray`);
      }
      return `/I${n} ${main} 0 R`;
    });
    const kids = this.pages.map(ops => {
      const [page, body] = [id++, id++];
      obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << ${fonts.join(' ')} >> /XObject << ${pics.join(' ')} >> /ExtGState << /M << /Type /ExtGState /BM /Multiply >> >> >> /Contents ${body} 0 R >>`);
      flate(body, ascii(ops.join('\n')));
      return `${page} 0 R`;
    });
    obj(1, '<< /Type /Catalog /Pages 2 0 R /Lang (ru) /ViewerPreferences << /DisplayDocTitle true >> >>');
    obj(2, `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`);
    obj(3, `<< /Title <${utf16(this.title)}> /Producer (Ampli) >>`);
    const start = len;
    push(ascii(`xref\n0 ${id}\n0000000000 65535 f \n${Array.from({ length: id - 1 }, (_, i) => String(offs[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${id} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`));
    const out = new Uint8Array(len);
    let p = 0;
    for (const b of parts) {
      out.set(b, p);
      p += b.length;
    }
    return out;
  }
}
