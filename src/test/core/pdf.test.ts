import { unzlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { PdfDoc, clean, widthOf, wrap } from '../../core/pdf';
import { bold, reg } from '../pdffaces';

const text = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('шрифт для PDF', () => {
  it('знает все буквы и знаки, которые печатаются в документах', () => {
    for (const ch of 'АЯаяЁёЎўІі0123456789Ω≤≥×²№ΔφΣ√«»–—−·…°±%‰→✓☑☐') expect([ch, clean(ch).split('').every(c => reg.gid(c.codePointAt(0)!) > 0)]).toEqual([ch, true]);
  });

  it('пробелы и составные буквы приводит к знакам шрифта, а неизвестный знак не теряет молча', () => {
    expect(clean('1\u202f839,93\u00a0BYN')).toBe('1\u00a0839,93\u00a0BYN');
    expect(clean('и\u0306')).toBe('й');
    expect(clean('кухня 🔌', reg)).toBe('кухня ?');
  });

  it('считает ширину строки по таблице шрифта', () => {
    expect(widthOf(reg, '00', 10)).toBeCloseTo(2 * widthOf(reg, '0', 10));
    expect(widthOf(bold, 'Смета', 10)).toBeGreaterThan(widthOf(reg, 'Смета', 10));
  });

  it('переносит по словам, режет слишком длинное слово и держит неразрывный пробел', () => {
    const w = widthOf(reg, 'Розетки кухни', 10) + 1;
    expect(wrap(reg, 'Розетки кухни и гостиной', 10, w)).toEqual(['Розетки кухни', 'и гостиной']);
    expect(wrap(reg, 'ааааааааааааааааааааааааа', 10, 40).join('')).toBe('ааааааааааааааааааааааааа');
    expect(wrap(reg, 'сумма 1\u00a0839,93', 10, widthOf(reg, 'сумма 1', 10) + 1)[0]).toBe('сумма');
  });
});

describe('файл PDF', () => {
  const build = () => {
    const d = new PdfDoc(reg, bold, 'Смета');
    d.page();
    d.text(40, 60, 'Итого 6 133,10 BYN ≤ 4 Ω', 12, { bold: true });
    d.page();
    const id = d.image({ w: 1, h: 1, rgb: new Uint8Array([1, 2, 3]), alpha: new Uint8Array([128]) });
    d.draw(id, 10, 10, 20, 20);
    return d.bytes();
  };

  it('таблица ссылок указывает точно на свои объекты', () => {
    const b = build();
    const s = text(b);
    expect(s.startsWith('%PDF-1.7')).toBe(true);
    const at = Number(/startxref\n(\d+)\n%%EOF\s*$/.exec(s)![1]);
    expect(s.slice(at, at + 4)).toBe('xref');
    const rows = s.slice(at).split('\n').filter(r => / 00000 n/.test(r));
    rows.forEach((r, i) => expect(s.slice(Number(r.slice(0, 10))).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(s).toContain('/Count 2');
  });

  it('шрифты вложены в файл целиком', () => {
    const s = text(build());
    expect(s.match(/\/FontFile2/g)).toHaveLength(2);
    expect(s).toContain('/ToUnicode');
    const m = /\/Length (\d+) \/Length1 (\d+)[^>]*>>\nstream\n/.exec(s)!;
    const from = m.index + m[0].length;
    expect(unzlibSync(build().slice(from, from + Number(m[1]))).length).toBe(Number(m[2]));
  });
});
