import { Suspense, useEffect, useRef, useState } from 'react';
import { allRows } from '../core/boards';
import type { Calc, Project } from '../core/types';
import { plural } from '../core/format';
import { checkGroups, nextCheck, progress } from '../core/checklist';
import { protocolRows } from '../core/protocol';
import type { Action } from '../store/reducer';
import { Err, Seg, Sheet, TabPanel, Tabs, errAttrs } from './common';
import { DATE_MAX, DATE_MIN, actDatesErr } from '../core/limits';
import { ShareBlock } from './ShareBlock';
import { LogBox } from './LogBox';
import { PassBox } from './parts';
import { ACCOUNT_ON, useAccount } from './account';
import { openAccount } from './accountDialog';
import { actsOf, actsSummary } from '../core/acts';
import { oldStarted } from '../core/oldwire';
import { callStarted, callVerdict } from '../core/callout';
import { tracedCount, wallPhotos } from '../core/traces';
import { IconDown, IconPrint } from './Icons';
import { usePack } from './pack';
import { Button, Field, Kpi, KpiStrip, Meter } from './kit';
import { SecTitle } from './fields';
import { useLib } from '../store/LibContext';
import { SIGN_LABEL, SIGN_ROLES } from '../core/signs';
import { MenuButton } from './MenuButton';
import { Fold } from './report/Fold';
import { docsGaps } from '../core/ready';
import type { Gap } from '../core/ready';
import { KitCheck, RecheckFields, SignsBox, TapeBox } from './DocsExtras';
import { WalkTab } from './WalkTab';
import { walkPoints, walkStats } from '../core/walk';
import { reportText } from '../core/report';
import { usePriceBook } from './priceBook';
import { toast, toastOk } from './toast';
import { useWakeLock } from './wakeLock';
import { CheckSections } from './CheckSections';
import { Empty } from './fields';
import { GroupsTab } from './report/GroupsTab';
import { SchemeTab } from './report/SchemeTab';
import { NotesTab } from './report/NotesTab';
import '../styles/report.css';
import '../styles/kpis.css';

export type PrintMode = 'report' | 'proto' | 'stickers' | 'tags' | 'passport' | 'a3' | 'hidden' | 'wiring' | 'accept' | 'old' | 'assembly' | 'steps' | 'order' | 'walk' | 'call' | 'gegn' | 'res' | 'plan' | 'door';

const SHORT: Record<string, string> = { panel: 'Щиток', circuits: 'Изоляция', rcd: 'УЗО', handover: 'Сдача' };

export function WorkSheet({
  open, onClose, p, a, dispatch, onPrint, tab: tabIn, onTab, onBrand, onMeta, onMeas, onAdd
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  a: Calc;
  dispatch: (x: Action) => void;
  onPrint: (m: PrintMode | PrintMode[]) => void;
  tab?: string;
  onTab?: (tab: string) => void;
  onBrand?: () => void;
  onMeta?: () => void;
  onAdd?: () => void;
  onMeas?: (focus?: 'pDate' | 'pDev') => void;
}) {
  const { lib } = useLib();
  const signed = useAccount() !== null && ACCOUNT_ON && !p.sample;
  const [actsOpen, setActsOpen] = useState(false);
  const [signsOpen, setSignsOpen] = useState(false);
  const [ownTab, setOwnTab] = useState(tabIn ?? 'check');
  const tab = tabIn ?? ownTab;
  const bar = tab === 'walk' ? 'check' : tab;
  const checkTab = tab === 'walk' ? 'walk' : 'check';
  const setTab = (t: string) => {
    setOwnTab(t);
    onTab?.(t);
  };
  useWakeLock(open && tab === 'walk');
  const checks = p.checks ?? {};
  const pr = progress(p.checks);
  const groups = checkGroups(p.checks);
  const next = nextCheck(p.checks);
  const allDone = pr.total > 0 && pr.done === pr.total;
  const rows = protocolRows(a);
  const acts = actsOf(p.acts);
  const dErr = actDatesErr(acts);
  const actSum = actsSummary(p.acts);
  const [pack, setPack] = usePack();
  const [kept, setKept] = useState<PrintMode[]>(pack);
  const done = rows.filter(r => r.verdict !== 'none').length;
  const failed = rows.filter(r => r.verdict === 'bad').length;
  const empty = !rows.length;
  const walls = wallPhotos(p.photos).length;
  const traced = tracedCount(p.photos);
  const walk = walkStats(p.walk, walkPoints(p.lines));
  const book = usePriceBook(p, a);
  const [fallback, setFallback] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const noCalc = !allRows(a).some(x => x.r.In);
  const bad = allRows(a).some(x => !x.r.empty && x.r.status === 'bad');
  useEffect(() => {
    if (fallback !== null && ta.current) {
      ta.current.focus();
      ta.current.select();
    }
  }, [fallback]);
  const copy = async () => {
    const txt = reportText(p, a, book.sale, book.labor);
    try {
      await navigator.clipboard.writeText(txt);
      setFallback(null);
      toastOk('Отчёт скопирован');
    } catch (e) {
      void e;
      setFallback(txt);
      toast('Текст выделен, скопируйте его вручную');
    }
  };
  const docs: { m: PrintMode; name: string; hint: string; one: string }[] = [
    { m: 'report', name: 'Отчёт и спецификация', hint: 'расчёт групп, схема, материалы и смета', one: 'Печать отчёта' },
    { m: 'a3', name: 'Схема щитка А3', hint: 'однолинейная по ГОСТ 21.613 со штампом', one: 'Печать схемы А3' },
    { m: 'proto', name: 'Протокол замеров', hint: rows.length ? 'измерено ' + done + ' из ' + rows.length + ' групп' : 'групп пока нет', one: 'Печать протокола' },
    { m: 'hidden', name: 'Акт скрытых работ', hint: 'подписывают до заделки штроб', one: 'Акт скрытых работ' },
    { m: 'wiring', name: 'Карта скрытой проводки', hint: walls ? 'фото стен: ' + walls + ', трасс: ' + traced : 'в карточке группы добавьте фото «Стена» и разметьте трассы', one: 'Печать карты проводки' },
    ...(p.plan ? [{ m: 'plan' as PrintMode, name: p.cfg.obj === 'house' ? 'План дома' : 'План квартиры', hint: 'точки для заказчика и трассы с длинами для монтажника', one: 'Печать плана' }] : []),
    { m: 'accept', name: 'Акт сдачи-приёмки', hint: failed ? 'в протоколе ' + failed + ' ' + plural(failed, ['группа не соответствует', 'группы не соответствуют', 'групп не соответствуют']) + ', сначала устраните' : 'работы из сметы, сроки и гарантия', one: 'Акт приёмки' },
    { m: 'passport', name: 'Паспорт для владельца', hint: 'оставить у щитка', one: 'Печать паспорта' },
    ...(p.pass ? [{ m: 'door' as PrintMode, name: 'Наклейка паспорта на дверцу', hint: 'QR-код с постоянным адресом', one: 'Наклейка паспорта на дверцу' }] : []),
    { m: 'stickers', name: 'Наклейки щитка', hint: 'по рядам, в размер модулей', one: 'Наклейки щитка' },
    { m: 'tags', name: 'Бирки кабелей', hint: 'по две на группу', one: 'Бирки кабелей' },
    ...(oldStarted(p.old) ? [{ m: 'old' as PrintMode, name: 'Заключение по старой проводке', hint: 'результаты осмотра и вывод', one: 'Печать заключения по проводке' }] : []),
    ...(p.walk ? [{ m: 'walk' as PrintMode, name: 'Акт чернового обхода', hint: 'проверено точек ' + walk.done + ' из ' + walk.total + (walk.move + walk.adds ? ', перенести и добавить ' + (walk.move + walk.adds) : ''), one: 'Печать акта обхода' }] : []),
    ...(p.orders?.length ? [{ m: 'order' as PrintMode, name: 'Изменения к смете', hint: 'записано: ' + p.orders.length + ', подписано заказчиком: ' + p.orders.filter(o => o.signs?.client).length, one: 'Печать изменений к смете' }] : []),
    ...(callStarted(p.call) ? [{ m: 'call' as PrintMode, name: 'Заключение по вызову', hint: callVerdict(p.call, a).label.toLowerCase(), one: 'Печать заключения по вызову' }] : []),
    ...(a.c.house ? [
      { m: 'res' as PrintMode, name: 'Обращение в РЭС', hint: 'вид и расчётная нагрузка для технических условий', one: 'Печать обращения в РЭС' },
      { m: 'gegn' as PrintMode, name: 'Комплект для надзора', hint: 'исходные данные, приёмники, заземление, сверка с замерами', one: 'Печать комплекта для надзора' }
    ] : [])
  ];
  const can = (m: PrintMode) => (!empty || m === 'old') && (m !== 'wiring' || walls > 0);
  const shown = docs.filter(d => kept.includes(d.m) || pack.includes(d.m));
  const rest = docs.filter(d => !shown.includes(d));
  const signedBy = SIGN_ROLES.filter(r => p.signs?.[r]).map(r => SIGN_LABEL[r].toLowerCase());
  const nothing = empty && !oldStarted(p.old) && !callStarted(p.call);
  const add = onAdd && <Button variant="primary" onClick={onAdd}>Добавить группу</Button>;
  const chosen = docs.map(d => d.m).filter(m => pack.includes(m) && (m !== 'wiring' || walls > 0));
  const gaps = empty ? [] : docsGaps(p, a, lib.brand, chosen);
  const focusSoon = (id: string) => window.setTimeout(() => document.getElementById(id)?.focus(), 0);
  const goGap = (g: Gap) => {
    if (g.act === 'brand') onBrand?.();
    else if (g.act === 'meta') onMeta?.();
    else if (g.act === 'meas') onMeas?.();
    else if (g.act === 'proto') onMeas?.(g.id === 'pdate' ? 'pDate' : 'pDev');
    else if (g.act === 'acts') {
      setActsOpen(true);
      focusSoon('aStart');
    } else {
      setSignsOpen(true);
      focusSoon('wk-signs');
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Приёмка" tourId="work" kind="page" sub={p.name || 'Без названия'} footer={tab === 'scheme' ? (
      <>
        {!noCalc && <span className="foot-st">Лист А3 по ГОСТ 21.613</span>}
        <Button variant="primary" disabled={noCalc} onClick={() => onPrint('a3')}>Печать А3 по ГОСТ</Button>
      </>
    ) : tab === 'calc' ? (
      <>
        <Button disabled={noCalc} onClick={copy}>Скопировать отчёт</Button>
        <Button variant="primary" disabled={noCalc} onClick={() => onPrint('report')}>Печать / PDF</Button>
      </>
    ) : (
      <>
        <span className="foot-st">Чек-лист <b>{pr.done}/{pr.total}</b>{rows.length ? <>, замеры <b>{done}/{rows.length}</b></> : null}</span>
        {tab === 'docs'
          ? <Button variant="primary" disabled={!chosen.length || empty} onClick={() => onPrint(chosen)}>Печать комплекта{chosen.length ? ' · ' + chosen.length : ''}</Button>
          : <Button variant="primary" onClick={() => setTab('docs')}>К документам</Button>}
      </>
    )} bar={<Tabs scope="wk" label="Разделы приёмки" cur={bar} onChange={setTab} items={[{ id: 'check', label: 'Проверки' }, { id: 'docs', label: 'Документы' }, { id: 'scheme', label: 'Схема А3' }, { id: 'calc', label: 'Расчёт', ...(bad ? { dot: 'есть нарушения' } : {}) }]} />} tip="«Проверки» ведут объект до сдачи: черновой обход до штукатурки и чек-лист приёмки, «Документы» печатают комплект, «Схема А3» и «Расчёт» показывают лист по ГОСТ, таблицу групп и основания расчёта. Замеры групп вносятся во вкладке «Замеры» щитка и попадают в протокол. Пока открыт обход, экран не гаснет.">
      <TabPanel scope="wk" id="check" cur={bar}>
      <div className="wk-mode">
        <Seg name="wk-mode" label="Вид проверки" value={checkTab} items={[['walk', walk.total ? 'Обход ' + walk.done + '/' + walk.total : 'Обход'], ['check', 'Чек-лист ' + pr.done + '/' + pr.total]]} onChange={setTab} />
      </div>
      {checkTab === 'walk' ? (
        <WalkTab p={p} dispatch={dispatch} onPrint={m => onPrint(m)} />
      ) : (
      <div className="ks-page">
      <KpiStrip label="Итог чек-листа">
        <Kpi label="Готовность к сдаче" value={pr.done} unit={'из ' + pr.total} tone={allDone ? 'ok' : undefined} sub={allDone ? 'Всё отмечено' : 'Осталось ' + (pr.total - pr.done)} meter={<Meter done={pr.done} total={pr.total} tone={allDone ? 'ok' : undefined} label={'Выполнено ' + pr.done + ' из ' + pr.total} />} />
        <Kpi label="Дальше" text value={next ? next.title : 'Можно печатать акт сдачи-приёмки'} sub={next ? 'первый неотмеченный пункт' : 'все пункты отмечены'} className="wk-next" />
        <Kpi label="Замеры групп" value={done} unit={'из ' + rows.length} tone={failed ? 'bad' : undefined} sub={failed ? <em>не соответствуют: {failed}</em> : (rows.length ? (done === rows.length ? 'все группы измерены' : 'вносятся на щитке') : 'нет групп с приборами')} action={rows.length > 0 && <Button size="sm" variant="tonal" onClick={() => onMeas?.()}>{done ? 'К замерам' : 'Ввести замеры'}</Button>} />
        <Kpi label="Разделы" value={groups.filter(g => g.done === g.items.length).length} unit={'из ' + groups.length + ' закрыто'} sub={<span className="wk-secs">{groups.map((g, i) => <span key={g.id} className={g.done === g.items.length ? 'on' : undefined}>{i ? ' · ' : ''}{SHORT[g.id] ?? g.title} <b>{g.done}/{g.items.length}</b></span>)}</span>} />
      </KpiStrip>
      <CheckSections checks={checks} onCheck={(id, on) => dispatch({ t: 'check', id, on })}>
        <p className="wk-foot">Отметки сохраняются в проекте и попадают в акт сдачи-приёмки.</p>
      </CheckSections>
      </div>
      )}
      </TabPanel>
      <TabPanel scope="wk" id="docs" cur={bar}>
      {nothing ? <Empty className="rep-empty" action={add}>Документы появятся, когда в проекте будет группа с приборами.</Empty> : (
      <>
      {!empty && <KitCheck gaps={gaps} onGo={goGap} />}
      <div className="sec-row">
        <SecTitle tipLabel="Как напечатать комплект" tip="Отметьте документы и напечатайте их одним файлом. «Один документ» печатает только выбранный.">Комплект для сдачи</SecTitle>
        <MenuButton end className="btn sm quiet" label="Напечатать один документ" trigger={<><IconPrint />Один документ<IconDown className="dd-c" /></>} groups={[{ id: 'one', items: docs.filter(d => can(d.m)).map(d => ({ id: d.m, label: d.name, run: () => onPrint(d.m) })) }]} />
      </div>
      <ul className="pack" aria-label="Документы комплекта">
        {shown.map(d => (
          <li key={d.m}>
            <label>
              <input type="checkbox" checked={pack.includes(d.m)} onChange={e => setPack(e.target.checked ? [...pack, d.m] : pack.filter(x => x !== d.m))} />
              <span className="pk-t"><b>{d.name}</b><small>{d.hint}</small></span>
            </label>
          </li>
        ))}
        {rest.length > 0 && <li className="pk-more"><button type="button" onClick={() => setKept(docs.map(d => d.m))}><b>Ещё {rest.length} {plural(rest.length, ['документ', 'документа', 'документов'])}</b><small>{rest.map((d, i) => (i ? d.name.toLowerCase().replace('рэс', 'РЭС') : d.name)).join(', ')}</small></button></li>}
      </ul>
      {!empty && (
        <div className="wk-folds">
          <Fold on title="Сроки и гарантия" value={actSum || 'не заполнены'} open={actsOpen} onOpen={setActsOpen}>
            <div className="meta-grid">
              <Field id="aStart" label="Начало работ"><input id="aStart" type="date" min={DATE_MIN} max={acts.end || DATE_MAX} {...errAttrs(dErr.start, 'e-aStart')} value={acts.start} onChange={e => dispatch({ t: 'acts', field: 'start', value: e.target.value })} /><Err e={dErr.start} id="e-aStart" /></Field>
              <Field id="aEnd" label="Окончание работ"><input id="aEnd" type="date" min={acts.start || DATE_MIN} max={DATE_MAX} {...errAttrs(dErr.end, 'e-aEnd')} value={acts.end} onChange={e => dispatch({ t: 'acts', field: 'end', value: e.target.value })} /><Err e={dErr.end} id="e-aEnd" /></Field>
              <Field id="aWar" label="Гарантия, мес."><input id="aWar" type="text" inputMode="numeric" min={0} max={120} step={1} value={acts.warranty || ''} placeholder="без гарантии" onChange={e => dispatch({ t: 'acts', field: 'warranty', value: e.target.value })} /></Field>
              <RecheckFields p={p} dispatch={dispatch} />
            </div>
          </Fold>
          <Fold on title="Подписи на экране" value={signedBy.length ? 'есть: ' + signedBy.join(', ') : 'подписей нет'} open={signsOpen} onOpen={setSignsOpen}><SignsBox p={p} dispatch={dispatch} /></Fold>
          <Fold on title="Для принтера наклеек" value="PNG для ленты 9–15 мм"><TapeBox p={p} a={a} /></Fold>
          <Fold on title="Паспорт для владельца" value={p.pass ? 'постоянный адрес, история работ' : 'ссылка, история работ'}>
            <p className="muted">Что на каком автомате, сколько можно включать и что делать, если выбило. Отправьте ссылкой или распечатайте с QR-кодом для дверцы щитка.</p>
            {signed ? (
              <>
                <Suspense fallback={null}><PassBox key={p.id} p={p} a={a} dispatch={dispatch} onSticker={() => onPrint('door')} onBrand={onBrand} /></Suspense>
                <details className="live-long">
                  <summary>Обычная ссылка, весь паспорт внутри адреса</summary>
                  <ShareBlock p={p} owner />
                </details>
              </>
            ) : <ShareBlock p={p} owner />}
            {ACCOUNT_ON && !signed && !p.sample && <p className="muted">С аккаунтом у паспорта будет постоянный адрес, история работ и кнопка вызова мастера. <button type="button" className="link" onClick={() => openAccount('up')}>Создать аккаунт</button> или <button type="button" className="link" onClick={() => openAccount('in')}>войти</button></p>}
            <LogBox p={p} a={a} dispatch={dispatch} />
          </Fold>
        </div>
      )}
      </>
      )}
      </TabPanel>
      <TabPanel scope="wk" id="scheme" cur={bar} lazy>
        {noCalc ? <Empty className="rep-empty" action={add}>Добавьте группу с приборами, и здесь появится однолинейная схема щитка и лист А3 для печати.</Empty> : <SchemeTab p={p} a={a} />}
      </TabPanel>
      <TabPanel scope="wk" id="calc" cur={bar} lazy>
        {fallback !== null && <textarea ref={ta} readOnly value={fallback} aria-label="Текст отчёта" />}
        {noCalc && <Empty className="rep-empty" action={add}>В проекте пока нет групп с приборами. Добавьте группу, и здесь появятся таблица групп и основания расчёта.</Empty>}
        {p.lines.length > 0 && <GroupsTab a={a} empty={noCalc} />}
        {!noCalc && <NotesTab p={p} />}
      </TabPanel>
    </Sheet>
  );
}
