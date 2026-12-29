import type { Project } from '../core/types';
import { slug } from '../core/project';
import { APP_VERSION, normsEdition } from '../core/version';
import { canShareFile, shareFile } from './shareFile';
import { toastBad, toastOk } from './toast';

const projectText = ({ live, signCode, pass, asks, team, pay, visits, ...x }: Project): string => {
  void live;
  void signCode;
  void pass;
  void asks;
  void team;
  void pay;
  void visits;
  return JSON.stringify({ app: 'ampli', version: 1, appVersion: APP_VERSION, norms: normsEdition(), ...x }, null, 2);
};

const shareName = (x: Project): string => 'ampli-' + slug(x.name) + '.txt';

export function saveProjectFile(x: Project): void {
  try {
    const u = URL.createObjectURL(new Blob([projectText(x)], { type: 'application/json' }));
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

export const canShareProject = (x: Project): boolean => canShareFile(shareName(x), 'ampli');

export async function shareProjectFile(x: Project): Promise<void> {
  try {
    if (await shareFile('Проект Ampli: ' + (x.name || 'Без названия'), shareName(x), projectText(x)) === 'sent') toastOk('Файл передан');
  } catch (e) {
    void e;
    saveProjectFile(x);
  }
}
