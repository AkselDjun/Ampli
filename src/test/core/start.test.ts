import { describe, expect, it } from 'vitest';
import { startContent, startName, startTemplates } from '../../core/templates';

describe('новый проект: способ и объект в одной форме', () => {
  it('квартира по шаблону получает группы шаблона и параметры квартиры', () => {
    const c = startContent({ house: false, tpl: 'k2', elec: true });
    expect(c.cfg.obj).toBeUndefined();
    expect(c.lines.length).toBeGreaterThan(0);
    expect(c.sample).toBe(false);
  });

  it('пустой частный дом сохраняет ввод дома: три фазы, СИП, УЗИП тип 1+2', () => {
    const c = startContent({ house: true, tpl: 'blank', elec: true });
    expect(c.lines).toEqual([]);
    expect(c.cfg.obj).toBe('house');
    expect(c.cfg.supply).toBe(3);
    expect(c.cfg.sip).toBeGreaterThan(0);
    expect(c.cfg.spd).toBe('on');
  });

  it('шаблон квартиры для дома не применяется: берётся шаблон дома', () => {
    const c = startContent({ house: true, tpl: 'k3', elec: true });
    expect(c.cfg.obj).toBe('house');
    expect(c.lines.some(l => l.out)).toBe(true);
  });

  it('газовая плита убирает варочную панель из шаблона', () => {
    const gas = startContent({ house: false, tpl: 'k1', elec: false });
    expect(gas.lines.some(l => /варочн/i.test(l.name))).toBe(false);
  });

  it('шаблоны по объекту: для квартиры по комнатам, для дома свой, пустой проект везде', () => {
    expect(startTemplates(false).map(t => t.key)).toEqual(['studio', 'k1', 'k2', 'k3', 'blank']);
    expect(startTemplates(true).map(t => t.key)).toEqual(['house', 'blank']);
  });

  it('название: введённое, иначе адрес, иначе по шаблону или по объекту', () => {
    expect(startName({ name: '  Иванов ', address: 'Минск', house: false, tpl: 'k2', n: 3 })).toBe('Иванов');
    expect(startName({ name: '', address: ' Минск, Притыцкого 101-45 ', house: false, tpl: 'k2', n: 3 })).toBe('Минск, Притыцкого 101-45');
    expect(startName({ name: '', address: '', house: false, tpl: 'k2', n: 3 })).toBe('2-комнатная квартира');
    expect(startName({ name: '', address: '', house: true, tpl: 'blank', n: 3 })).toBe('Частный дом');
    expect(startName({ name: '', address: '', house: false, tpl: 'blank', n: 3 })).toBe('Проект 4');
  });
});
