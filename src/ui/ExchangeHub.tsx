import type { DragEvent, ReactNode, RefObject } from 'react';
import { useEffect, useState } from 'react';
import type { Project } from '../core/types';
import { backupWhen, dataStats } from '../core/exchange';
import { dfmt, fmt, plural } from '../core/format';
import { slug } from '../core/project';
import { initials } from '../core/recent';
import { isArchived } from '../core/projlist';
import { profileSteps } from '../core/profile';
import { useLib } from '../store/LibContext';
import { Button, Field } from './kit';
import { Tip } from './common';
import { ShareBlock } from './ShareBlock';
import { ProblemBlock } from './ProblemBlock';
import { IconBook, IconBug, IconChev, IconDown, IconDownload, IconFolder, IconLock, IconUpload } from './Icons';
import '../styles/exchange.css';

const MB = 1024 * 1024;

function useUsage(): number | null {
  const [used, setUsed] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const est = typeof navigator !== 'undefined' ? navigator.storage?.estimate : undefined;
    if (!est) return;
    est.call(navigator.storage).then(e => { if (live && typeof e.usage === 'number') setUsed(e.usage); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return used;
}

const projWord = (n: number): string => plural(n, ['проект', 'проекта', 'проектов']);

export function ExchangeHub({
  list, cur, p, now, pass, onPass, last, onBackup, onSave, fileRef, onFile, onLib, unlock, extra
}: {
  list: Project[];
  cur: string;
  p: Project;
  now: number;
  pass: string;
  onPass: (v: string) => void;
  last: number;
  onBackup: () => void;
  onSave: (x: Project) => void;
  fileRef: RefObject<HTMLInputElement | null>;
  onFile: (f: File) => void;
  onLib: () => void;
  unlock: ReactNode;
  extra?: ReactNode;
}) {
  const { lib } = useLib();
  const used = useUsage();
  const [pick, setPick] = useState(cur);
  const [over, setOver] = useState(false);
  const [wasCur, setWasCur] = useState(cur);
  if (cur !== wasCur) {
    setWasCur(cur);
    setPick(cur);
  }
  const s = dataStats(list, last, now);
  const steps = profileSteps(lib.brand);
  const done = steps.filter(x => x.done).length;
  const pickable = list.filter(x => x.id === cur || !isArchived(x));
  const sendP = pick === cur ? p : (list.find(x => x.id === pick) ?? p);
  const meta = [sendP.id === cur ? 'Открыт' : '', sendP.lines.length + ' ' + plural(sendP.lines.length, ['группа', 'группы', 'групп']), sendP.address].filter(Boolean).join(' · ');
  const fileName = 'ampli-' + slug(sendP.name) + '.json' + (pass ? ', с паролем' : '');
  const when = backupWhen(s.days);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) onFile(f);
  };
  const kpis = (
    <div className="xh-kpis" role="list" aria-label="Данные на этом устройстве">
      <div className="xh-kpi" role="listitem">
        <span>Проекты</span>
        <b>{s.projects} <small>{s.photos ? 'и ' + s.photos + ' фото' : projWord(s.projects)}</small></b>
        <em>{used !== null ? 'занято ' + fmt(Math.max(used / MB, 0.1), 1) + ' МБ в браузере' : 'только в этом браузере'}</em>
      </div>
      <div className={'xh-kpi' + (s.due ? ' warn' : '')} role="listitem">
        <span>Резервная копия</span>
        {s.days === null ? <b className="xh-kpi-t">Не сохранялась</b> : s.days < 2 ? <b className="xh-kpi-t">{when[0].toUpperCase() + when.slice(1)}</b> : <b>{s.days} <small>{plural(s.days, ['день', 'дня', 'дней'])} назад</small></b>}
        <em>{s.days === null ? 'сохраните все проекты в файл' : s.changed ? 'после неё изменено ' + s.changed + ' ' + projWord(s.changed) : 'после неё изменений нет'}</em>
      </div>
      <div className={'xh-kpi' + (pass ? ' ok' : '')} role="listitem">
        <span>Пароль для ссылок и файлов</span>
        <b className="xh-kpi-t">{pass ? 'Задан' : 'Не задан'}</b>
        <em>{pass ? 'ссылки и файлы шифруются' : 'ссылки и файлы открыты'}</em>
      </div>
      <div className="xh-kpi" role="listitem">
        <span>Мои данные</span>
        <b>{done} <small>из {steps.length}</small></b>
        <em>реквизиты для документов</em>
      </div>
    </div>
  );
  return (
    <div className="xh">
      <div className="xh-main">
        <h2 className="xh-title">Данные на этом устройстве</h2>
        {kpis}
        <section className="xh-card xh-send" aria-labelledby="xh-send-t">
          <div className="xh-h">
            <h3 id="xh-send-t">Отправить проект</h3>
            <span className="muted">на другое устройство или коллеге</span>
            <Tip label="Что увидит получатель">Проект целиком лежит в ссылке, без сервера. Получатель добавит себе копию. Фото, заметки, этап и подписи не передаются. Файл подходит для архива и почты.</Tip>
          </div>
          <div className="xh-pick">
            <span className="xh-ava" aria-hidden="true">{initials(sendP.name || 'Без названия')}</span>
            <div className="xh-pick-t"><b>{sendP.name || 'Без названия'}</b><span>{meta}</span></div>
            {pickable.length > 1 && (
              <label className="xh-pick-sel">
                <IconDown />
                <span className="xh-pick-l">Другой проект</span>
                <select aria-label="Проект для отправки" value={sendP.id} onChange={e => setPick(e.target.value)}>
                  {pickable.map(x => <option key={x.id} value={x.id}>{x.name || 'Без названия'}{x.id === cur ? ' (открыт)' : ''}</option>)}
                </select>
              </label>
            )}
          </div>
          <ShareBlock key={sendP.id} p={sendP} password={pass} file={{ name: fileName, save: () => onSave(sendP) }} />
        </section>
        <section className="xh-card xh-bk" aria-labelledby="xh-bk-t">
          <div className="xh-h">
            <h3 id="xh-bk-t">Резервная копия всех проектов</h3>
            {s.due ? <span className="xh-pill warn"><i aria-hidden="true" />Пора сохранить</span> : last ? <span className="xh-pill ok"><i aria-hidden="true" />Свежая</span> : null}
          </div>
          <div className="xh-bk-b">
            <div className="xh-bk-t">
              <p>{last ? 'Последняя копия ' + dfmt(last) + ', ' + when + '.' : 'Копия ещё не сохранялась.'} {s.projects ? 'В файл попадут ' + s.projects + ' ' + projWord(s.projects) + ', фото и «Мои данные»' + (pass ? ', файл будет с паролем.' : '.') : 'Примеры в копию не входят, в неё попадут ваши проекты и «Мои данные».'}</p>
              <p className="muted">Сохраняйте копию раз в неделю: если браузер очистит данные или телефон сломается, проекты вернутся из файла.</p>
            </div>
            <Button variant={s.due ? 'tonal' : 'default'} onClick={onBackup}><IconDownload />Сохранить резервную копию</Button>
          </div>
        </section>
        <section className="xh-card xh-open" aria-labelledby="xh-open-t">
          <div className="xh-h">
            <h3 id="xh-open-t">Открыть файл</h3>
            <span className="muted">проект или резервная копия .json, до 32 МБ</span>
          </div>
          <div
            className={'xh-drop' + (over ? ' on' : '')}
            onDragOver={e => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={drop}
          >
            <IconUpload />
            <p className="xh-drop-t">Перетащите файл сюда или выберите его на устройстве. Файл с паролем спросит пароль.</p>
            <Button onClick={() => fileRef.current?.click()}><IconFolder />Открыть из файла</Button>
          </div>
          <input
            className="pj-file"
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            tabIndex={-1}
            aria-hidden="true"
            onChange={e => {
              const f = e.target.files && e.target.files[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
          {unlock}
        </section>
      </div>
      <div className="xh-side">
        <section className="xh-card xh-pass" aria-labelledby="xh-pass-t">
          <div className="xh-h"><IconLock /><h3 id="xh-pass-t">Защита паролем</h3>{pass && <span className="xh-pill ok"><i aria-hidden="true" />Задан</span>}</div>
          <Field id="filePass" label="Пароль для ссылки и файлов" hint="Запишите пароль и отправляйте его отдельно от ссылки. Он нигде не сохраняется, забытый пароль не восстановить.">
            <input id="filePass" type="password" autoComplete="new-password" maxLength={128} placeholder="Необязательно" value={pass} onChange={e => onPass(e.target.value)} />
          </Field>
          <p className="xh-note">{pass ? 'Ссылка на проект, файл и резервная копия будут зашифрованы.' : 'Без пароля ссылка и файлы открываются у любого, кто их получит.'} Ссылка для заказчика остаётся открытой.</p>
        </section>
        <div className="xh-card xh-more">
          <div className="xh-row">
            <IconBook />
            <span className="xh-row-t"><button type="button" aria-describedby="xh-lib-d" onClick={onLib}><span className="vh">Открыть </span>Мои данные</button><small id="xh-lib-d">Реквизиты, цены и шаблоны, перенос файлом</small></span>
            <IconChev className="chev" />
          </div>
          <details className="pj-more xh-prob">
            <summary>Сообщить о проблеме<small>Отчёт без проектов и контактов</small><span className="xh-row-i"><IconBug /></span></summary>
            <div className="pj-more-b"><ProblemBlock bare /></div>
          </details>
        </div>
        {extra}
      </div>
    </div>
  );
}
