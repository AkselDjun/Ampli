import { describe, expect, it } from 'vitest';
import { PHOTO_ROOMS_MAX, dropTotals, guessRooms, mainTurn, readPlanPage, roomNames } from '../../core/planlabels';
import type { PhotoRoom } from '../../core/planlabels';
import { column, page } from '../planpage';
import type { Label } from '../planpage';

const text = (list: PhotoRoom[]): string[] => list.map(r => r.name + (r.area !== undefined ? ' ' + r.area : '') + (r.guess ? '?' : ''));

const FLAT: Label[] = [
  ['Гостиная', 100, 100], ['18,4 м²', 110, 126], ['Спальня', 500, 100], ['13,1 м?', 510, 126], ['Спальня', 800, 300], ['12.0 мг', 800, 326],
  ['Кухня', 800, 100], ['10,2 м²', 800, 126], ['Коридор', 400, 500], ['Ванная', 700, 600], ['4,1 м²', 700, 626], ['С/у', 850, 600], ['1,4 м²', 845, 626]
];

describe('rooms labelled on a floor plan', () => {
  it('takes the name and the area under it', () => {
    expect(text(readPlanPage([page(FLAT)]))).toEqual(['Гостиная 18.4', 'Спальня 13.1', 'Спальня 12', 'Кухня 10.2', 'Ванная 4.1', 'Санузел 1.4', 'Коридор']);
  });

  it('counts a room once when several readings find it and joins what each of them found', () => {
    const a = page(FLAT.filter(l => l[0] !== 'Кухня'));
    const b = page(FLAT.filter(l => l[0] !== 'Ванная').map(([t, x, y]): Label => [t, x + 3, y - 2]));
    expect(text(readPlanPage([a, b]))).toEqual(text(readPlanPage([page(FLAT)])));
  });

  it('knows rooms of a house and labels in two lines', () => {
    const r = readPlanPage([page([
      ['Гараж', 100, 100], ['Котельная', 500, 100], ['Постирочная', 800, 100], ['Мастерская', 100, 400], ['Терраса', 500, 400], ['Лестница', 800, 400],
      ['Жилая', 100, 700], ['комната', 95, 724], ['Совмещенный', 500, 700], ['санузел', 520, 724], ['Кухня-', 800, 700], ['гостиная', 795, 724]
    ])], true);
    expect(r.map(x => x.name)).toEqual(['Кухня-гостиная', 'Комната', 'Санузел', 'Постирочная', 'Лестница', 'Котельная', 'Гараж', 'Мастерская', 'Терраса']);
  });

  it('leaves out the common staircase of a block of flats', () => {
    expect(text(readPlanPage([column(['Лестничная клетка', 'Кухня'])]))).toEqual(['Кухня']);
  });

  it('copes with look-alike letters and small reading mistakes', () => {
    expect(text(readPlanPage([column(['KYXHЯ', 'CПAЛЬHЯ', 'Гостинав', 'Коридоо', 'BAHHAЯ', 'WC'])]))).toEqual(['Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Туалет', 'Коридор']);
  });

  it('does not take captions for rooms', () => {
    expect(readPlanPage([column(['3-комнатная квартира', 'Жилая площадь 38,1', 'Жилой дом', 'Масштаб 1:100', 'Количество комнат'])])).toEqual([]);
    expect(readPlanPage([])).toEqual([]);
  });

  it('keeps the list within a sensible size', () => {
    expect(readPlanPage([column(Array.from({ length: 60 }, () => 'Спальня'))])).toHaveLength(PHOTO_ROOMS_MAX);
  });
});

describe('table of rooms next to the plan', () => {
  const rows: [string, string][] = [['1 Прихожая', '5,2'], ['2 Гостиная', '18,6'], ['3 Спальня', '13,4'], ['4 Кухня', '9,8'], ['5 Санузел', '3,9']];
  const table = (tilt: number): Label[] => rows.flatMap(([n, a], i): Label[] => [[n, 400, 100 + i * 34], [a, 800, 100 + i * 34 + tilt]]);

  it('reads names with their areas, also from a tilted photo, and ignores the total', () => {
    const want = ['Гостиная 18.6', 'Спальня 13.4', 'Кухня 9.8', 'Санузел 3.9', 'Коридор 5.2'];
    expect(text(readPlanPage([page([...table(0), ['Общая площадь', 400, 300], ['50,9', 800, 300]])]))).toEqual(want);
    expect(text(readPlanPage([page([...table(18), ['50,9', 800, 100 + 5 * 34 + 18]])]))).toEqual(want);
  });

  it('does not count a room twice when it is both in the table and on the plan', () => {
    const r = readPlanPage([page([...table(0), ['Кухня', 100, 700], ['Спальня', 100, 850], ['Балкон', 300, 700]])]);
    expect(r.map(x => x.name)).toEqual(['Гостиная', 'Спальня', 'Кухня', 'Санузел', 'Балкон', 'Коридор']);
  });
});

describe('plan with areas and no names', () => {
  const bti: Label[] = [
    ['1', 200, 180], ['17,4', 195, 210], ['2', 500, 180], ['12,1', 495, 210], ['3', 800, 180], ['8,3', 795, 210], ['4', 200, 480], ['7,6', 195, 510],
    ['5', 430, 480], ['1,1', 425, 510], ['6', 600, 480], ['2,6', 595, 510], ['5,32', 200, 60], ['3,15', 500, 60], ['49,1', 500, 800], ['29,5', 500, 850]
  ];

  it('suggests rooms by their areas without wall sizes and totals', () => {
    expect(text(readPlanPage([page(bti)]))).toEqual(['Гостиная 17.4?', 'Спальня 12.1?', 'Кухня 8.3?', 'Ванная 2.6?', 'Туалет 1.1?', 'Коридор 7.6?']);
  });

  it('suggests only the rooms whose names were not read', () => {
    const r = readPlanPage([page([...FLAT.filter(l => l[0] !== 'Кухня')])]);
    expect(text(r)).toContain('Кухня 10.2?');
    expect(r.filter(x => x.guess)).toHaveLength(1);
  });

  it('offers a kitchen-living room for a studio and storage for small extra rooms', () => {
    expect(guessRooms([22.4, 3.6, 4.1]).map(r => r.name)).toEqual(['Кухня-гостиная', 'Санузел', 'Коридор']);
    expect(guessRooms([18, 12, 9, 7, 3, 1.1, 1.2]).map(r => r.name)).toEqual(['Гостиная', 'Спальня', 'Кухня', 'Коридор', 'Ванная', 'Туалет', 'Кладовая']);
    expect(guessRooms([])).toEqual([]);
  });

  it('drops the total and living area only when the sums agree', () => {
    expect(dropTotals([17.4, 12.1, 8.3, 7.6, 45.4])).toEqual([17.4, 12.1, 8.3, 7.6]);
    expect(dropTotals([50, 17.4, 29.5, 12.1, 7.6, 2.6, 0.9])).toEqual([17.4, 12.1, 7.6, 2.6, 0.9]);
    expect(dropTotals([24, 12, 5, 4])).toEqual([24, 12, 5, 4]);
    expect(dropTotals([24, 12, 12])).toEqual([24, 12, 12]);
  });
});

describe('turned labels and photos', () => {
  it('adds labels written along a narrow room', () => {
    const side = page([['Коридор 8,6 м²', 300, 500]], 90);
    expect(text(readPlanPage([page(FLAT.filter(l => l[0] !== 'Коридор')), side]))).toContain('Коридор 8.6');
  });

  it('finds the right side of a photo taken sideways and ignores the noise of the others', () => {
    const noise = page([['су', 500, 500], ['3,4', 100, 100], ['оа', 300, 200]]);
    for (const turn of [90, 180, 270] as const) {
      expect(mainTurn([noise, page(FLAT, turn)])).toBe(turn);
      expect(text(readPlanPage([noise, page(FLAT, turn), page(FLAT, turn)]))).toEqual(text(readPlanPage([page(FLAT)])));
    }
    expect(mainTurn([])).toBe(0);
  });

  it('does not count a label again when another turn reads it at the same place', () => {
    const twice = page([['Коридор', 452, 428]], 90);
    expect(readPlanPage([page(FLAT), twice]).filter(r => r.name === 'Коридор')).toHaveLength(1);
  });
});

describe('подпись внутри обведённой комнаты', () => {
  const names = (...passes: string[][]): string[] => roomNames(passes.map(column));

  it('берёт слово, напечатанное на плане, а не общее название вида', () => {
    expect(names(['Прихожая'])).toEqual(['Прихожая']);
    expect(names(['Лоджия 3,2'])).toEqual(['Лоджия']);
    expect(names(['ХОЛЛ'])).toEqual(['Холл']);
    expect(names(['Совмещенный санузел'])).toEqual(['Санузел']);
    expect(names(['спальня', '12,4 м²'])).toEqual(['Спальня']);
  });

  it('исправляет ошибку чтения в букве', () => {
    expect(names(['Гостинав'])).toEqual(['Гостиная']);
    expect(names(['Прихожаа'])).toEqual(['Прихожая']);
  });

  it('кухня и гостиная без стены между ними это кухня-гостиная', () => {
    expect(names(['Кухня', 'Гостиная'])).toEqual(['Кухня-гостиная']);
    expect(names(['Кухня-', 'гостиная'])).toEqual(['Кухня-гостиная']);
    expect(names(['Кухня'], ['Столовая'])).toEqual(['Кухня-гостиная']);
  });

  it('две разные подписи отдаёт обе, одну и ту же из двух чтений считает один раз', () => {
    expect(names(['Спальня', 'Гардеробная'])).toEqual(['Спальня', 'Гардеробная']);
    expect(names(['Спальня'], ['Спальня'])).toEqual(['Спальня']);
    expect(names(['Жилая комната', 'Спальня'])).toEqual(['Спальня']);
  });

  it('обрывок из двух-трёх букв принимает, только если его видят два чтения', () => {
    expect(names(['с у'])).toEqual([]);
    expect(names(['с/у'], ['С/У'])).toEqual(['Санузел']);
    expect(names(['зал'], ['Зал'])).toEqual(['Зал']);
  });

  it('мебель, размеры и числа за подпись не принимает', () => {
    expect(names(['|| «> 10,73 ы°', '3000', 'М |='], ['ВЕЛИ ИТ Ыб'])).toEqual([]);
    expect(names(['Общая площадь 51,10'])).toEqual([]);
    expect(roomNames([])).toEqual([]);
  });
});

describe('настоящие листы: поэтажный план и план застройщика', () => {
  const sheet: Label[] = [
    ['5,3', 300, 200], ['18,1', 600, 300], ['3,0', 300, 320], ['3,3', 310, 430], ['1,5', 640, 520],
    ['Условные обозначения:', 60, 700], ['- Стена с окном и дверью', 120, 740], ['- Лестница', 120, 780], ['- Дверь остекленная', 120, 820], ['(на балкон, лоджию)', 120, 850]
  ];

  it('условные обозначения не добавляют помещений', () => {
    expect(readPlanPage([page(sheet)], true).filter(r => !r.guess)).toEqual([]);
    expect(readPlanPage([page([...sheet, ['- Балкон', 120, 890]])]).map(r => r.area)).toHaveLength(5);
    expect(text(readPlanPage([page([['Балкон', 100, 100], ['Лоджия', 500, 100]])]))).toEqual(['Балкон', 'Балкон']);
  });

  it('габариты помещения не становятся площадью', () => {
    const r = readPlanPage([page([['КУХНЯ', 100, 100], ['2.2 x 3.4 м', 95, 126], ['БАЛКОН', 500, 100], ['1.3 х 10.6 м', 495, 126], ['ГОСТИНАЯ', 100, 400], ['3,2×4,1 м', 95, 426], ['СПАЛЬНЯ', 500, 400], ['2.9 * 3.2', 495, 426]])]);
    expect(text(r)).toEqual(['Гостиная', 'Спальня', 'Кухня', 'Балкон']);
    expect(text(readPlanPage([page([['Кухня', 100, 100], ['10,2 м²', 95, 126]])]))).toEqual(['Кухня 10.2']);
  });

  it('высота потолка не становится площадью', () => {
    for (const h of ['h=2,9', 'Ь=2, 9', 'H = 2,7 м']) expect(readPlanPage([page([...sheet, [h, 300, 380]])]).map(r => r.area), h).not.toContain(Number(/\d, ?\d/.exec(h)?.[0].replace(/, ?/, '.')));
  });

  it('площадь с обозначением «S=» читается', () => {
    expect(text(readPlanPage([page([['Кухня', 100, 100], ['S=9,4 м²', 95, 126], ['Спальня', 500, 100], ['S = 14,2 м²', 495, 126]])]))).toEqual(['Спальня 14.2', 'Кухня 9.4']);
  });

  it('номер помещения, слипшийся с площадью, отделяется', () => {
    const glued: Label[] = [['210,2', 300, 200], ['18,7', 100, 200], ['6,9', 300, 420], ['13,8', 100, 600], ['5,2', 500, 200], ['2,2', 500, 300]];
    expect(text(readPlanPage([page(glued)]))).toContain('Спальня 10.2?');
    expect(readPlanPage([page(glued)]).every(r => (r.area ?? 0) < 100)).toBe(true);
    expect(text(readPlanPage([page([['710,2', 300, 200], ...glued.slice(1)])]))).toContain('Спальня 10.2?');
    expect(text(readPlanPage([page([['Мастерская', 100, 100], ['120,5 м²', 95, 126], ['Кухня', 500, 100], ['12,0 м²', 495, 126], ['Коридор', 800, 100], ['8,0 м²', 795, 126]])], true))).toContain('Мастерская 120.5');
  });

  it('заголовок «2-спальная квартира» не добавляет спален', () => {
    const r = readPlanPage([page([['СПАЛЬНАЯ', 20, 60], ['2-СПАЛЬНАЯ', 100, 140], ['КВАРТИРА NO.1', 100, 170], ['МАСТЕР СПАЛЬНЯ', 300, 500], ['3-спальный вариант', 600, 140]])]);
    expect(text(r)).toEqual(['Спальня']);
    expect(text(readPlanPage([column(['Спальная комната', 'Кухня'])]))).toEqual(['Спальня', 'Кухня']);
    expect(text(readPlanPage([column(['1 Гостиная 18,3 м²', '2 Кухня 9,4 м²', '3 Спальная 14,2 м²', '4 Ванная 4,1 м²'])]))).toContain('Спальня 14.2');
    expect(text(readPlanPage([column(['Спальная', 'Кухня'])]))).toEqual(['Спальня', 'Кухня']);
  });

  const first: Label[] = [['3,05', 620, 80], ['4,57', 560, 160], ['14,60', 760, 160], ['4,48', 200, 180], ['10,73', 260, 300], ['9,61', 500, 320], ['48,69', 830, 290], ['51,10', 830, 330]];
  const second: Label[] = [['3,03', 620, 80], ['1,87', 430, 100], ['4,37', 560, 160], ['14,60', 760, 160], ['4,48', 200, 180], ['10,73', 260, 300], ['48,59', 830, 290]];

  it('площади с двумя знаками без «м²» берутся, когда их сумма сходится с итогом на плане', () => {
    const r = readPlanPage([page(first), page(second)]);
    expect(r.map(x => x.area).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([1.87, 3.03, 4.37, 4.48, 9.61, 10.73, 14.6]);
    expect(r.every(x => x.guess)).toBe(true);
  });

  it('без сошедшейся суммы числа с двумя знаками остаются размерами стен', () => {
    expect(readPlanPage([page(first)])).toEqual([]);
    expect(readPlanPage([page([['3,94', 100, 100], ['4,38', 100, 200], ['3,01', 300, 100], ['4,92', 300, 200], ['2,85', 500, 100], ['8,50', 500, 300]])])).toEqual([]);
  });
});
