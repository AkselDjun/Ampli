import { referencedPhotoIds } from '../../core/photos';
import { describe, expect, it } from 'vitest';
import { reducer } from '../../store/reducer';
import { fullProject, withoutIds } from '../integration/full';
import type { Project } from '../../core/types';

describe('копия проекта', () => {
  it('сохраняет фото групп с подписями и трассами', () => {
    const p = fullProject();
    expect((p.photos ?? []).length).toBeGreaterThan(0);
    const s = reducer({ cur: p.id, list: [p], sel: null }, { t: 'dupProject', id: p.id, photos: Object.fromEntries([...referencedPhotoIds([p])].map(id => [id, id + '-copy'])) });
    expect((withoutIds(s.list[1]) as Project).photos).toHaveLength((p.photos ?? []).length);
  });
});
