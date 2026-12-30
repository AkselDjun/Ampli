import { describe, expect, it } from 'vitest';
import type { Photo } from '../../core/types';
import type { State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import { PHOTO_LIMIT, actPhotos } from '../../core/photos';
import { newProject } from '../../core/project';
import { mkLine } from '../../core/templates';
import { sample } from '../demo';

describe('«Заменить группы» в черновике', () => {
  it('фото удалённых групп не остаются в проекте без группы: в акте и в пределе 40 фото', () => {
    const p = newProject(sample(), 'Квартира');
    const photos = Array.from({ length: PHOTO_LIMIT }, (_q, i): Photo => ({ id: 'ph' + i, line: p.lines[i % p.lines.length].id, tag: 'wall', note: '', at: 1 }));
    let s = init({ list: [{ ...p, photos }], cur: p.id } as State);
    const kept = cur(reducer(s, { t: 'delLine', id: p.lines[0].id })).photos ?? [];
    expect(kept.some(q => q.line === p.lines[0].id), 'удаление группы убирает её фото').toBe(false);
    s = reducer(s, { t: 'planApply', lines: [{ ...mkLine('Розетки', 'socket', 10, [['Чайник', 2000, 1]]), id: 'new' }], rooms: [] });
    expect(actPhotos(cur(s).photos, cur(s).lines).filter(q => !q.group), 'фото без группы в приложении к акту').toHaveLength(0);
    s = reducer(s, { t: 'photoAdd', photo: { id: 'fresh', line: 'new', tag: 'wall', note: '', at: 2 } });
    expect((cur(s).photos ?? []).filter(q => q.line === 'new'), 'фото новой группы').toHaveLength(1);
  });
});
