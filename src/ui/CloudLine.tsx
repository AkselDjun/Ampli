import type { CloudView } from '../store/cloudstate';
import { useCloudView } from '../store/cloudstate';
import { plural } from '../core/format';
import '../styles/cloudline.css';
import { ACCOUNT_ON, useAccount, useCloudOn } from './account';

const time = (at: number): string => new Date(at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });

const TEXT: Record<CloudView['phase'], string> = {
  off: 'Проекты сохраняются в аккаунт',
  wait: 'Проекты ещё сохраняются в аккаунт',
  busy: 'Сверяем проекты с аккаунтом…',
  ok: 'Проекты сохранены в аккаунт',
  offline: 'Нет связи. Проекты уйдут в аккаунт, когда появится интернет',
  'signed-out': 'Вы не вошли в аккаунт, новые изменения в него не уходят',
  unverified: 'Подтвердите почту по ссылке из письма, и проекты начнут сохраняться в аккаунт',
  'other-tab': 'Проекты сохраняет в аккаунт другая вкладка Ampli',
  conflict: 'Проект изменён в другой вкладке. Обновите страницу, чтобы продолжить сохранение в аккаунт',
  error: 'Не удалось сохранить проекты в аккаунт. Повторим сами'
};

export const cloudText = (v: CloudView): string => [
  TEXT[v.phase] + (v.phase === 'ok' && v.at ? ' в ' + time(v.at) : ''),
  v.big.length > 0 && 'Слишком большие и остались только здесь: ' + v.big.map(n => '«' + n + '»').join(', '),
  v.held > 0 && v.held + ' ' + plural(v.held, ['проект сохранён', 'проекта сохранены', 'проектов сохранены']) + ' в новой версии Ampli. Обновите страницу, чтобы открыть'
].filter(Boolean).join('. ');

export function CloudLine({ offer }: { offer: boolean }) {
  const on = useCloudOn();
  const account = useAccount();
  const v = useCloudView();
  if (!ACCOUNT_ON || (!on && !offer)) return null;
  const bad = v.phase === 'error' || v.phase === 'signed-out' || v.phase === 'unverified' || v.phase === 'conflict' || v.big.length > 0 || v.held > 0;
  return (
    <p className={'cloud-line' + (on && bad ? ' warn' : '')}>
      <span>{on ? cloudText(v) : 'Эти проекты есть только на этом устройстве. С аккаунтом они откроются и на другом телефоне или компьютере'}</span>
      <a href={account || on ? './account.html' : './account.html#new'}>{on ? (v.phase === 'signed-out' ? 'Войти' : 'Аккаунт') : account ? 'Включить' : 'Создать аккаунт'}</a>
    </p>
  );
}
