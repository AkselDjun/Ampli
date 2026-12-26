import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { extraSum, normOrders } from '../../core/changes';
import { clientNotes } from '../../core/explain';
import { dropSet } from '../../core/deal';
import { buildSpec } from '../../core/spec';
import type { Project } from '../../core/types';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { PrintDoc } from '../../ui/PrintDoc';
import type { PrintMode } from '../../ui/WorkSheet';
import { PROJECTS, cfg, line, project } from './flats';

const plain = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
const calc = (p: Project) => calcAll(p.lines, p.cfg, p);

function print(p: Project, mode: PrintMode): string {
  cleanup();
  render(<LibContext.Provider value={{ lib: emptyLib(), dispatch: () => undefined }}><PrintDoc p={p} a={calc(p)} mode={mode} /></LibContext.Provider>);
  return plain(document.querySelector('.printdoc')?.textContent);
}

afterEach(cleanup);

describe('printed documents', () => {
  it('«Изменения к смете» и паспорт называют группу «Г1», как остальные документы', () => {
    const p = PROJECTS.full();
    expect(p.orders?.[0].lines.join(' ')).toContain('Свет: длина');
    expect(print(p, 'order')).toContain('Г1 Свет: длина');
    expect(print(p, 'passport')).toContain('Г1 Свет: длина');
  });

  it('комплект для надзора не называет всё оборудование новым, когда корпус и вводной автомат прежние', () => {
    const p = project({ cfg: cfg({ obj: 'house', sip: 25, haveBox: 'on', haveIn: 'on' }), lines: [line('a', 'Розетки', 'socket', 12, [['Чайник', 2000, 1]])] });
    const text = print(p, 'gegn');
    expect(text).toContain('Вводной автомат существующий');
    expect(text).not.toContain('Всё оборудование щитка новое');
  });

  it('сумма строки округляется до копеек по правилам: 1,5 × 15,45 = 23,18', () => {
    expect(extraSum({ id: 'x', name: 'Перенос', qty: 1.5, unit: 'шт', price: 15.45 })).toBe(23.18);
  });

  it('слаботочка: «коммутатор на 24 порта»', () => {
    const p = project({ lines: [line('a', 'Розетки', 'socket', 12, [['Чайник', 2000, 1]])], weak: { ont: true, wifi: false, cat: 'cat6', pts: [{ id: 'w', room: 'Офис', kind: 'lan', n: 20, len: 10 }] } as unknown as Project['weak'] });
    expect(print(p, 'report')).toContain('24 порта');
  });

  it('пояснения заказчику не рассказывают про УЗДП, которые заказчик убрал из сметы', () => {
    const p = project({ cfg: cfg({ afdd: 'sock' }), lines: [line('a', 'Розетки', 'socket', 12, [['Чайник', 2000, 1]])] });
    const a = calc(p);
    const drop = buildSpec(a).map(i => i.name).filter(n => n.startsWith('УЗДП'));
    expect(drop.length).toBe(1);
    expect(clientNotes(a, dropSet({ tier: 'base', drop, total: 0, at: 0 })).map(n => n.id)).not.toContain('afdd');
  });

  it('записанные раньше изменения получают номер «Г1» при загрузке', () => {
    const saved = (lines: string[]) => normOrders([{ n: 1, at: 1, base: 10, total: 20, lines, extras: [] }])?.[0].lines;
    expect(saved(['01 Свет: длина 20 → 24 м', '12 Кухня: автомат C16 → C20'])).toEqual(['Г1 Свет: длина 20 → 24 м', 'Г12 Кухня: автомат C16 → C20']);
    expect(saved(['10 розеток: группа удалена', 'Ввод: 1 фаза → 3 фазы'])).toEqual(['10 розеток: группа удалена', 'Ввод: 1 фаза → 3 фазы']);
  });
});
