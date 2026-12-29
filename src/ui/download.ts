import type { Project } from '../core/types';
import { MAX_BACKUP_BYTES, backupArchive, markBackup } from '../store/backup';
import type { Skipped } from '../store/backup';

export const backupText = ({ absent, over }: Skipped): string => 'Резервная копия подготовлена'
  + (absent ? ' без ' + absent + ' фото, которых нет на этом устройстве' : '')
  + (over ? (absent ? ' и' : '') + ' без ' + over + ' фото: копия была бы больше ' + MAX_BACKUP_BYTES / 1024 / 1024 + ' МБ' : '');

export const fileBase = (name: string): string => (name.toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ampli').slice(0, 40);

export function download(name: string, data: string | Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportBackup(list: Project[], now = Date.now(), mydata?: unknown): Promise<Skipped | false> {
  try {
    const f = await backupArchive(list, now, mydata);
    download(f.name, f.text, 'application/json');
    markBackup(now);
    return f.skipped;
  } catch (e) {
    void e;
    return false;
  }
}
