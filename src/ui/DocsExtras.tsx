import { useState } from 'react';
import { allCalcs } from '../core/boards';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import type { Gap } from '../core/ready';
import type { SignRole } from '../core/signs';
import { SIGN_LABEL, SIGN_ROLES } from '../core/signs';
import { dfmt, plural } from '../core/format';
import { recheckDate, recheckIcs, recheckLabel, recheckMessage } from '../core/recheck';
import { stickerRows, TAPE_WIDTHS } from '../core/stickers';
import type { TapeCut, TapeWidth } from '../core/stickers';
import { download } from './download';
import { Button, Field, Pill, SumCard } from './kit';
import { SignPad } from './SignPad';
import { ArmButton, Seg } from './common';
import { toast, toastBack, toastBad, toastOk } from './toast';
import { useNow } from './now';
import { useLib } from '../store/LibContext';
import '../styles/client.css';

const fileBase = (name: string): string => (name.toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ampli').slice(0, 40);

const GAP_GO: Record<Gap['act'], string> = {
  brand: 'Реквизиты',
  meta: 'Данные проекта',
  proto: 'Данные протокола',
  meas: 'К замерам',
  acts: 'Сроки работ',
  signs: 'Подписи'
};

const GAP_SHOW = 3;

export function KitCheck({ gaps, onGo }: { gaps: Gap[]; onGo: (g: Gap) => void }) {
  const hard = gaps.filter(g => g.hard).length;
  const [all, setAll] = useState(false);
  const shown = all ? gaps : [...gaps].sort((x, y) => Number(!!y.hard) - Number(!!x.hard)).slice(0, GAP_SHOW);
  const rest = gaps.length - shown.length;
  return (
    <SumCard title="Проверка комплекта" className="kit-check" pill={<Pill tone={hard ? 'bad' : gaps.length ? 'warn' : 'ok'}>{gaps.length ? 'Не заполнено: ' + gaps.length : 'Всё заполнено'}</Pill>}>
      {gaps.length ? (
        <ul className="kit-gaps">
          {shown.map(g => (
            <li key={g.id} className={g.hard ? 'bad' : undefined}>
              <span>{g.text}</span>
              <Button size="sm" variant="ghost" onClick={() => onGo(g)}>{GAP_GO[g.act]}</Button>
            </li>
          ))}
          {rest > 0 && <li className="kit-more"><Button size="sm" variant="quiet" onClick={() => setAll(true)}>Ещё {rest}</Button></li>}
        </ul>
      ) : (
        <p className="muted">В отмеченных документах заполнены заказчик, адрес, реквизиты, даты и подписи.</p>
      )}
    </SumCard>
  );
}

export function SignsBox({ p, dispatch }: { p: Project; dispatch: (x: Action) => void }) {
  const [pad, setPad] = useState<SignRole | null>(null);
  const { lib } = useLib();
  const mine = lib.brand.sign;
  const s = p.signs;
  return (
    <section className="box signs-box" id="wk-signs" aria-label="Подписи на экране" tabIndex={-1}>
      <p className="muted">Подпись встанет в акты, протокол, заключение и паспорт. Без неё в документах останется строка для подписи от руки.</p>
      <ul className="sign-list">
        {SIGN_ROLES.map(r => (
          <li key={r}>
            <span className="sign-role">{SIGN_LABEL[r]}</span>
            {s?.[r] ? <img className="sign-img" src={s[r]} alt={'Подпись: ' + SIGN_LABEL[r].toLowerCase()} /> : <span className="sign-empty">Нет подписи</span>}
            <span className="sign-act">
              {r === 'master' && mine && !s?.[r] && <Button size="sm" variant="tonal" onClick={() => { dispatch({ t: 'sign', role: r, img: mine }); toastOk('Подпись из «Моих данных» поставлена'); }}>Моя подпись</Button>}
              <Button size="sm" variant={s?.[r] || (r === 'master' && mine) ? 'quiet' : 'tonal'} onClick={() => setPad(r)}>{s?.[r] ? 'Заново' : 'Подписать'}</Button>
              {s?.[r] && <ArmButton size="sm" variant="quiet" label="Удалить" armedLabel="Удалить подпись?" onRun={() => { dispatch({ t: 'sign', role: r, img: null }); toastBack('Подпись удалена', () => dispatch({ t: 'bringBack' })); }} />}
            </span>
          </li>
        ))}
      </ul>
      {s?.at && <p className="muted">Подписано {dfmt(s.at)}</p>}
      {pad && <SignPad role={pad} open onClose={() => setPad(null)} onSave={img => { dispatch({ t: 'sign', role: pad, img }); setPad(null); toastOk('Подпись сохранена'); }} />}
    </section>
  );
}

export function TapeBox({ p, a }: { p: Project; a: Calc }) {
  const [w, setW] = useState<TapeWidth>(12);
  const [cut, setCut] = useState<TapeCut>('row');
  const [busy, setBusy] = useState(false);
  const rows = allCalcs(a).flatMap(stickerRows);
  const devs = rows.reduce((s, r) => s + r.length, 0);
  const n = cut === 'row' ? rows.filter(r => r.length).length : devs;
  const run = async () => {
    setBusy(true);
    try {
      const m = await import('./tape');
      const z = await m.tapeZip(rows, cut, w);
      download(fileBase(p.name) + '-nakleiki-' + w + 'mm.zip', z.data, 'application/zip');
      toastOk('Скачано наклеек: ' + z.count);
    } catch (e) {
      void e;
      toastBad('Не удалось подготовить наклейки. Обновите страницу и попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="box tape-box" aria-label="Для принтера наклеек">
      <p className="muted">PNG в архиве, 8 точек на мм: подходят для ленточных принтеров с печатью картинок. Длина наклейки равна ширине аппаратов, 17,5 мм на модуль.</p>
      <div className="tape-opts">
        <div className="tape-opt"><span id="tape-w">Ширина ленты</span><Seg<TapeWidth> name="tape-w" labelledBy="tape-w" value={w} onChange={setW} items={TAPE_WIDTHS.map(x => [x, x + ' мм'] as [TapeWidth, string])} /></div>
        <div className="tape-opt"><span id="tape-c">Нарезка</span><Seg<TapeCut> name="tape-c" labelledBy="tape-c" value={cut} onChange={setCut} items={[['row', 'По рядам'], ['dev', 'По аппаратам']]} /></div>
      </div>
      <Button onClick={run} busy={busy} disabled={!devs}>{busy ? 'Готовим…' : 'Скачать PNG · ' + n + ' ' + plural(n, ['файл', 'файла', 'файлов'])}</Button>
    </section>
  );
}

export function RecheckFields({ p, dispatch }: { p: Project; dispatch: (x: Action) => void }) {
  const years = p.acts?.recheck ?? 0;
  const iso = recheckDate(p);
  const now = useNow();
  const copy = async () => {
    const text = recheckMessage(p);
    try {
      await navigator.clipboard.writeText(text);
      toastOk('Напоминание скопировано. Отправьте его заказчику');
    } catch (e) {
      void e;
      toast(text);
    }
  };
  const ics = () => {
    const t = recheckIcs(p, now);
    if (t) download(fileBase(p.name) + '-proverka.ics', t, 'text/calendar;charset=utf-8');
  };
  return (
    <>
      <Field id="aRe" label="Повторная проверка через, лет"><input id="aRe" type="text" inputMode="numeric" value={years || ''} placeholder="не нужна" maxLength={2} onChange={e => dispatch({ t: 'acts', field: 'recheck', value: e.target.value })} /></Field>
      {years > 0 && (
        <div className="recheck-row">
          <span>{iso ? recheckLabel(p, now) : 'Укажите окончание работ или дату замеров, чтобы посчитать срок'}</span>
          {iso && (
            <span className="copy-row">
              <Button size="sm" variant="tonal" onClick={copy}>Скопировать напоминание</Button>
              <Button size="sm" variant="ghost" onClick={ics}>В календарь (.ics)</Button>
            </span>
          )}
        </div>
      )}
    </>
  );
}
