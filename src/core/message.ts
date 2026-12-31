import type { Project } from './types';

export type MsgKind = 'project' | 'owner' | 'estimate';

export const whereAt = (p: Project): string => (p.address.trim() ? ' по адресу ' + p.address.trim() : '');
export const hello = (p: Project): string => (p.client.trim() ? 'Здравствуйте, ' + p.client.trim() + '!' : 'Здравствуйте!');

export function shareText(kind: MsgKind, p: Project, url: string, code = false): string {
  if (kind === 'estimate') return hello(p) + ' Подготовил смету на электромонтаж' + whereAt(p) + '. По ссылке смета, этапы работ и реквизиты для оплаты, там же можно согласовать смету' + (code ? ' (код для согласования сообщу отдельно)' : '') + ': ' + url;
  if (kind === 'owner') return hello(p) + ' Паспорт электрощитка' + whereAt(p) + ': какая группа на каком автомате, сколько можно включать и что делать, если автомат выключился. Сохраните ссылку: ' + url;
  return 'Проект «' + (p.name.trim() || 'Без названия') + '»' + whereAt(p) + '. Откройте ссылку, чтобы добавить его себе: ' + url;
}

export const VIBER_MAX = 200;
export const TELEGRAM_MAX = 4096;

const without = (text: string, url: string): string => text.replace(url, '').replace(/[\s:]+$/, '').trim();

export const linkApart = (text: string, url: string): boolean => url !== '' && url.length > VIBER_MAX && text.includes(url);

export function viberUrl(text: string, url = ''): string {
  const long = text.length > VIBER_MAX && url !== '' && text.includes(url);
  const t = !long ? text : linkApart(text, url) ? without(text, url) : url + '\n' + without(text, url);
  return 'viber://forward?text=' + encodeURIComponent(t);
}

export function telegramUrl(text: string, url: string): string {
  if (!url) return 'https://t.me/share/url?url=' + encodeURIComponent(text);
  const rest = text.includes(url) ? without(text, url) : text;
  return 'https://t.me/share/url?url=' + encodeURIComponent(url) + (rest ? '&text=' + encodeURIComponent(rest) : '');
}
