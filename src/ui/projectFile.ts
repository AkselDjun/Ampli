import type { Project } from '../core/types';
import { slug } from '../core/project';
import { APP_VERSION, normsEdition } from '../core/version';
import { toastBad, toastOk } from './toast';

export function saveProjectFile(x: Project): void {
  try {
    const text = JSON.stringify({ app: 'ampli', version: 1, appVersion: APP_VERSION, norms: normsEdition(), ...x }, null, 2);
    const u = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = u;
    a.download = 'ampli-' + slug(x.name) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(u), 2000);
    toastOk('Файл сохранён');
  } catch (e) {
    void e;
    toastBad('Не удалось сохранить файл на этом устройстве');
  }
}
