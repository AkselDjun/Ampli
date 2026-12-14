import { describe, expect, it } from 'vitest';
import { calcLine, cfgN } from '../../core/calc';
import { fixFor } from '../../core/fixes';
import { catalog } from '../../core/catalog';
import { INRUSH_RX, isInrush } from '../../core/norms';
import { isDedicated } from '../../core/autofill';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line, LineType } from '../../core/types';

const c = cfgN(defaultCfg());
const line = (type: LineType, apps: [string, number][], o: Partial<Line> = {}): Line => ({
  ...mkLine('Линия', type, 15, apps.map(([n, w]) => [n, w, 1])),
  ...o
});
const inrushTip = (l: Line) => calcLine(l, c).tips.find(t => t.includes('Пусковой ток'));

describe('appliances of a private house in the catalog', () => {
  it.each(['Электрокотёл', 'Скважинный насос', 'Насосная станция', 'Циркуляционный насос', 'Дренажный насос', 'Тепловой насос', 'Электрокаменка', 'Привод ворот', 'Компрессор', 'Сварочный аппарат', 'Станок'])('has «%s»', name => {
    expect(catalog().some(i => i.name === name)).toBe(true);
  });

  it('puts the boiler, the sauna heater and the borehole pump on their own group', () => {
    expect(isDedicated('Электрокотёл')).toBe(true);
    expect(isDedicated('Электрокаменка')).toBe(true);
    expect(isDedicated('Скважинный насос')).toBe(true);
  });
});

describe('inrush current', () => {
  it.each(['Скважинный насос', 'Насосная станция', 'Дренажный насос', 'Компрессор', 'Станок', 'Сварочный аппарат', 'Привод ворот'])('treats «%s» as a load with inrush current', name => {
    expect(isInrush(name)).toBe(true);
  });

  it.each(['Тепловой насос', 'Кондиционер', 'Чайник', 'Электрокотёл'])('does not treat «%s» as one', name => {
    expect(isInrush(name)).toBe(false);
    expect(INRUSH_RX.test(name)).toBe(false);
  });

  it('advises curve C when a pump sits on a curve B breaker set by the electrician', () => {
    const l = line('power', [['Скважинный насос', 1100]], { dev: { curve: 'B' } });
    const r = calcLine(l, c);
    expect(r.curve).toBe('B');
    expect(inrushTip(l)).toMatch(/кривой B.*кривую C/);
    expect(r.status).toBe('ok');
  });

  it('advises curve C for a pump in a lighting group', () => {
    expect(inrushTip(line('light', [['Насос фонтана', 300]]))).toBeDefined();
  });

  it('stays silent on curve C and without inrush loads', () => {
    expect(inrushTip(line('power', [['Скважинный насос', 1100]]))).toBeUndefined();
    expect(inrushTip(line('power', [['Водонагреватель', 2000]], { dev: { curve: 'B' } }))).toBeUndefined();
  });

  it('offers a quick fix that sets curve C', () => {
    const l = line('power', [['Насосная станция', 900]], { dev: { curve: 'B' } });
    const f = fixFor(l, calcLine(l, c), c);
    expect(f?.act).toEqual({ k: 'curve', curve: 'C' });
    expect(f?.label).toBe('Поставить кривую C');
  });
});
