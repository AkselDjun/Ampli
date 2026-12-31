import { useEffect, useRef, useState } from 'react';
import { PANEL_READ_ENABLED, PWA_ENABLED, VOICE_ENABLED } from '../core/flags';
import { InstallBlock } from './InstallBlock';
import { ReaderBlock } from './ReaderBlock';
import type { ReactNode } from 'react';
import { plural } from '../core/format';
import { EXEC_KINDS, EXEC_KIND_LABEL, execInitials, PROFILE_MAX, RECHECK_YEARS_MAX, TOOLS_MAX, WARRANTY_MAX, toolState, execContacts, execInPerson, execReqs, execShort, execSigner, execTitle, fmtIban, ibanValid, profileDocs, profileSteps, unpValid } from '../core/profile';
import type { ExecKind, Profile, ProfileField, StepId, ToolState } from '../core/profile';
import { localDay, ruDate } from '../core/acts';
import { SignPad } from './SignPad';
import { useLib } from '../store/LibContext';
import type { LibAction } from '../store/lib';
import { ArmButton, DoneFoot, Err, Seg, Sheet, errAttrs } from './common';
import { DATE_MAX, DATE_MIN, bicErr, dateErr, emailErr, fieldErr, phoneErr } from '../core/limits';
import { scaleStamp } from './stampImage';
import { toastBack, toastBad, toastOk } from './toast';
import { useNow } from './now';
import { useTextSize } from './textSize';
import type { TextSize } from './textSize';
import { ACCOUNT_ON, useAccount } from './account';
import type { AccountInfo } from './account';
import { openAccount } from './accountDialog';
import { useCloudView } from '../store/cloudstate';
import { cloudBad, cloudText } from './CloudLine';
import { ImagesInCloud, LibConsent, libCloudText } from './CloudLib';
import { STATS_ID } from './statsId';
import { setStatsChoice, useStatsChoice } from './stats';
import type { StatsChoice } from './stats';
import { THEME_LABEL, useTheme } from './theme';
import type { Theme } from './theme';
import { Button, IconButton, Meter, MoneyInput, Pill } from './kit';
import type { Tone } from './kit';
import { APP_VERSION, NORMS_CHECKED, normsEdition } from '../core/version';
import { CHANGELOG_URL } from './release';
import { IconBack, IconChev, IconPlus, IconTrash } from './Icons';
import { IN_CABLE } from '../core/norms';
import { METHOD_LABEL, PROT_LABEL, defsSummary } from '../core/projdefs';
import type { DefCable, DefKey, DefMethod, DefProt, ProjDefs } from '../core/projdefs';
import { WORKS } from '../core/labor';
import type { WorkKey } from '../core/labor';
import { TIERS } from '../core/tiers';
import { OWN_SHOPS_MAX, SHOPS, shopSite } from '../core/market';
import type { Shop } from '../core/market';
import type { Lib, UserTpl } from '../store/lib';
import { libFile, libSummary, readLibFile } from '../store/libfile';
import { WrongPassword, isSealed, unseal } from '../store/seal';
import type { Sealed } from '../store/seal';
import { MAX_IMPORT_BYTES } from '../store/backup';
import { download } from './download';
import '../styles/mydata.css';

type Sec = 'exec' | 'kit' | 'meas' | 'defs' | 'prices' | 'tpl' | 'move' | 'app';

const PRICE_ROWS = 50;

const SECS: { id: Sec; title: string; group: string; lead: string }[] = [
  { id: 'exec', title: 'Исполнитель и реквизиты', group: 'Для документов', lead: 'Печатаются в шапке сметы, актов, протокола и паспорта, а название и контакты видит заказчик по ссылке на смету. В новых проектах поле «Исполнитель» заполнится само.' },
  { id: 'kit', title: 'Подпись и печать', group: 'Для документов', lead: 'Подпись и печать встают в акты, протокол и заключение проекта по кнопке «Моя подпись» в «Приёмке → Документы».' },
  { id: 'meas', title: 'Замеры и гарантия', group: 'Для документов', lead: 'Прибор, «Измерения выполнил», гарантия и повторная проверка подставляются в каждый новый проект. Прибор с истёкшей поверкой не подставляется, а в проверке комплекта он помечается.' },
  { id: 'defs', title: 'Новые проекты', group: 'Для расчёта и сметы', lead: 'С этими настройками создаются проекты из окна «Новый проект». В каждом проекте их можно поменять в «Параметрах сети».' },
  { id: 'prices', title: 'Цены и наценки', group: 'Для расчёта и сметы', lead: 'Свои цены материалов, расценки работ и наценки вариантов действуют во всех проектах. Цена, вписанная в смете, тоже появляется здесь.' },
  { id: 'tpl', title: 'Шаблоны и магазины', group: 'Для расчёта и сметы', lead: 'Свои шаблоны появляются в окне «Новый проект» при создании вручную, свои магазины в «Где купить».' },
  { id: 'move', title: 'Перенос и копия', group: 'Приложение', lead: 'Реквизиты, подпись, печать, приборы, цены, шаблоны и магазины переносятся на другой телефон или компьютер одним файлом или сами через аккаунт. Проекты переносятся резервной копией в «Проектах».' },
  { id: 'app', title: 'Вид и версия', group: 'Приложение', lead: 'Тема и размер хранятся на этом устройстве.' }
];

const STEP_SEC: Record<StepId, Sec> = { who: 'exec', unp: 'exec', contacts: 'exec', address: 'exec', sign: 'kit', tool: 'meas' };

const LACKS: Record<StepId, string> = { who: 'ФИО', unp: 'УНП', contacts: 'контактов', address: 'адреса', sign: 'подписи', tool: 'прибора' };

function Row({ id, label, hint, err, children }: { id: string; label: string; hint?: string; err?: string; children: ReactNode }) {
  return (
    <div className="md-row">
      <label htmlFor={id}>{label}{hint && <small id={id + 'H'}>{hint}</small>}</label>
      <div className="md-in">
        {children}
        {err && <small className="md-err" id={id + 'E'} role="status">{err}</small>}
      </div>
    </div>
  );
}

function Text({ id, f, b, dispatch, type = 'text', auto, mono, ph, err, hint }: { id: string; f: ProfileField; b: Profile; dispatch: (a: LibAction) => void; type?: string; auto?: string; mono?: boolean; ph?: string; err?: boolean; hint?: boolean }) {
  const desc = [hint ? id + 'H' : '', err ? id + 'E' : ''].filter(Boolean).join(' ') || undefined;
  return (
    <input
      id={id}
      type={type}
      className={mono ? 'md-mono' : undefined}
      maxLength={f === 'iban' ? 34 : PROFILE_MAX[f] + (f === 'unp' ? 4 : 0)}
      autoComplete={auto ?? 'off'}
      placeholder={ph}
      aria-invalid={err || undefined}
      aria-describedby={desc}
      value={f === 'iban' ? fmtIban(b.iban) : b[f]}
      onChange={e => dispatch({ t: 'brand', field: f, value: e.target.value })}
    />
  );
}

function Card({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="md-card">
      <h4>{title}{sub && <small>{sub}</small>}</h4>
      {children}
    </section>
  );
}

function Move({ lib, dispatch }: { lib: Lib; dispatch: (a: LibAction) => void }) {
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState<Sealed | null>(null);
  const [unlock, setUnlock] = useState('');
  const [unlockErr, setUnlockErr] = useState('');
  const [found, setFound] = useState<Lib | null>(null);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (found) document.getElementById('mdFound')?.scrollIntoView?.({ block: 'center' });
  }, [found]);
  const save = () => {
    try {
      const f = libFile(lib);
      download(f.name, f.text, 'application/json');
      toastOk('Файл «Моих данных» подготовлен');
    } catch (e) {
      void e;
      toastBad('Не удалось сохранить файл на этом устройстве');
    }
  };
  const take = (text: string) => {
    let o: unknown;
    try { o = JSON.parse(text); } catch (e) { void e; o = null; }
    if (o && isSealed(o)) {
      setLocked(o);
      setUnlock('');
      setUnlockErr('');
      window.setTimeout(() => document.getElementById('mdUnlock')?.focus(), 0);
      return;
    }
    const l = o ? readLibFile(o) : null;
    if (!l) {
      setErr('В файле нет «Моих данных» Ampli. Выберите файл «Моих данных» или резервную копию');
      return;
    }
    setFound(l);
  };
  const open = async () => {
    if (!locked || busy) return;
    if (!unlock) {
      setUnlockErr('Введите пароль');
      document.getElementById('mdUnlock')?.focus();
      return;
    }
    setBusy(true);
    try {
      const text = await unseal(locked, unlock);
      setLocked(null);
      setUnlock('');
      take(text);
    } catch (e) {
      if (e instanceof WrongPassword) setUnlockErr('Пароль не подходит. Проверьте раскладку и регистр');
      else {
        setLocked(null);
        setErr('Файл повреждён или создан несовместимой версией');
      }
    } finally {
      setBusy(false);
    }
  };
  const reset = () => { setFound(null); setLocked(null); setUnlock(''); setUnlockErr(''); setErr(''); };
  return (
    <>
      <Card title="Сохранить в файл" sub={libSummary(lib)}>
        <div className="md-pad"><Button variant="primary" onClick={save}>Сохранить «Мои данные»</Button></div>
      </Card>
      <Card title="Загрузить из файла" sub="Файл «Моих данных» или резервная копия с ними">
        <div className="md-pad">
          <Button onClick={() => { reset(); file.current?.click(); }}>Выбрать файл</Button>
          <input ref={file} id="mdMoveFile" type="file" accept=".json,application/json" hidden aria-label="Файл «Моих данных»" onChange={e => {
            const f = e.target.files?.[0];
            const input = e.target;
            if (!f) return;
            input.value = '';
            if (f.size > MAX_IMPORT_BYTES) {
              setErr('Файл больше 32 МБ. Выберите файл «Моих данных»');
              return;
            }
            void f.text().then(take, () => setErr('Не удалось прочитать файл'));
          }} />
        </div>
        {err && <p className="md-pad md-err" role="alert">{err}</p>}
        {locked && (
          <form aria-label="Файл защищён паролем" onSubmit={e => { e.preventDefault(); void open(); }}>
            <Row id="mdUnlock" label="Пароль от файла" hint="Файл сохранён с паролем" err={unlockErr || undefined}>
              <input id="mdUnlock" type="password" autoComplete="current-password" maxLength={128} value={unlock} aria-invalid={unlockErr ? true : undefined} aria-describedby={unlockErr ? 'mdUnlockH mdUnlockE' : 'mdUnlockH'} onChange={e => { setUnlock(e.target.value); setUnlockErr(''); }} />
            </Row>
            <div className="md-pad md-add">
              <Button type="submit" variant="primary" busy={busy}>{busy ? 'Открываю…' : 'Открыть'}</Button>
              <Button variant="quiet" onClick={reset}>Отмена</Button>
            </div>
          </form>
        )}
        {found && (
          <div id="mdFound" className="md-pad md-found" role="status">
            <p>В файле: {libSummary(found)}. Текущие «Мои данные» на этом устройстве заменятся.</p>
            <div className="md-add">
              <ArmButton variant="primary" label="Заменить мои данные" armedLabel="Точно заменить?" onRun={() => { dispatch({ t: 'replaceLib', lib: found }); reset(); toastOk('«Мои данные» загружены из файла'); }} />
              <Button variant="quiet" onClick={reset}>Отмена</Button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}

function Exec({ b, dispatch }: { b: Profile; dispatch: (a: LibAction) => void }) {
  const unpE = !b.unp || unpValid(b.unp) ? undefined : b.unp.length < 9 ? 'УНП неполный: нужно 9 знаков' : 'УНП не проходит проверку: сверьте цифры со свидетельством';
  const ibanE = !b.iban || ibanValid(b.iban) ? undefined : b.iban.length < 28 ? 'Счёт неполный: нужно 28 знаков' : 'Счёт не проходит проверку: сверьте с договором банка';
  const account = useAccount();
  const from = (f: 'name' | 'email' | 'phone'): string => (account?.[f] && account[f] === b[f] ? 'Из аккаунта' : '');
  const phoneE = phoneErr(b.phone);
  const nameHint = [b.kind === 'org' && 'Подписывает акты', from('name') && 'Из аккаунта, проверьте перед печатью'].filter(Boolean).join('. ');
  const mailE = emailErr(b.email);
  const bicE = bicErr(b.bic);
  return (
    <>
      <Card title="Кто выполняет работы">
        <div className="md-row">
          <span id="mdKindL">Форма работы</span>
          <Seg<ExecKind> name="mdKind" labelledBy="mdKindL" value={b.kind} onChange={k => dispatch({ t: 'execKind', kind: k })} items={EXEC_KINDS.map(k => [k, EXEC_KIND_LABEL[k]])} />
        </div>
        {b.kind === 'org' && <Row id="mdCo" label="Название организации"><Text id="mdCo" f="company" b={b} dispatch={dispatch} auto="organization" ph="ООО «Ток»" /></Row>}
        <Row id="mdName" label={b.kind === 'org' ? 'ФИО представителя' : 'ФИО'} hint={nameHint || undefined}><Text id="mdName" f="name" b={b} dispatch={dispatch} auto="name" ph="Ковалёв Андрей Сергеевич" hint={!!nameHint} /></Row>
        <Row id="mdPost" label="Должность" hint="Печатается рядом с подписью"><Text id="mdPost" f="post" b={b} dispatch={dispatch} auto="organization-title" ph={b.kind === 'org' ? 'Директор' : 'Электромонтажник'} hint /></Row>
        {b.kind === 'ip' && <Row id="mdCo" label="Название для документов" hint="Если пусто, напечатается «ИП» и ФИО"><Text id="mdCo" f="company" b={b} dispatch={dispatch} auto="organization" hint /></Row>}
        {b.kind !== 'self' && <Row id="mdUnp" label="УНП" hint="9 знаков" err={unpE}><Text id="mdUnp" f="unp" b={b} dispatch={dispatch} mono ph="190000000" err={!!unpE} hint /></Row>}
      </Card>
      <Card title="Контакты" sub="Заказчик увидит их в ссылке на смету">
        <Row id="mdPhone" label="Телефон" hint={from('phone') || undefined}><Text id="mdPhone" f="phone" b={b} dispatch={dispatch} type="tel" auto="tel" ph="+375 29 000-00-00" err={!!phoneE} hint={!!from('phone')} /><Err e={phoneE} id="mdPhoneE" /></Row>
        <Row id="mdMail" label="Почта" hint={from('email') || undefined}><Text id="mdMail" f="email" b={b} dispatch={dispatch} type="email" auto="email" ph="name@mail.by" err={!!mailE} hint={!!from('email')} /><Err e={mailE} id="mdMailE" /></Row>
        <Row id="mdMsg" label="Сайт или мессенджер"><Text id="mdMsg" f="msg" b={b} dispatch={dispatch} ph="@telegram или сайт" /></Row>
        <Row id="mdAddr" label="Адрес"><Text id="mdAddr" f="address" b={b} dispatch={dispatch} auto="street-address" ph="г. Минск, ул. …" /></Row>
      </Card>
      {b.kind !== 'self' && (
        <Card title="Банковские реквизиты" sub="Для акта сдачи-приёмки, по желанию">
          <Row id="mdIban" label="Расчётный счёт" hint="IBAN, 28 знаков" err={ibanE}><Text id="mdIban" f="iban" b={b} dispatch={dispatch} mono ph="BY00 XXXX 0000 0000 0000 0000 0000" err={!!ibanE} hint /></Row>
          <Row id="mdBank" label="Банк"><Text id="mdBank" f="bank" b={b} dispatch={dispatch} ph="ОАО «Банк»" /></Row>
          <Row id="mdBic" label="БИК"><Text id="mdBic" f="bic" b={b} dispatch={dispatch} mono ph="XXXXBY2X" err={!!bicE} /><Err e={bicE} id="mdBicE" /></Row>
        </Card>
      )}
    </>
  );
}

function ImgCard({ id, title, sub, alt, value, empty, pick, replace, drop, done, dropped, onSet }: { id: string; title: string; sub: string; alt: string; value: string; empty: string; pick: string; replace: string; drop: string; done: string; dropped: string; onSet: (v: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <Card title={title} sub={sub}>
      <div className="md-img">
        <div className="md-img-box">{value ? <img src={value} alt={alt} /> : <span>{empty}</span>}</div>
        <div className="md-img-a">
          <Button id={id} variant={value ? 'default' : 'tonal'} onClick={() => file.current?.click()}>{value ? replace : pick}</Button>
          {value && <Button variant="ghost" onClick={() => { const was = value; onSet(''); toastBack(dropped, () => onSet(was)); }}>{drop}</Button>}
        </div>
        <input
          ref={file}
          className="pj-file"
          type="file"
          accept="image/*"
          tabIndex={-1}
          aria-hidden="true"
          onChange={e => {
            const f = e.target.files && e.target.files[0];
            const input = e.target;
            if (!f) return;
            scaleStamp(f).then(
              v => { onSet(v); toastOk(done); },
              (er: unknown) => toastBad(er instanceof Error && er.message === 'too large' ? 'Файл больше 10 МБ. Выберите файл поменьше.' : 'Не удалось прочитать изображение. Подойдёт PNG, JPG или SVG.')
            );
            input.value = '';
          }}
        />
      </div>
    </Card>
  );
}

function Kit({ b, dispatch }: { b: Profile; dispatch: (a: LibAction) => void }) {
  const [pad, setPad] = useState(false);
  return (
    <>
      <Card title="Подпись" sub="Распишитесь пальцем или мышью один раз">
        <div className="md-img">
          <div className="md-img-box md-sign-box">{b.sign ? <img src={b.sign} alt="Ваша подпись" /> : <span>Нет подписи</span>}</div>
          <div className="md-img-a">
            <Button id="mdSign" variant={b.sign ? 'default' : 'tonal'} onClick={() => setPad(true)}>{b.sign ? 'Расписаться заново' : 'Расписаться'}</Button>
            {b.sign && <Button variant="ghost" onClick={() => { const was = b.sign; dispatch({ t: 'brandImg', field: 'sign', value: '' }); toastBack('Подпись убрана', () => dispatch({ t: 'brandImg', field: 'sign', value: was })); }}>Убрать подпись</Button>}
          </div>
        </div>
      </Card>
      {pad && <SignPad role="master" open onClose={() => setPad(false)} onSave={img => { dispatch({ t: 'brandImg', field: 'sign', value: img }); setPad(false); toastOk('Подпись сохранена'); }} />}
      <ImgCard id="mdStamp" title="Печать" sub="По желанию. Фото оттиска на белом фоне" alt="Ваша печать" value={b.stamp} empty="Нет печати" pick="Загрузить печать" replace="Заменить печать" drop="Убрать печать" done="Печать загружена, она встанет рядом с подписью" dropped="Печать убрана" onSet={v => dispatch({ t: 'brandImg', field: 'stamp', value: v })} />
      <ImagesInCloud />
    </>
  );
}

const TOOL_TONE: Record<ToolState, [string, Tone]> = { ok: ['поверен', 'ok'], soon: ['поверка скоро', 'warn'], expired: ['поверка истекла', 'bad'], none: ['нет даты поверки', 'none'] };

function Meas({ b, dispatch }: { b: Profile; dispatch: (a: LibAction) => void }) {
  const today = localDay(useNow());
  const add = () => {
    dispatch({ t: 'toolAdd' });
    requestAnimationFrame(() => {
      const all = document.querySelectorAll<HTMLInputElement>('.md-tool input[data-f="name"]');
      all[all.length - 1]?.focus();
    });
  };
  return (
    <>
      <Card title="Приборы для замеров" sub="В протокол подставляется первый поверенный">
        {b.tools.length === 0 && <p className="md-pad muted">Добавьте прибор, которым меряете петлю, изоляцию и УЗО: название, заводской номер и дату, до которой действует поверка.</p>}
        <ul className="md-list md-tools">
          {b.tools.map((t, i) => {
            const [text, tone] = TOOL_TONE[toolState(t, today)];
            const n = i + 1;
            return (
              <li key={t.id} className="md-tool">
                <div className="md-tool-f">
                  <label htmlFor={'mdTn' + t.id}>Прибор {n}<input id={'mdTn' + t.id} data-f="name" type="text" maxLength={60} autoComplete="off" placeholder="MI 3125 BT Eurotest" value={t.name} onChange={e => dispatch({ t: 'toolSet', id: t.id, field: 'name', value: e.target.value })} /></label>
                  <label htmlFor={'mdTs' + t.id}>Заводской номер<input id={'mdTs' + t.id} className="md-mono" type="text" maxLength={30} autoComplete="off" value={t.serial} onChange={e => dispatch({ t: 'toolSet', id: t.id, field: 'serial', value: e.target.value })} /></label>
                  <label htmlFor={'mdTu' + t.id}>Поверка до<input id={'mdTu' + t.id} type="date" min={DATE_MIN} max={DATE_MAX} {...errAttrs(dateErr(t.until), 'e-mdTu' + t.id)} value={t.until} onChange={e => dispatch({ t: 'toolSet', id: t.id, field: 'until', value: e.target.value })} /><Err e={dateErr(t.until)} id={'e-mdTu' + t.id} /></label>
                </div>
                <div className="md-tool-a">
                  <Pill tone={tone}>{t.until && tone !== 'none' ? text + ' ' + ruDate(t.until) : text}</Pill>
                  <IconButton label={'Удалить прибор: ' + (t.name.trim() || 'прибор ' + n)} tip="Удалить" onClick={() => { dispatch({ t: 'toolDel', id: t.id }); toastBack('Прибор удалён: ' + (t.name.trim() || 'без названия'), () => dispatch({ t: 'libBack', tool: { x: t, at: i } })); }}><IconTrash /></IconButton>
                </div>
              </li>
            );
          })}
        </ul>
        {b.tools.length < TOOLS_MAX && <div className="md-pad"><Button id="mdToolAdd" variant="tonal" onClick={add}><IconPlus />Добавить прибор</Button></div>}
      </Card>
      <Card title="Для новых проектов" sub="Можно поменять в каждом проекте">
        <Row id="mdBy" label="Измерения выполнил" hint={execShort(b.name) ? 'Если пусто: ' + execShort(b.name) : undefined}><Text id="mdBy" f="measBy" b={b} dispatch={dispatch} ph="Фамилия И. О., должность" hint={!!execShort(b.name)} /></Row>
        <Row id="mdWar" label="Гарантия, месяцев" hint="От 0 до 120"><input id="mdWar" type="number" inputMode="numeric" min={0} max={WARRANTY_MAX} aria-describedby="mdWarH" value={b.warranty} onChange={e => dispatch({ t: 'brandNum', field: 'warranty', value: e.target.value })} /></Row>
        <Row id="mdRe" label="Повторная проверка, лет" hint="0, если не напоминать"><input id="mdRe" type="number" inputMode="numeric" min={0} max={RECHECK_YEARS_MAX} aria-describedby="mdReH" value={b.recheck} onChange={e => dispatch({ t: 'brandNum', field: 'recheck', value: e.target.value })} /></Row>
      </Card>
    </>
  );
}

const MARGINS = ['1.1', '1.15', '1.2', '1.25', '1.3', '1.4', '1.5'];
const cables = Object.keys(IN_CABLE) as DefCable[];

function Pick({ id, value, onChange, items, auto }: { id: string; value: string; onChange: (v: string) => void; items: [string, string][]; auto: string }) {
  return (
    <select id={id} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{auto}</option>
      {items.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
    </select>
  );
}

function Defs({ d, dispatch }: { d: ProjDefs; dispatch: (a: LibAction) => void }) {
  const set = (key: DefKey) => (value: string) => dispatch({ t: 'defs', key, value });
  return (
    <Card title="Расчёт нового проекта" sub="Свои шаблоны не меняются">
      <Row id="mdProt" label="Защита групп"><Pick id="mdProt" value={d.prot ?? ''} onChange={set('prot')} auto="Как в шаблоне" items={(Object.keys(PROT_LABEL) as DefProt[]).map(k => [k, PROT_LABEL[k]])} /></Row>
      <Row id="mdGc" label="Кабель групп"><Pick id="mdGc" value={d.grpCable ?? ''} onChange={set('grpCable')} auto="Как в шаблоне" items={cables.map(k => [k, IN_CABLE[k]])} /></Row>
      <Row id="mdIc" label="Кабель ввода"><Pick id="mdIc" value={d.inCable ?? ''} onChange={set('inCable')} auto="Как в шаблоне" items={cables.map(k => [k, IN_CABLE[k]])} /></Row>
      <Row id="mdMet" label="Прокладка кабеля"><Pick id="mdMet" value={d.method ?? ''} onChange={set('method')} auto="Как в шаблоне" items={(Object.keys(METHOD_LABEL) as DefMethod[]).map(k => [k, METHOD_LABEL[k]])} /></Row>
      <Row id="mdMar" label="Запас по автомату" hint="Ток группы умножается на запас"><Pick id="mdMar" value={d.margin ? String(d.margin) : ''} onChange={set('margin')} auto="Без запаса" items={MARGINS.map(m => [m, m.replace('.', ',')])} /></Row>
    </Card>
  );
}

const money = (n: number | undefined): string => (n === undefined ? '' : String(n).replace('.', ','));

function Prices({ prices, labor, markup, dispatch }: { prices: Record<string, number>; labor: Partial<Record<WorkKey, number>>; markup: readonly number[]; dispatch: (a: LibAction) => void }) {
  const [q, setQ] = useState('');
  const names = Object.keys(prices).sort((a, b) => a.localeCompare(b, 'ru'));
  const qq = q.trim().toLowerCase();
  const found = qq ? names.filter(n => n.toLowerCase().includes(qq)) : names;
  const shown = found.slice(0, PRICE_ROWS);
  return (
    <>
      <Card title="Мои цены материалов" sub={names.length ? names.length + ' ' + plural(names.length, ['позиция', 'позиции', 'позиций']) : undefined}>
        {names.length === 0 && <p className="md-pad muted">Своих цен пока нет. Впишите цену в разделе «Смета», и она запомнится здесь для всех проектов.</p>}
        {names.length > 5 && <div className="md-pad"><input type="search" aria-label="Найти позицию" placeholder="Найти позицию" value={q} onChange={e => setQ(e.target.value)} /></div>}
        {names.length > 0 && found.length === 0 && <p className="md-pad muted" role="status">Ничего не нашлось. Проверьте название.</p>}
        <ul className="md-list md-prices">
          {shown.map(n => (
            <li key={n}>
              <span className="md-nt"><b>{n}</b></span>
              <MoneyInput key={n + prices[n]} aria-label={'Цена: ' + n} {...errAttrs(fieldErr('price', prices[n]), 'e-mdP-' + n)} defaultValue={money(prices[n])} onBlur={e => { if (e.target.value.trim() && e.target.value !== money(prices[n])) dispatch({ t: 'price', name: n, value: e.target.value }); else e.target.value = money(prices[n]); }} />
              <Err e={fieldErr('price', prices[n])} id={'e-mdP-' + n} />
              <IconButton label={'Удалить цену: ' + n} tip="Удалить" onClick={() => { const was = String(prices[n]); dispatch({ t: 'price', name: n, value: '' }); toastBack('Цена удалена: ' + n, () => dispatch({ t: 'price', name: n, value: was })); }}><IconTrash /></IconButton>
            </li>
          ))}
        </ul>
        {found.length > shown.length && <p className="md-pad muted">Ещё {found.length - shown.length}. Уточните поиск.</p>}
        {names.length > 0 && (
          <div className="md-pad">
            <ArmButton variant="ghost" label="Очистить все цены" armedLabel={'Очистить ' + names.length + ' ' + plural(names.length, ['цену', 'цены', 'цен']) + '?'} onRun={() => { const was = prices; dispatch({ t: 'clearPrices' }); toastBack('Цены очищены', () => dispatch({ t: 'libBack', prices: was })); }} />
          </div>
        )}
      </Card>
      <Card title="Расценки работ" sub="За единицу, для всех проектов">
        {WORKS.map(w => (
          <Row key={w.key} id={'mdW' + w.key} label={w.name} hint={'за ' + w.unit} err={fieldErr('rate', labor[w.key])?.msg}>
            <MoneyInput key={w.key + String(labor[w.key])} id={'mdW' + w.key} aria-describedby={'mdW' + w.key + 'H' + (fieldErr('rate', labor[w.key]) ? ' mdW' + w.key + 'E' : '')} aria-invalid={fieldErr('rate', labor[w.key]) ? true : undefined} data-err={fieldErr('rate', labor[w.key]) ? 'hard' : undefined} defaultValue={money(labor[w.key])} onBlur={e => { if (e.target.value !== money(labor[w.key])) dispatch({ t: 'labor', key: w.key, value: e.target.value }); }} />
          </Row>
        ))}
      </Card>
      <Card title="Наценки вариантов сметы" sub="На материалы, в процентах">
        {TIERS.map((t, i) => (
          <Row key={t.id} id={'mdTier' + i} label={'«' + t.title + '»'} hint={t.about}>
            <input id={'mdTier' + i} type="text" inputMode="numeric" aria-describedby={'mdTier' + i + 'H'} placeholder="0" value={markup[i] || ''} onChange={e => dispatch({ t: 'tierMarkup', i: i as 0 | 1 | 2, value: e.target.value })} />
          </Row>
        ))}
      </Card>
    </>
  );
}

function TplShops({ templates, shops, dispatch }: { templates: UserTpl[]; shops: Shop[]; dispatch: (a: LibAction) => void }) {
  const [site, setSite] = useState('');
  const add = () => {
    const s = shopSite(site);
    if (!s) { toastBad('Впишите адрес сайта магазина, например elektrika.by'); return; }
    if (SHOPS.some(x => x.site === s) || shops.some(x => x.site === s)) { toastOk('Этот магазин уже есть в списке'); setSite(''); return; }
    if (shops.length >= OWN_SHOPS_MAX) { toastBad('Своих магазинов может быть до ' + OWN_SHOPS_MAX + '. Удалите ненужный'); return; }
    dispatch({ t: 'shopAdd', site: s });
    setSite('');
    toastOk('Магазин добавлен: ' + s);
  };
  return (
    <>
      <Card title={templates.length ? 'Мои шаблоны' : 'Шаблонов пока нет'}>
        {templates.length === 0 && <p className="md-pad muted">Сохранить текущий проект как шаблон можно в «Проектах»: меню «•••» у строки проекта, «Сохранить как шаблон».</p>}
        <ul className="md-list">
          {templates.map((t, i) => (
            <li key={t.id}>
              <span className="md-nt">
                <input key={t.name} type="text" maxLength={60} aria-label={'Название шаблона: ' + t.name} defaultValue={t.name} onBlur={e => { if (e.target.value.trim() && e.target.value.trim() !== t.name) { dispatch({ t: 'renTpl', id: t.id, name: e.target.value }); toastOk('Шаблон переименован'); } else e.target.value = t.name; }} />
                <small>{t.lines.length} {plural(t.lines.length, ['группа', 'группы', 'групп'])}</small>
              </span>
              <IconButton label={'Удалить шаблон: ' + t.name} tip="Удалить" onClick={() => { dispatch({ t: 'delTpl', id: t.id }); toastBack('Шаблон удалён: ' + t.name, () => dispatch({ t: 'libBack', tpl: { x: t, at: i } })); }}><IconTrash /></IconButton>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Мои магазины" sub="Появляются в «Где купить»">
        {shops.length === 0 && <p className="md-pad muted">Добавьте сайт магазина, где обычно берёте материалы, и ищите позиции сметы сразу в нём.</p>}
        <ul className="md-list">
          {shops.map(x => (
            <li key={x.id}>
              <span className="md-nt"><b>{x.name}</b></span>
              <IconButton label={'Удалить магазин ' + x.name} tip="Удалить" onClick={() => { dispatch({ t: 'shopDel', id: x.id }); toastBack('Магазин удалён: ' + x.name, () => dispatch({ t: 'shopAdd', site: x.site })); }}><IconTrash /></IconButton>
            </li>
          ))}
        </ul>
        {shops.length < OWN_SHOPS_MAX && (
          <form className="md-pad md-add" onSubmit={e => { e.preventDefault(); add(); }}>
            <input type="text" inputMode="url" autoComplete="off" aria-label="Сайт магазина" placeholder="elektrika.by" value={site} onChange={e => setSite(e.target.value)} />
            <Button type="submit" variant="tonal">Добавить</Button>
          </form>
        )}
      </Card>
    </>
  );
}

function AccountRow({ account }: { account: AccountInfo | null }) {
  const v = useCloudView();
  const lost = v.phase === 'signed-out';
  return (
    <div className={'md-acc' + (account && (cloudBad(v) || v.lib === 'error' || v.lib === 'big' || v.lib === 'newer') ? ' warn' : '')}>
      <span>{account ? <><b>{account.email}</b><br />{[cloudText(v), libCloudText(v)].filter(Boolean).join('. ')}</> : 'Войдите, чтобы проекты, цены и реквизиты открывались на всех ваших устройствах, а имя и почта подставились сюда сами'}</span>
      <Button size="sm" variant={account && !lost ? 'default' : 'primary'} onClick={() => openAccount('in')}>{account && !lost ? 'Аккаунт' : 'Войти'}</Button>
    </div>
  );
}

function Miss({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? <span className="md-miss">{children}</span> : <>{children}</>;
}

function Preview({ b }: { b: Profile }) {
  const title = execTitle(b);
  const reqs = execReqs(b).filter(r => !r.startsWith('р/с '));
  const contacts = execContacts(b);
  const unpMiss = b.kind !== 'self' && !unpValid(b.unp);
  const docs = profileDocs(b);
  return (
    <aside className="md-prev" aria-labelledby="mdPrevT">
      <h4 id="mdPrevT">Так это будет в документах</h4>
      <p className="md-prev-s">Шапка и подписи акта сдачи-приёмки. Пустые места подсвечены.</p>
      <div className="md-paper" aria-hidden="true">
        <div className="md-ph">
          <div>
            <b><Miss on={!title}>{title || 'Название или ФИО'}</Miss></b>
            {(reqs.length > 0 || unpMiss) && <span>{unpMiss && <Miss on>УНП</Miss>}{unpMiss && reqs.length > 0 ? ', ' : ''}{reqs.join(', ')}</span>}
            <span><Miss on={!contacts}>{contacts || 'Телефон, почта'}</Miss></span>
          </div>
        </div>
        <p className="md-pt">Акт сдачи-приёмки выполненных работ</p>
        <p>Исполнитель {title || '________'}{execInPerson(b)}, с одной стороны, и заказчик ________, с другой стороны, составили настоящий акт…</p>
        <i className="md-pl" /><i className="md-pl s" />
        <div className="md-ps">
          <span>Работы сдал, исполнитель<br /><span className="md-sig">{b.sign ? <img src={b.sign} alt="" /> : <Miss on>подпись</Miss>}{b.stamp && <img src={b.stamp} alt="" />}<b>{execSigner(b) ? execShort(b.name) || execSigner(b) : '______________'}</b></span></span>
          <span>Работы принял, заказчик<br /><b>______________</b></span>
        </div>
      </div>
      <ul className="md-docs">
        {docs.map(d => (
          <li key={d.id}>
            <span>{d.label}</span>
            {d.missing.length ? <em className="warn">нет: {d.missing.join(', ')}</em> : <em className="ok">готово</em>}
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function LibSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { lib, dispatch } = useLib();
  const b = lib.brand;
  const nPrices = Object.keys(lib.prices).length;
  const now = useNow();
  const [theme, setTheme] = useTheme();
  const [size, setSize] = useTextSize();
  const stats = useStatsChoice();
  const account = useAccount();
  const [sec, setSec] = useState<Sec | null>(null);
  const main = useRef<HTMLHeadingElement>(null);
  const steps = profileSteps(b);
  const done = steps.filter(s => s.done).length;
  const left = steps.filter(s => !s.done);
  const cur = sec ?? 'exec';
  const today = localDay(now);
  const meta = SECS.find(s => s.id === cur) ?? SECS[0];
  const status = (id: Sec): { text: string; warn?: boolean } => {
    if (id === 'exec' || id === 'kit' || id === 'meas') {
      const miss = left.filter(s => STEP_SEC[s.id] === id).map(s => s.id === 'who' && b.kind === 'org' ? 'названия' : LACKS[s.id]);
      if (miss.length) return { text: 'нет ' + miss.join(', '), warn: true };
      if (id === 'exec') return { text: [EXEC_KIND_LABEL[b.kind], b.phone].filter(Boolean).join(', ') };
      if (id === 'kit') return { text: b.stamp ? 'подпись и печать' : 'подпись' };
      const bad = b.tools.filter(t => toolState(t, today) === 'expired').length;
      if (bad) return { text: 'поверка истекла: ' + bad, warn: true };
      return { text: b.tools.length + ' ' + plural(b.tools.length, ['прибор', 'прибора', 'приборов']) + ', гарантия ' + b.warranty + ' мес.' };
    }
    if (id === 'defs') return { text: defsSummary(lib.defs) };
    if (id === 'prices') return { text: nPrices + ' ' + plural(nPrices, ['цена', 'цены', 'цен']) + ', работ ' + Object.keys(lib.labor).length };
    if (id === 'tpl') return { text: lib.templates.length + ' ' + plural(lib.templates.length, ['шаблон', 'шаблона', 'шаблонов']) + ', ' + lib.shops.length + ' ' + plural(lib.shops.length, ['магазин', 'магазина', 'магазинов']) };
    if (id === 'move') return { text: 'файл профиля' };
    return { text: THEME_LABEL[theme] + ', версия ' + APP_VERSION };
  };
  const go = (id: Sec) => {
    setSec(id);
    requestAnimationFrame(() => {
      main.current?.focus({ preventScroll: true });
      for (const box of [main.current?.closest('.md-main'), main.current?.closest('.sheet-body')]) if (box) box.scrollTop = 0;
    });
  };
  const who = execTitle(b);
  const groups = [...new Set(SECS.map(s => s.group))];
  return (
    <Sheet open={open} onClose={onClose} title="Мои данные" kind="screen" tip="Реквизиты, шаблоны и цены хранятся на этом устройстве и сами подставляются во все сметы и документы." footer={<DoneFoot onDone={onClose} status="Хранится на этом устройстве" />}>
      <div className="md" data-open={sec ? '1' : '0'}>
        <nav className="md-nav" aria-label="Разделы">
          <div className="md-who">
            <span className="md-av" aria-hidden="true">{execInitials(b) || account?.email.slice(0, 1).toUpperCase() || 'Я'}</span>
            <div><b>{who || 'Исполнитель не указан'}</b>{execContacts(b) && <span>{execContacts(b)}</span>}</div>
          </div>
          {ACCOUNT_ON && <><AccountRow account={account} /><LibConsent /></>}
          <Meter done={done} total={steps.length} label={'Заполнено ' + done + ' из ' + steps.length} />
          <p className="md-prog">{left.length ? 'Заполнено ' + done + ' из ' + steps.length : 'Всё для документов заполнено'}</p>
          {groups.map(g => (
            <div className="md-grp" key={g}>
              <p className="md-gt">{g}</p>
              <ul>
                {SECS.filter(s => s.group === g).map(s => {
                  const st = status(s.id);
                  return (
                    <li key={s.id}>
                      <button type="button" className="md-ni" aria-current={cur === s.id ? 'page' : undefined} onClick={() => go(s.id)}>
                        <span className="md-nt"><b>{s.title}</b><small className={st.warn ? 'warn' : undefined}>{st.text}</small></span>
                        <IconChev />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="md-main">
          <button type="button" className="md-back" onClick={() => setSec(null)}><IconBack />Все разделы</button>
          <h3 className="md-h" ref={main} tabIndex={-1}>{meta.title}</h3>
          <p className="md-lead">{meta.lead}</p>
          {cur === 'exec' && <Exec b={b} dispatch={dispatch} />}
          {cur === 'kit' && <Kit b={b} dispatch={dispatch} />}
          {cur === 'meas' && <Meas b={b} dispatch={dispatch} />}
          {cur === 'defs' && <Defs d={lib.defs} dispatch={dispatch} />}
          {cur === 'prices' && <Prices prices={lib.prices} labor={lib.labor} markup={lib.tiers.markup} dispatch={dispatch} />}
          {cur === 'tpl' && <TplShops templates={lib.templates} shops={lib.shops} dispatch={dispatch} />}
          {cur === 'move' && <Move lib={lib} dispatch={dispatch} />}
          {cur === 'app' && (
            <>
              <Card title="Тема оформления" sub="«Авто» следует настройке телефона или компьютера">
                <div className="md-pad"><Seg<Theme> name="theme" label="Тема оформления" value={theme} onChange={setTheme} items={(Object.keys(THEME_LABEL) as Theme[]).map(k => [k, THEME_LABEL[k]])} /></div>
              </Card>
              <Card title="Размер текста и кнопок" sub="«Крупно» для работы на объекте: текст от 15 px, кнопки от 56 px, выше контраст. Подписи на рисунке щитка и печать не меняются">
                <div className="md-pad"><Seg<TextSize> name="size" label="Размер текста и кнопок" value={size} onChange={setSize} items={[['m', 'Обычно'], ['l', 'Крупно']]} /></div>
              </Card>
              {PWA_ENABLED && (
                <Card title="Работа без интернета" sub="Расчёт, замеры и документы работают без сети. Интернет нужен для аккаунта, бригады, коротких ссылок, заявок и поиска в магазинах">
                  <div className="md-pad md-install"><InstallBlock /></div>
                  <div className="md-pad md-install"><ReaderBlock /></div>
                  {PANEL_READ_ENABLED && <div className="md-pad md-install"><ReaderBlock what="panel" /></div>}
                  {VOICE_ENABLED && <div className="md-pad md-install"><ReaderBlock what="voice" /></div>}
                </Card>
              )}
              {STATS_ID && (
                <Card title="Статистика использования" sub="Google Analytics считает, какие разделы открывают и что печатают. Проекты, адреса, цены и реквизиты не отправляются">
                  <div className="md-pad"><Seg<StatsChoice> name="stats" label="Статистика использования" value={stats ?? 'no'} onChange={setStatsChoice} items={[['yes', 'Разрешена'], ['no', 'Отключена']]} /></div>
                </Card>
              )}
              <Card title="О программе">
                <p className="md-pad">Ampli {APP_VERSION}. Нормы: {normsEdition()}, сверено {NORMS_CHECKED}. <a className="link" href={CHANGELOG_URL} target="_blank" rel="noopener noreferrer">Что нового</a></p>
              </Card>
            </>
          )}
        </div>
        {(cur === 'exec' || cur === 'kit') && <Preview b={b} />}
      </div>
    </Sheet>
  );
}
