import { describe, expect, it } from 'vitest';
import type { Part } from '../../core/partdata';
import { normPart } from '../../core/partdata';
import { addDev, addLine, addPoint, addRoom, startPart } from '../../core/partedit';
import { applySay, digits, sayOf } from '../../core/partsay';

const kitchen = (): Part => startPart({ scen: 'room', room: 'Кухня' });
const adding = (): Part => startPart({ scen: 'add', room: 'Кухня' });
const say = (text: string, p: Part = kitchen()) => sayOf(text, p).map(({ id: _id, raw: _raw, ...x }) => (void _id, void _raw, x));

describe('числа словами', () => {
  it.each([
    ['три розетки', '3 розетки'],
    ['двадцать пять ампер', '25 ампер'],
    ['два с половиной', '2.5'],
    ['полтора квадрата', '1.5 квадрата'],
    ['семь с половиной киловатт', '7.5 киловатт'],
    ['две тысячи пятьсот ватт', '2500 ватт'],
    ['три на два с половиной', '3 на 2.5'],
    ['сто двадцать пять', '125'],
    ['две целых пять десятых', '2.5'],
    ['два и пять квадрата', '2.5 квадрата'],
    ['2,5 мм', '2.5 мм'],
    ['стоит одна', 'стоит 1']
  ])('%s', (from, to) => expect(digits(from)).toBe(to));
});

describe('точки', () => {
  it('добавляет точки с количеством и помещением', () => {
    expect(say('На кухне добавить три розетки')).toEqual([{ k: 'point', zone: 'Кухня', pt: 's', act: 'new', n: 3 }]);
  });
  it('действие и помещение переходят на следующие точки', () => {
    expect(say('В ванной заменить две розетки, выключатель и светильник')).toEqual([
      { k: 'point', zone: 'Ванная', pt: 's', act: 'swap', n: 2 },
      { k: 'point', zone: 'Ванная', pt: 'w', act: 'swap', n: 1 },
      { k: 'point', zone: 'Ванная', pt: 'l', act: 'swap', n: 1 }
    ]);
  });
  it('без помещения берёт то, с которым работаем', () => {
    expect(say('снять 2 розетки')).toEqual([{ k: 'point', zone: 'Кухня', pt: 's', act: 'off', n: 2 }]);
  });
  it('без глагола статус зависит от сценария', () => {
    expect(say('кухня четыре розетки')[0]).toMatchObject({ act: 'keep', n: 4 });
    expect(say('кухня четыре розетки', adding())[0]).toMatchObject({ act: 'new', n: 4 });
  });
  it('узнаёт помещение проекта со своим названием', () => {
    const p = addRoom(kitchen(), 'Спальня родителей');
    expect(say('в спальне перенести выключатель', p)[0]).toMatchObject({ zone: 'Спальня родителей', act: 'move', pt: 'w' });
  });
  it('все точки одного вида', () => {
    expect(say('заменить все розетки на кухне')).toEqual([{ k: 'point', zone: 'Кухня', pt: 's', act: 'swap', n: 4, all: true }]);
  });
  it('непонятные слова рядом с точкой не теряются', () => {
    expect(say('добавить две розетки с крышкой')[0]).toMatchObject({ n: 2, left: 'крышкой' });
  });
});

describe('помещение названо не в начале', () => {
  it('в конце фразы относится ко всей фразе', () => {
    expect(say('добавь пару розеток и один выключатель в прихожей').map(x => 'zone' in x && x.zone)).toEqual(['Прихожая', 'Прихожая']);
  });
  it('второе помещение не меняет первое', () => {
    expect(say('в ванной добавить розетку, в коридоре выключатель').map(x => 'zone' in x && x.zone)).toEqual(['Ванная', 'Коридор']);
  });
  it('два помещения сразу', () => {
    expect(say('в коридоре и в ванной добавить по одной розетке')).toEqual(['Коридор', 'Ванная'].map(zone => ({ k: 'point', zone, pt: 's', act: 'new', n: 1 })));
  });
  it('помещение перед двоеточием', () => {
    expect(say('Кухня: добавить две розетки').map(x => 'zone' in x && x.zone)).toEqual(['Кухня']);
  });
  it('в зале', () => expect(say('добавить в зале люстру')).toEqual([{ k: 'point', zone: 'Зал', pt: 'l', act: 'new', n: 1 }]));
});

describe('линии и приборы', () => {
  it('прибор получает свою линию и мощность', () => {
    expect(say('добавить духовку три с половиной киловатта')).toEqual([{ k: 'line', zone: 'Кухня', name: 'Духовой шкаф', type: 'power', act: 'new', app: { name: 'Духовой шкаф', w: 3500, said: true }, cable: {}, pts: { k: 'o', n: 1 } }]);
  });
  it('без мощности берёт типовую и помечает это', () => {
    const [x] = say('поставить бойлер в ванной');
    expect(x).toMatchObject({ k: 'line', zone: 'Ванная', name: 'Водонагреватель', act: 'new', app: { name: 'Водонагреватель' } });
    expect(x.k === 'line' && x.app && x.app.w > 0 && x.app.said).toBeFalsy();
  });
  it('розетка под прибор остаётся розеткой', () => {
    expect(say('добавить розетку под стиральную машину')[0]).toMatchObject({ k: 'line', name: 'Стиральная машина', pts: { k: 's', n: 1 } });
  });
  it('старая линия с кабелем', () => {
    expect(say('старая линия розеток, алюминий два с половиной квадрата без заземления')).toEqual([{ k: 'line', zone: 'Кухня', name: 'Розетки', type: 'socket', act: 'keep', cable: { metal: 'al', sec: 2.5, pe: 'no' } }]);
  });
  it('кабель три на два с половиной с длиной', () => {
    expect(say('проложить новую линию на розетки медь три на два с половиной двенадцать метров')[0]).toMatchObject({ k: 'line', type: 'socket', act: 'new', cable: { metal: 'cu', sec: 2.5, pe: 'yes' }, len: 12 });
  });
  it('замеры старой линии', () => {
    expect(say('старая линия света, изоляция 0,4 мегаом, петля 1,2 ом')[0]).toMatchObject({ type: 'light', cable: { ins: 0.4, zs: 1.2 } });
  });
  it('линия с точками', () => {
    expect(say('добавить линию на пять розеток')[0]).toMatchObject({ k: 'line', type: 'socket', act: 'new', pts: { k: 's', n: 5 } });
  });
  it('сечение не из ряда не принимается', () => {
    const [x] = say('старая линия розеток медь 3.7 квадрата');
    expect(x.k === 'line' && x.cable.sec).toBeUndefined();
    expect(x).toMatchObject({ left: '3.7 квадрата' });
  });
});

describe('щиток', () => {
  it.each([
    ['автомат на шестнадцать ампер', { dev: 'mcb', In: 16, n: 1 }],
    ['три автомата по 16', { dev: 'mcb', In: 16, n: 3 }],
    ['автомат C25', { dev: 'mcb', In: 25, curve: 'C', n: 1 }],
    ['автомат цэ десять', { dev: 'mcb', In: 10, curve: 'C', n: 1 }],
    ['автомат с16', { dev: 'mcb', In: 16, curve: 'C', n: 1 }],
    ['узо сорок ампер тридцать миллиампер', { dev: 'rcd', In: 40, ma: 30, n: 1 }],
    ['дифавтомат 16', { dev: 'rcbo', In: 16, n: 1 }],
    ['вводной автомат 25 ампер', { dev: 'in', In: 25, n: 1 }],
    ['реле напряжения', { dev: 'vr', n: 1 }],
    ['автомат', { dev: 'mcb', n: 1 }]
  ])('%s', (text, want) => expect(say('в щитке стоит ' + text)).toEqual([{ k: 'dev', act: 'keep', ...want }]));
  it('перечень номиналов', () => {
    expect(say('стоят два автомата на шестнадцать и один на двадцать пять')).toEqual([
      { k: 'dev', dev: 'mcb', act: 'keep', In: 16, n: 2 },
      { k: 'dev', dev: 'mcb', act: 'keep', In: 25, n: 1 }
    ]);
  });
  it('замена одного номинала на другой', () => {
    expect(say('заменить автомат 25 на 16')).toEqual([{ k: 'dev', dev: 'mcb', act: 'swap', In: 25, to: 16, n: 1 }]);
    expect(say('заменить автомат на 16')).toEqual([{ k: 'dev', dev: 'mcb', act: 'swap', to: 16, n: 1 }]);
  });
  it('замена щитка', () => expect(say('сменить щиток')).toEqual([{ k: 'panel' }]));
  it('другое реле не считается реле напряжения', () => expect(say('стоит реле времени')).toEqual([{ k: 'note', text: 'стоит реле времени' }]));
  it('предлог «с» не читается как кривая', () => expect(say('стоит автомат с 16')[0]).not.toHaveProperty('curve'));
  it('номинал не из ряда не угадывается', () => {
    const [x] = say('стоит автомат 17 ампер');
    expect(x).toMatchObject({ k: 'dev', left: '17 ампер' });
    expect(x).not.toHaveProperty('In');
  });
});

describe('помещение целиком', () => {
  it.each([
    ['заменить всю кухню', 'swap'],
    ['снять всё на кухне', 'off'],
    ['на кухне всё заменить', 'swap'],
    ['остальное не трогать', 'rest'],
    ['остальное оставить', 'rest']
  ])('%s', (text, what) => expect(say(text)).toEqual([{ k: 'mass', zone: 'Кухня', what }]));
  it('две команды в одной фразе', () => {
    expect(say('Заменить всю кухню, остальное не трогать').map(x => x.k === 'mass' && x.what)).toEqual(['swap', 'rest']);
  });
});

describe('замечания', () => {
  it.each([
    'Искрит розетка в коридоре',
    'Хозяйка просила позвонить вечером',
    'Не работает свет, выбивает автомат',
    'Не добавлять розетки на кухне',
    'Нет доступа к распредкоробке'
  ])('%s', text => expect(say(text)).toEqual([{ k: 'note', text }]));
  it('понятное и непонятное в одной записи', () => {
    expect(say('Добавить две розетки на кухне. Обои не снимать').map(x => x.k)).toEqual(['point', 'note']);
  });
  it('слово «замечание» оставляет текст как есть', () => {
    expect(say('Замечание: добавить розетки весной')).toEqual([{ k: 'note', text: 'добавить розетки весной' }]);
  });
  it('пустой текст', () => expect(say('  ,. ')).toEqual([]));
});

describe('запись в проект', () => {
  const run = (text: string, p: Part = kitchen()): Part => applySay(p, sayOf(text, p));
  const count = (p: Part, act: string, k = 's'): number => p.points.filter(q => q.k === k && q.act === act).reduce((s, q) => s + q.n, 0);
  it('новые точки добавляются к старым', () => {
    const p = run('добавить три розетки');
    expect([count(p, 'keep'), count(p, 'new')]).toEqual([4, 3]);
  });
  it('замена берёт точки из имеющихся', () => {
    const p = run('заменить три розетки');
    expect([count(p, 'keep'), count(p, 'swap')]).toEqual([1, 3]);
    expect(p.points.filter(q => q.act === 'swap').every(q => q.sure === 'yes')).toBe(true);
  });
  it('если точек меньше, чем сказано, недостающие добавляются', () => {
    const p = run('снять шесть розеток');
    expect([count(p, 'keep'), count(p, 'off')]).toEqual([0, 6]);
  });
  it('сказанное количество заменяет черновик, а не прибавляется', () => {
    const p = run('есть шесть розеток');
    expect(count(p, 'keep')).toBe(6);
    expect(p.points.filter(q => q.k === 's').every(q => q.sure === 'yes')).toBe(true);
  });
  it('сведения о старой линии попадают в неё, а не создают вторую', () => {
    const p = run('старая линия розеток алюминий 2.5 без земли');
    expect(p.lines.filter(l => l.type === 'socket')).toHaveLength(1);
    expect(p.lines[0]).toMatchObject({ sure: 'yes', cable: { metal: 'al', sec: 2.5, pe: 'no' } });
  });
  it('прибор создаёт линию и вывод', () => {
    const p = run('добавить духовку 3 киловатта');
    const l = p.lines.find(x => x.name === 'Духовой шкаф');
    expect(l).toMatchObject({ act: 'new', type: 'power', apps: [{ name: 'Духовой шкаф', w: 3000, n: 1 }] });
    expect(p.points.find(q => q.line === l?.id)).toMatchObject({ k: 'o', act: 'new' });
  });
  it('старый прибор помечен как бывший', () => {
    expect(run('стоит бойлер 2 киловатта').lines.find(x => x.name === 'Водонагреватель')).toMatchObject({ act: 'keep', apps: [{ was: true }] });
  });
  it('новое помещение появляется в списке', () => {
    expect(run('в спальне добавить две розетки').rooms.map(r => r.name)).toEqual(['Кухня', 'Спальня']);
  });
  it('аппараты встают в щиток, вводной уточняется, а не повторяется', () => {
    const p = run('стоят вводной автомат 25 ампер и три автомата 16');
    expect(p.devs.map(d => [d.kind, d.In])).toEqual([['in', 25], ['mcb', 16], ['mcb', 16], ['mcb', 16]]);
  });
  it('снятый аппарат ищется среди стоящих', () => {
    const p = addDev(addDev(kitchen(), { kind: 'mcb', In: 16 }), { kind: 'mcb', In: 25 });
    expect(run('снять автомат 25', p).devs.map(d => d.act)).toEqual(['keep', 'keep', 'off']);
  });
  it('новый номинал записан как замена, старый сохранён', () => {
    const p = addDev(kitchen(), { kind: 'mcb', In: 25 });
    expect(run('заменить автомат 25 на 16', p).devs[1]).toMatchObject({ In: 25, act: 'swap', to: { In: 16 } });
  });
  it('замена щитка отмечена в щитке', () => expect(run('заменить щиток').panel.swap).toBe(true));
  it('неразобранные слова сохраняются в задачах', () => {
    expect(run('добавить розетку возле окна').todo?.map(n => n.text)).toEqual(['добавить розетку возле окна']);
  });
  it('замечание записывается в задачи', () => {
    expect(run('Искрит розетка в коридоре').todo?.map(n => n.text)).toEqual(['Искрит розетка в коридоре']);
  });
  it('заменить всю кухню', () => {
    const p = run('заменить всю кухню');
    expect(p.lines.every(l => l.act === 'swap')).toBe(true);
  });
  it('результат проходит очистку без потерь', () => {
    const p = run('Кухня: заменить три розетки, добавить духовку 3.5 кВт. Искрит выключатель. Стоят два автомата 16');
    expect(normPart(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it('точка на фото сохраняет место', () => {
    let p = addLine(kitchen(), { name: 'Линия', type: 'socket', zone: 'Кухня', act: 'keep' });
    p = { ...p, points: [] };
    p = addPoint(p, { zone: 'Кухня', k: 's', photo: 'f1', x: 10, y: 20 });
    expect(run('заменить розетку', p).points).toMatchObject([{ photo: 'f1', x: 10, act: 'swap' }]);
  });
});
