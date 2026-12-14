import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { plural } from '../core/format';
import { EXEC_KINDS, EXEC_KIND_LABEL, PROFILE_MAX, RECHECK_YEARS_MAX, TOOLS_MAX, WARRANTY_MAX, toolState, execContacts, execInPerson, execReqs, execShort, execSigner, execTitle, fmtIban, ibanValid, profileDocs, profileSteps, unpValid } from '../core/profile';
import type { ExecKind, Profile, ProfileField, StepId, ToolState } from '../core/profile';
import { localDay, ruDate } from '../core/acts';
import { SignPad } from './SignPad';
import { useLib } from '../store/LibContext';
import type { LibAction } from '../store/lib';
import { ArmButton, DoneFoot, Seg, Sheet } from './common';
import { scaleLogo } from './logo';
import { toastBad, toastOk } from './toast';
import { useNow } from './now';
import { THEME_LABEL, useTheme } from './theme';
import type { Theme } from './theme';
import { Button, Meter, Pill } from './kit';
import type { Tone } from './kit';
import { APP_VERSION, NORMS_CHECKED, normsEdition } from '../core/version';
import { CHANGELOG_URL } from './release';
import { IconBack, IconChev } from './Icons';
import '../styles/mydata.css';

type Sec = 'exec' | 'kit' | 'meas' | 'prices' | 'tpl' | 'app';

const SECS: { id: Sec; title: string; group: string; lead: string }[] = [
  { id: 'exec', title: 'Исполнитель и реквизиты', group: 'Для документов', lead: 'Печатаются в шапке сметы, актов, протокола и паспорта, а название и контакты видит клиент по ссылке на смету. В новых проектах поле «Исполнитель» заполнится само.' },
  { id: 'kit', title: 'Подпись, печать, логотип', group: 'Для документов', lead: 'Подпись и печать встают в акты, протокол и заключение проекта по кнопке «Моя подпись» в «Приёмке → Документы». Логотип стоит в шапке отчёта, сметы, актов и протокола.' },
  { id: 'meas', title: 'Замеры и гарантия', group: 'Для документов', lead: 'Прибор, «Измерения выполнил», гарантия и повторная проверка подставляются в каждый новый проект. Прибор с истёкшей поверкой не подставляется, а в проверке комплекта он помечается.' },
  { id: 'prices', title: 'Цены в смете', group: 'Для сметы', lead: 'Цены вводятся в «Отчёте», на вкладке «Смета», и запоминаются по названию позиции для всех проектов.' },
  { id: 'tpl', title: 'Мои шаблоны', group: 'Для сметы', lead: 'Свои шаблоны появляются в окне «Новый проект» при создании вручную.' },
  { id: 'app', title: 'Тема и версия', group: 'Приложение', lead: 'Тема и версия хранятся на этом устройстве.' }
];

const STEP_SEC: Record<StepId, [Sec, string]> = { who: ['exec', 'mdName'], unp: ['exec', 'mdUnp'], contacts: ['exec', 'mdPhone'], address: ['exec', 'mdAddr'], logo: ['kit', 'mdLogo'], sign: ['kit', 'mdSign'], tool: ['meas', 'mdToolAdd'] };

const LOW: Record<StepId, string> = { who: 'ФИО', unp: 'УНП', contacts: 'телефон или почта', address: 'адрес', logo: 'логотип', sign: 'подпись', tool: 'прибор для замеров' };

const SHORT: Record<StepId, string> = { who: 'нет ФИО', unp: 'нет УНП', contacts: 'нет контактов', address: 'нет адреса', logo: 'нет логотипа', sign: 'нет подписи', tool: 'нет прибора' };

function initials(t: string): string {
  const w = t.replace(/^ИП\s+/, '').replace(/[«»"]/g, '').split(/\s+/).filter(x => /^[A-Za-zА-Яа-яЁё]/.test(x) && !/^(ООО|ОАО|ЗАО|ЧУП|УП|ОДО|ЧТУП)$/.test(x));
  return w.slice(0, 2).map(x => x[0].toUpperCase()).join('') || 'Я';
}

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

function Exec({ b, dispatch }: { b: Profile; dispatch: (a: LibAction) => void }) {
  const unpBad = b.unp.length === 9 && !unpValid(b.unp);
  const ibanBad = b.iban.length >= 28 && !ibanValid(b.iban);
  return (
    <>
      <Card title="Кто выполняет работы">
        <div className="md-row">
          <span id="mdKindL">Форма работы</span>
          <Seg<ExecKind> name="mdKind" labelledBy="mdKindL" value={b.kind} onChange={k => dispatch({ t: 'execKind', kind: k })} items={EXEC_KINDS.map(k => [k, EXEC_KIND_LABEL[k]])} />
        </div>
        {b.kind === 'org' && <Row id="mdCo" label="Название организации"><Text id="mdCo" f="company" b={b} dispatch={dispatch} auto="organization" ph="ООО «Ток»" /></Row>}
        <Row id="mdName" label={b.kind === 'org' ? 'ФИО представителя' : 'ФИО'} hint={b.kind === 'org' ? 'Подписывает акты' : undefined}><Text id="mdName" f="name" b={b} dispatch={dispatch} auto="name" ph="Ковалёв Андрей Сергеевич" hint={b.kind === 'org'} /></Row>
        <Row id="mdPost" label="Должность" hint="Печатается рядом с подписью"><Text id="mdPost" f="post" b={b} dispatch={dispatch} auto="organization-title" ph={b.kind === 'org' ? 'Директор' : 'Электромонтажник'} hint /></Row>
        {b.kind === 'ip' && <Row id="mdCo" label="Название для документов" hint="Если пусто, напечатается «ИП» и ФИО"><Text id="mdCo" f="company" b={b} dispatch={dispatch} auto="organization" hint /></Row>}
        {b.kind !== 'self' && <Row id="mdUnp" label="УНП" hint="9 знаков" err={unpBad ? 'УНП не проходит проверку: сверьте цифры со свидетельством' : undefined}><Text id="mdUnp" f="unp" b={b} dispatch={dispatch} mono ph="190000000" err={unpBad} hint /></Row>}
      </Card>
      <Card title="Контакты" sub="Клиент увидит их в ссылке на смету">
        <Row id="mdPhone" label="Телефон"><Text id="mdPhone" f="phone" b={b} dispatch={dispatch} type="tel" auto="tel" ph="+375 29 000-00-00" /></Row>
        <Row id="mdMail" label="Почта"><Text id="mdMail" f="email" b={b} dispatch={dispatch} type="email" auto="email" ph="name@mail.by" /></Row>
        <Row id="mdMsg" label="Сайт или мессенджер"><Text id="mdMsg" f="msg" b={b} dispatch={dispatch} ph="@telegram или сайт" /></Row>
        <Row id="mdAddr" label="Адрес"><Text id="mdAddr" f="address" b={b} dispatch={dispatch} auto="street-address" ph="г. Минск, ул. …" /></Row>
      </Card>
      {b.kind !== 'self' && (
        <Card title="Банковские реквизиты" sub="Для акта сдачи-приёмки, по желанию">
          <Row id="mdIban" label="Расчётный счёт" hint="IBAN, 28 знаков" err={ibanBad ? 'Счёт не проходит проверку: сверьте с договором банка' : undefined}><Text id="mdIban" f="iban" b={b} dispatch={dispatch} mono ph="BY00 XXXX 0000 0000 0000 0000 0000" err={ibanBad} hint /></Row>
          <Row id="mdBank" label="Банк"><Text id="mdBank" f="bank" b={b} dispatch={dispatch} ph="ОАО «Банк»" /></Row>
          <Row id="mdBic" label="БИК"><Text id="mdBic" f="bic" b={b} dispatch={dispatch} mono ph="XXXXBY2X" /></Row>
        </Card>
      )}
    </>
  );
}

function ImgCard({ id, title, sub, alt, value, empty, pick, replace, drop, done, dropped, onSet }: { id: string; title: string; sub: string; alt: string; value: string; empty: string; pick: string; replace: string; drop: string; done: string; dropped: string; onSet: (v: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <Card title={title} sub={sub}>
      <div className="md-logo">
        <div className="md-logo-box">{value ? <img src={value} alt={alt} /> : <span>{empty}</span>}</div>
        <div className="md-logo-a">
          <Button id={id} variant={value ? 'default' : 'tonal'} onClick={() => file.current?.click()}>{value ? replace : pick}</Button>
          {value && <Button variant="ghost" onClick={() => { onSet(''); toastOk(dropped); }}>{drop}</Button>}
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
            scaleLogo(f).then(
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
        <div className="md-logo">
          <div className="md-logo-box md-sign-box">{b.sign ? <img src={b.sign} alt="Ваша подпись" /> : <span>Нет подписи</span>}</div>
          <div className="md-logo-a">
            <Button id="mdSign" variant={b.sign ? 'default' : 'tonal'} onClick={() => setPad(true)}>{b.sign ? 'Расписаться заново' : 'Расписаться'}</Button>
            {b.sign && <Button variant="ghost" onClick={() => { dispatch({ t: 'brandImg', field: 'sign', value: '' }); toastOk('Подпись убрана'); }}>Убрать подпись</Button>}
          </div>
        </div>
      </Card>
      {pad && <SignPad role="master" open onClose={() => setPad(false)} onSave={img => { dispatch({ t: 'brandImg', field: 'sign', value: img }); setPad(false); toastOk('Подпись сохранена'); }} />}
      <ImgCard id="mdStamp" title="Печать" sub="По желанию. Фото оттиска на белом фоне" alt="Ваша печать" value={b.stamp} empty="Нет печати" pick="Загрузить печать" replace="Заменить печать" drop="Убрать печать" done="Печать загружена, она встанет рядом с подписью" dropped="Печать убрана" onSet={v => dispatch({ t: 'brandImg', field: 'stamp', value: v })} />
      <ImgCard id="mdLogo" title="Логотип" sub="PNG, JPG или SVG до 10 МБ" alt="Логотип" value={b.logo} empty="Нет логотипа" pick="Загрузить логотип" replace="Заменить логотип" drop="Убрать логотип" done="Логотип загружен, он появится в отчётах" dropped="Логотип убран" onSet={v => dispatch({ t: 'logo', value: v })} />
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
                  <label htmlFor={'mdTu' + t.id}>Поверка до<input id={'mdTu' + t.id} type="date" value={t.until} onChange={e => dispatch({ t: 'toolSet', id: t.id, field: 'until', value: e.target.value })} /></label>
                </div>
                <div className="md-tool-a">
                  <Pill tone={tone}>{t.until && tone !== 'none' ? text + ' ' + ruDate(t.until) : text}</Pill>
                  <ArmButton variant="danger" label="Удалить" armedLabel="Точно?" onRun={() => { dispatch({ t: 'toolDel', id: t.id }); toastOk('Прибор удалён'); }} />
                </div>
              </li>
            );
          })}
        </ul>
        {b.tools.length < TOOLS_MAX && <div className="md-pad"><Button id="mdToolAdd" variant="tonal" onClick={add}>+ Добавить прибор</Button></div>}
      </Card>
      <Card title="Для новых проектов" sub="Можно поменять в каждом проекте">
        <Row id="mdBy" label="Измерения выполнил" hint={execShort(b.name) ? 'Если пусто: ' + execShort(b.name) : undefined}><Text id="mdBy" f="measBy" b={b} dispatch={dispatch} ph="Фамилия И. О., должность" hint={!!execShort(b.name)} /></Row>
        <Row id="mdWar" label="Гарантия, месяцев" hint="От 0 до 120"><input id="mdWar" type="number" inputMode="numeric" min={0} max={WARRANTY_MAX} aria-describedby="mdWarH" value={b.warranty} onChange={e => dispatch({ t: 'brandNum', field: 'warranty', value: e.target.value })} /></Row>
        <Row id="mdRe" label="Повторная проверка, лет" hint="0, если не напоминать"><input id="mdRe" type="number" inputMode="numeric" min={0} max={RECHECK_YEARS_MAX} aria-describedby="mdReH" value={b.recheck} onChange={e => dispatch({ t: 'brandNum', field: 'recheck', value: e.target.value })} /></Row>
      </Card>
    </>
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
          {b.logo ? <img src={b.logo} alt="" /> : <span className="md-ph-l md-miss">Логотип</span>}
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
      const miss = left.find(s => STEP_SEC[s.id][0] === id);
      if (miss) return { text: SHORT[miss.id], warn: true };
      if (id === 'exec') return { text: [EXEC_KIND_LABEL[b.kind], b.phone].filter(Boolean).join(', ') };
      if (id === 'kit') return { text: b.stamp ? 'подпись, печать, логотип' : 'подпись и логотип' };
      const bad = b.tools.filter(t => toolState(t, today) === 'expired').length;
      if (bad) return { text: 'поверка истекла: ' + bad, warn: true };
      return { text: b.tools.length + ' ' + plural(b.tools.length, ['прибор', 'прибора', 'приборов']) + ', гарантия ' + b.warranty + ' мес.' };
    }
    if (id === 'prices') return { text: nPrices + ' ' + plural(nPrices, ['позиция', 'позиции', 'позиций']) };
    if (id === 'tpl') return { text: lib.templates.length + ' ' + plural(lib.templates.length, ['шаблон', 'шаблона', 'шаблонов']) };
    return { text: THEME_LABEL[theme] + ', версия ' + APP_VERSION };
  };
  const go = (id: Sec, field?: string) => {
    setSec(id);
    requestAnimationFrame(() => {
      const el = field ? document.getElementById(field) : null;
      if (el) el.focus();
      else main.current?.focus({ preventScroll: true });
      (el ?? main.current)?.scrollIntoView({ block: 'nearest' });
    });
  };
  const next = left[0];
  const who = execTitle(b);
  const groups = [...new Set(SECS.map(s => s.group))];
  return (
    <Sheet open={open} onClose={onClose} title="Мои данные" kind="screen" tip="Реквизиты, логотип, шаблоны и цены хранятся на этом устройстве и сами подставляются во все сметы и документы." footer={<DoneFoot onDone={onClose} status="Хранится на этом устройстве" />}>
      <div className="md" data-open={sec ? '1' : '0'}>
        <nav className="md-nav" aria-label="Разделы">
          <div className="md-who">
            {b.logo ? <img className="md-av" src={b.logo} alt="" /> : <span className="md-av" aria-hidden="true">{initials(who)}</span>}
            <div><b>{who || 'Исполнитель не указан'}</b><span>{execContacts(b) || 'Заполните реквизиты один раз для всех документов'}</span></div>
          </div>
          <Meter done={done} total={steps.length} label={'Заполнено ' + done + ' из ' + steps.length} />
          <p className="md-prog">{left.length ? 'Заполнено ' + done + ' из ' + steps.length + '. Осталось: ' + left.map(s => s.id === 'who' && b.kind === 'org' ? 'название' : LOW[s.id]).join(', ') : 'Всё для документов заполнено'}</p>
          {next && <Button variant="tonal" className="md-next" onClick={() => go(...STEP_SEC[next.id])}>Заполнить: {next.id === 'who' && b.kind === 'org' ? 'название' : LOW[next.id]}</Button>}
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
          {cur === 'prices' && (
            <Card title={nPrices ? 'Запомнено ' + nPrices + ' ' + plural(nPrices, ['цена', 'цены', 'цен']) : 'Своих цен пока нет'}>
              <div className="md-pad">
                <ArmButton variant="ghost" label="Очистить все цены" armedLabel="Точно очистить?" disabled={nPrices === 0} onRun={() => { dispatch({ t: 'clearPrices' }); toastOk('Цены очищены'); }} />
              </div>
            </Card>
          )}
          {cur === 'tpl' && (
            <Card title={lib.templates.length ? 'Сохранённые шаблоны' : 'Шаблонов пока нет'}>
              {lib.templates.length === 0 && <p className="md-pad muted">Сохранить текущий проект как шаблон можно в «Проектах», раздел «Шаблон и примеры».</p>}
              <ul className="md-list">
                {lib.templates.map(t => (
                  <li key={t.id}>
                    <span className="md-nt"><b>{t.name}</b><small>{t.lines.length} {plural(t.lines.length, ['группа', 'группы', 'групп'])}</small></span>
                    <ArmButton variant="danger" label="Удалить" armedLabel="Точно?" onRun={() => { dispatch({ t: 'delTpl', id: t.id }); toastOk('Шаблон удалён: ' + t.name); }} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {cur === 'app' && (
            <>
              <Card title="Тема оформления" sub="«Авто» следует настройке телефона или компьютера">
                <div className="md-pad"><Seg<Theme> name="theme" label="Тема оформления" value={theme} onChange={setTheme} items={(Object.keys(THEME_LABEL) as Theme[]).map(k => [k, THEME_LABEL[k]])} /></div>
              </Card>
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
