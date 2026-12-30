import type { Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import { toastBad, toastOk } from '../toast';

export async function expandProject(p: Project, dispatch: (a: Action) => void): Promise<void> {
  const { part } = p;
  if (!part) return;
  try {
    const [{ expandPart }, { wholePlan }] = await Promise.all([import('../../core/partedit'), import('../../core/partmap')]);
    const name = (p.name || 'Без названия') + ', весь объект';
    dispatch({ t: 'addProject', content: expandPart(part), ...(p.plan ? { plan: wholePlan(part, p.plan) } : {}), name, address: p.address, client: p.client, author: p.author, ...(p.acts ? { acts: p.acts } : {}), ...(p.proto ? { proto: p.proto } : {}) });
    toastOk('Создан полный проект: ' + name + '. Частичный остался в списке');
  } catch (e) {
    void e;
    toastBad('Полный проект не создан. Проверьте интернет и попробуйте ещё раз');
  }
}
