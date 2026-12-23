import { describe, expect, it } from 'vitest';
import type { Action, State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import { removedLine } from '../../store/removed';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';

const start = (supply = 1): State => {
  const p = newProject(blank(), 'Дом');
  return init({ list: [{ ...p, cfg: { ...p.cfg, supply } }], cur: p.id } as State);
};
const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);
const feedOf = (s: State) => {
  const f = cur(s).lines.find(l => l.feed);
  if (!f) throw new Error('no feed');
  return f;
};

describe('подщитки в проекте', () => {
  it('новый подщиток открывается сам, новые группы попадают в него', () => {
    const s = run(start(), { t: 'addLine', type: 'light' }, { t: 'addBoard' });
    const f = feedOf(s);
    expect(s.sel).toBe(f.id);
    expect(s.board).toBe(f.id);
    expect(f.type).toBe('power');
    const n = run(s, { t: 'addLine', type: 'socket' });
    expect(cur(n).lines.map(l => l.board)).toEqual([undefined, undefined, f.id]);
    expect(n.board).toBe(f.id);
  });

  it('имена подщитков не повторяются, в трёхфазной сети питание трёхфазное', () => {
    const s = run(start(3), { t: 'addBoard' }, { t: 'board', id: '' }, { t: 'addBoard' });
    expect(cur(s).lines.map(l => l.name)).toEqual(['Подщиток', 'Подщиток 2']);
    expect(cur(s).lines.every(l => l.phase === '3')).toBe(true);
  });

  it('выбор группы открывает её щиток, а карточка питания не закрывает подщиток', () => {
    const s = run(start(), { t: 'addLine', type: 'light' }, { t: 'addBoard' }, { t: 'addLine', type: 'socket' });
    const [a, f, b] = cur(s).lines;
    expect(run(s, { t: 'select', id: a.id }).board ?? '').toBe('');
    expect(run(s, { t: 'select', id: a.id }, { t: 'select', id: b.id }).board).toBe(f.id);
    expect(run(s, { t: 'select', id: f.id }).board).toBe(f.id);
    expect(run(s, { t: 'select', id: a.id }, { t: 'select', id: f.id }).board ?? '').toBe('');
    expect(run(s, { t: 'board', id: '' }).sel).toBe(a.id);
    expect(run(s, { t: 'board', id: '' }, { t: 'board', id: f.id }).sel).toBe(b.id);
  });

  it('удалённый подщиток отдаёт группы главному, а возврат собирает его снова', () => {
    const s = run(start(), { t: 'addBoard' }, { t: 'addLine', type: 'socket' });
    const f = feedOf(s);
    const was = removedLine(s, f.id);
    if (!was) throw new Error('no removed');
    const gone = run(s, { t: 'delLine', id: f.id });
    expect(gone.board ?? '').toBe('');
    expect(cur(gone).lines).toHaveLength(1);
    const back = run(gone, { t: 'restoreLine', was });
    expect(cur(back).lines.find(l => !l.feed)?.board).toBe(f.id);
  });

  it('после удаления последней группы открытым остаётся тот же щиток', () => {
    const s = run(start(), { t: 'addLine', type: 'light' }, { t: 'addBoard' }, { t: 'addLine', type: 'socket' });
    const f = feedOf(s);
    const n = run(s, { t: 'delLine', id: cur(s).lines[2].id });
    expect(n.board).toBe(f.id);
    expect(n.sel).toBe(f.id);
  });

  it('настройки подщитка меняются отдельно от параметров сети', () => {
    const s = run(start(), { t: 'addBoard' });
    const id = feedOf(s).id;
    const n = run(s, { t: 'boardSet', id, field: 'prot', value: 'rcd' }, { t: 'boardSet', id, field: 'ko', value: '0,7' }, { t: 'boardSet', id, field: 'away', value: true });
    expect(feedOf(n).feed).toEqual({ prot: 'rcd', ko: '0,7', away: true });
    expect(cur(n).cfg).toEqual(cur(s).cfg);
    expect(feedOf(run(n, { t: 'boardSet', id, field: 'prot', value: null }, { t: 'boardSet', id, field: 'away', value: null })).feed).toEqual({ ko: '0,7' });
  });

  it('УЗО помещения в подщитке настраивается своим набором', () => {
    const s = run(start(), { t: 'addBoard' });
    const n = run(s, { t: 'uzoDev', zone: 'Баня', field: 'rt', value: 'A' });
    expect(feedOf(n).feed?.uzoSet).toEqual({ Баня: { rt: 'A' } });
    expect(cur(n).cfg.uzoSet).toBeUndefined();
  });

  it('группу можно перенести в другой щиток, а подщиток нельзя', () => {
    const s = run(start(), { t: 'addLine', type: 'light' }, { t: 'addBoard' });
    const [a, f] = cur(s).lines;
    const n = run(s, { t: 'lineBoard', id: a.id, board: f.id });
    expect(cur(n).lines[0].board).toBe(f.id);
    expect(cur(run(n, { t: 'lineBoard', id: a.id, board: '' })).lines[0].board).toBeUndefined();
    expect(cur(run(s, { t: 'lineBoard', id: f.id, board: f.id })).lines[1].board).toBeUndefined();
    expect(cur(run(s, { t: 'lineBoard', id: a.id, board: 'нет' })).lines[0].board).toBeUndefined();
  });

  it('разделённая группа остаётся в своём подщитке, тип питания подщитка не меняется', () => {
    let s = run(start(), { t: 'addBoard' }, { t: 'addLine', type: 'power' });
    const f = feedOf(s);
    const id = cur(s).lines[1].id;
    s = run(s, { t: 'addApp', line: id, name: 'Каменка', w: 6000 }, { t: 'addApp', line: id, name: 'Котёл', w: 6000 }, { t: 'splitLine', id, mode: 'largest' });
    expect(cur(s).lines.map(l => l.board)).toEqual([undefined, f.id, f.id]);
    expect(feedOf(run(s, { t: 'lineType', id: f.id, type: 'light' })).type).toBe('power');
  });

  it('порядок групп меняется внутри щитка', () => {
    const s = run(start(), { t: 'addLine', type: 'light' }, { t: 'addBoard' }, { t: 'addLine', type: 'socket' }, { t: 'addLine', type: 'light' });
    const [a, , b, c] = cur(s).lines;
    expect(cur(run(s, { t: 'moveLine', id: c.id, to: b.id })).lines.filter(l => l.board).map(l => l.id)).toEqual([c.id, b.id]);
    expect(cur(run(s, { t: 'moveLine', id: c.id, to: a.id })).lines).toEqual(cur(s).lines);
  });

  it('выравнивание фаз не трогает группы однофазного подщитка', () => {
    let s = run(start(3), { t: 'addBoard' });
    const f = feedOf(s);
    s = run(s, { t: 'linePhase', id: f.id, phase: 'L2' }, { t: 'addLine', type: 'socket' });
    const id = cur(s).lines[1].id;
    s = run(s, { t: 'addApp', line: id, name: 'Чайник', w: 2000 });
    const was = cur(s).lines[1].phase;
    expect(cur(run(s, { t: 'balance' })).lines[1].phase).toBe(was);
    expect(cur(run(s, { t: 'balance' })).lines[0].phase).not.toBe('3');
  });
});
