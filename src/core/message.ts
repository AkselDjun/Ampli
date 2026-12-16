import type { Project } from './types';

export type MsgKind = 'project' | 'owner' | 'estimate';

const where = (p: Project): string => (p.address.trim() ? ' по адресу ' + p.address.trim() : '');
const hello = (p: Project): string => (p.client.trim() ? 'Здравствуйте, ' + p.client.trim() + '!' : 'Здравствуйте!');

export function shareText(kind: MsgKind, p: Project, url: string, locked = false): string {
  if (locked && kind === 'owner') return 'Паспорт электрощитка защищён паролем. Пароль пришлю отдельным сообщением. Сохраните ссылку: ' + url;
  if (locked && kind === 'project') return 'Проект Ampli защищён паролем. Пароль пришлю отдельным сообщением. Откройте ссылку, чтобы добавить проект себе: ' + url;
  if (kind === 'estimate') return hello(p) + ' Подготовил смету на электромонтаж' + where(p) + '. По ссылке смета, этапы работ и реквизиты для оплаты, там же можно согласовать смету: ' + url;
  if (kind === 'owner') return hello(p) + ' Паспорт электрощитка' + where(p) + ': какая группа на каком автомате, сколько можно включать и что делать, если автомат выключился. Сохраните ссылку: ' + url;
  return 'Проект «' + (p.name.trim() || 'Без названия') + '»' + where(p) + '. Откройте ссылку, чтобы добавить его себе: ' + url;
}

export function viberUrl(text: string): string {
  return 'viber://forward?text=' + encodeURIComponent(text);
}

export function telegramUrl(text: string, url: string): string {
  const rest = text.includes(url) ? text.replace(url, '').replace(/[\s:]+$/, '') : text;
  return 'https://t.me/share/url?url=' + encodeURIComponent(url) + (rest ? '&text=' + encodeURIComponent(rest) : '');
}
