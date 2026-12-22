import { describe, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { contentFor } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';
import { removedLine } from '../../store/removed';
import type { State } from '../../store/reducer';
import type { Photo } from '../../core/types';

const photo = (id: string, line: string): Photo => ({ id, line, tag: 'wall', note: 'стена', at: 1 }) as Photo;

const start = (): State => {
  const p = newProject(contentFor('k1', true), 'Т');
  const [a, b, c] = p.lines;
  p.lines[1] = { ...b, meas: { zs: 0.8 }, notes: [{ id: 'n1', t: 'за шкафом', at: 1 }] };
  p.photos = [photo('f1', a.id), photo('f2', b.id), photo('f3', c.id)];
  const q = newProject(contentFor('studio', true), 'Другой');
  return { ...init({ list: [p, q], cur: p.id }), sel: b.id };
};

describe('возврат удалённой группы', () => {
  it('ставит группу на место с приборами, замерами, заметками и фото', () => {
    const s = start();
    const id = cur(s).lines[1].id;
    const was = removedLine(s, id)!;
    const gone = reducer(s, { t: 'delLine', id });
    expect(cur(gone).lines.some(l => l.id === id)).toBe(false);
    const back = reducer(gone, { t: 'restoreLine', was });
    expect(cur(back).lines).toEqual(cur(s).lines);
    expect(cur(back).photos).toEqual(cur(s).photos);
    expect(back.sel).toBe(id);
  });

  it('не теряет фото, добавленное после удаления', () => {
    const s = start();
    const id = cur(s).lines[1].id;
    const was = removedLine(s, id)!;
    const added = reducer(reducer(s, { t: 'delLine', id }), { t: 'photoAdd', photo: photo('f9', cur(s).lines[0].id) });
    expect(cur(reducer(added, { t: 'restoreLine', was })).photos?.map(x => x.id)).toEqual(['f1', 'f2', 'f3', 'f9']);
  });

  it('возвращает группу в её проект, даже если открыт другой', () => {
    const s = start();
    const from = s.cur;
    const id = cur(s).lines[0].id;
    const was = removedLine(s, id)!;
    const other = reducer(reducer(s, { t: 'delLine', id }), { t: 'openProject', id: s.list[1].id });
    const back = reducer(other, { t: 'restoreLine', was });
    expect(back.cur).toBe(other.cur);
    expect(back.sel).toBe(other.sel);
    expect(back.list.find(p => p.id === from)?.lines[0].id).toBe(id);
    expect(cur(back).lines).toEqual(cur(other).lines);
  });

  it('не добавляет группу второй раз и не падает без проекта', () => {
    const s = start();
    const was = removedLine(s, cur(s).lines[1].id)!;
    expect(reducer(s, { t: 'restoreLine', was })).toBe(s);
    expect(removedLine(s, 'нет')).toBeNull();
    expect(reducer(s, { t: 'restoreLine', was: { ...was, project: 'нет' } })).toBe(s);
  });
});
