import { strToU8, zipSync } from 'fflate';
import type { Calc, Project } from './types';
import { STATUS } from './norms';
import { buildSpec, estimate } from './spec';
import { cableName, protName } from './protection';
import { grandTotal, laborEstimate } from './labor';
import type { WorkPrices } from './labor';
import { billExtras, extraSum, extrasTotal } from './changes';
import { dropSet } from './deal';
import { numbered } from './boards';
import { round2 } from './format';

export type Cell = string | number | null;

export interface Table {
  name: string;
  head: string[];
  rows: Cell[][];
  total?: { label: string; col: number; value: number; span?: [number, number] };
  widths: number[];
}

export function estimateTable(a: Calc, prices: Record<string, number>, skip?: ReadonlySet<string>): Table {
  const est = estimate(buildSpec(a), prices, skip);
  return {
    name: 'Смета',
    head: ['№', 'Позиция', 'Количество', 'Ед.', 'Примечание', 'Цена, BYN', 'Сумма, BYN'],
    rows: est.rows.filter(r => !r.off).map(({ item, price, sum }, i) => [
      i + 1,
      item.name,
      item.n !== null ? item.n : item.qty,
      item.n !== null ? item.unit : '',
      item.note,
      price,
      sum
    ]),
    total: { label: 'Итого', col: 6, value: est.total },
    widths: [5, 44, 14, 6, 34, 12, 12]
  };
}

export function groupsTable(a: Calc): Table {
  return {
    name: 'Группы',
    head: ['№', 'Название', 'Установлено, Вт', 'Ток, А', 'Защита', 'Кабель', 'ΔU, %', 'Статус'],
    rows: numbered(a).map(({ x, no, sub }, i) => {
      const r = x.r;
      return [
        sub ? no : i + 1,
        x.l.name,
        Math.round(r.pInst),
        Math.round(r.I * 10) / 10,
        r.In ? protName(r) : '',
        r.In ? cableName(r) : '',
        r.In ? Math.round(r.drop * 10) / 10 : null,
        STATUS[r.status]
      ];
    }),
    widths: [5, 34, 16, 9, 18, 22, 8, 14]
  };
}

export type ExportProject = Partial<Pick<Project, 'work' | 'deal' | 'extras' | 'orders'>>;

export function laborTable(a: Calc, prices: Record<string, number>, labor: WorkPrices, p: ExportProject = {}): Table | null {
  const skip = dropSet(p.deal);
  const le = laborEstimate(a, p.work, labor, skip);
  const extras = billExtras(p);
  if (!le.priced && !extras.some(e => e.price !== null)) return null;
  const works = round2(le.total + extrasTotal(extras));
  const materials = estimate(buildSpec(a), prices, skip).total;
  const rows: Cell[][] = le.rows.filter(r => r.qty > 0).map((r, i) => [i + 1, r.def.name, r.qty, r.def.unit, r.rate, r.sum]);
  extras.forEach(e => rows.push([rows.length + 1, e.name, e.qty, e.unit, e.price, e.price === null ? null : extraSum(e)]));
  rows.push([null, 'Материалы', null, null, null, materials]);
  rows.push([null, 'Работы', null, null, null, works]);
  return {
    name: 'Работы',
    head: ['№', 'Работа', 'Количество', 'Ед.', 'Цена, BYN', 'Сумма, BYN'],
    rows,
    total: { label: 'Итого', col: 5, value: grandTotal(materials, works), span: [rows.length - 2, rows.length - 1] },
    widths: [5, 40, 14, 8, 12, 14]
  };
}

export function exportTables(a: Calc, prices: Record<string, number>, labor: WorkPrices = {}, p: ExportProject = {}): Table[] {
  const skip = dropSet(p.deal);
  const lt = laborTable(a, prices, labor, p);
  return lt ? [estimateTable(a, prices, skip), lt, groupsTable(a)] : [estimateTable(a, prices, skip), groupsTable(a)];
}

const csvCell = (v: Cell): string => {
  if (v === null) return '';
  const s = typeof v === 'number' ? String(v).replace('.', ',') : /^[\s]*[=+\-@]/.test(v) ? "'" + v : v;
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export function toCsv(...ts: Table[]): string {
  const lines: string[] = [];
  ts.forEach((t, k) => {
    if (k) lines.push('', csvCell(t.name));
    lines.push(t.head.map(csvCell).join(';'));
    t.rows.forEach(r => lines.push(r.map(csvCell).join(';')));
    if (t.total) {
      const row: Cell[] = t.head.map(() => null);
      row[t.total.col - 1] = t.total.label;
      row[t.total.col] = t.total.value;
      lines.push(row.map(csvCell).join(';'));
    }
  });
  return '﻿' + lines.join('\r\n') + '\r\n';
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').split('').filter(ch => { const c = ch.charCodeAt(0); return c > 31 || c === 9 || c === 10 || c === 13; }).join('');

export function colName(i: number): string {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const cellXml = (v: Cell, ref: string, style: number): string => {
  if (v === null) return '<c r="' + ref + '" s="' + style + '"/>';
  if (typeof v === 'number') return '<c r="' + ref + '" s="' + style + '"><v>' + v + '</v></c>';
  return '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
};

export function sheetXml(t: Table): string {
  const rows: string[] = [];
  rows.push('<row r="1">' + t.head.map((h, c) => cellXml(h, colName(c) + '1', 1)).join('') + '</row>');
  t.rows.forEach((r, i) => {
    const rn = i + 2;
    rows.push('<row r="' + rn + '">' + r.map((v, c) => cellXml(v, colName(c) + rn, typeof v === 'number' && c >= 5 && t.total ? 2 : 0)).join('') + '</row>');
  });
  if (t.total) {
    const rn = t.rows.length + 2;
    const col = colName(t.total.col);
    const cells: string[] = [];
    t.head.forEach((_, c) => {
      const ref = colName(c) + rn;
      if (c === t.total!.col - 1) cells.push(cellXml(t.total!.label, ref, 3));
      else if (c === t.total!.col) cells.push('<c r="' + ref + '" s="4"><f>SUM(' + col + (t.total!.span ? t.total!.span[0] + 2 : 2) + ':' + col + (t.total!.span ? t.total!.span[1] + 2 : rn - 1) + ')</f><v>' + t.total!.value + '</v></c>');
      else cells.push(cellXml(null, ref, 3));
    });
    rows.push('<row r="' + rn + '">' + cells.join('') + '</row>');
  }
  const cols = t.widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + cols + '</cols><sheetData>' + rows.join('') + '</sheetData></worksheet>';
}

const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF3"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

export function buildXlsx(tables: Table[]): Uint8Array {
  const n = tables.length;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + tables.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + tables.map((t, i) => '<sheet name="' + esc(t.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + tables.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (n + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    'xl/styles.xml': strToU8(STYLES)
  };
  tables.forEach((t, i) => {
    files['xl/worksheets/sheet' + (i + 1) + '.xml'] = strToU8(sheetXml(t));
  });
  return zipSync(files, { level: 6 });
}

export function exportName(name: string, ext: string): string {
  const base = (String(name).toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ampli').slice(0, 40);
  return base + '-smeta.' + ext;
}

