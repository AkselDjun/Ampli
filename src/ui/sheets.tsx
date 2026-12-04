import type { JSX } from 'react';
import { Suspense, useEffect, useRef, useState } from 'react';
import type { Calc, Project } from '../core/types';
import { MAX_PROJECTS, cfgErr, fieldErr } from '../core/limits';
import { cfgN, lineRcd } from '../core/calc';
import { BOX_NAME, IN_CABLE } from '../core/norms';
import { dfmt, fmt, fs, groupNo, plural } from '../core/format';
import { STATUS } from '../core/norms';
import { buildSpec } from '../core/spec';
import { cableName, inOf, protName } from '../core/protection';
import { reportText } from '../core/report';
import { buildXlsx, exportName, exportTables, toCsv } from '../core/export';
import { download, exportBackup } from './download';
import { IconBook, IconChev, IconCopy, IconDownload, IconFolder, IconSearch, IconTrash, IconWire } from './Icons';
import { normProject, slug } from '../core/project';
import { isNewer } from '../core/migrate';
import type { Action } from '../store/reducer';
import type { ProjStart } from '../app/types';
import { Assumptions } from './Assumptions';
import '../styles/report.css';
import { BASIS_LABEL, assumptions } from '../core/assumptions';
import type { Basis } from '../core/assumptions';
import { ArmButton, DoneFoot, Err, errAttrs, Sheet, TabPanel, Tabs, Tip } from './common';
import { Schematic } from './Schematic';
import { toast, toastBad, toastOk } from './toast';
import { IOS_STEPS, install, usePwa } from './pwa';
import { PWA_ENABLED } from '../core/flags';
import { ShareBlock } from './ShareBlock';
import { LockSettings } from './LockSettings';
import { lockEnabled } from '../store/vault';
import { AssemblyView } from './AssemblyView';
import { ProblemBlock } from './ProblemBlock';
import { LaborTable, Totals, totals } from './Labor';
import { PowerFitBlock } from './PowerFit';
import { TierSettings } from './Tiers';
import { useLib } from '../store/LibContext';
import { estimate } from '../core/spec';
import { DrawingA3 } from './parts';
import type { PrintMode } from './WorkSheet';
import { Button, DataTable, Field, IconButton, MoneyInput } from './kit';
import { ChoiceField, Empty, SecTitle, StepField } from './fields';

type CfgNum = Extract<Action, { t: 'cfgStep' }>['field'];
import { APP_VERSION, normsEdition } from '../core/version';
import { MAX_IMPORT_BYTES, lastBackup, restorePhotos, validateBackup } from '../store/backup';
import { WrongPassword, isSealed, seal, unseal } from '../store/seal';
import type { Sealed } from '../store/seal';
import { isEvLine } from '../core/ev';
import { hasSocketLoad } from '../core/gensock';

const BASES: Basis[] = ['norm', 'calc', 'practice', 'user'];

export function NetSheet({
  open, onClose, p, dispatch, onOld, oldLabel
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  dispatch: (a: Action) => void;
  onOld: () => void;
  oldLabel: string;
}) {
  const c = cfgN(p.cfg);
  const set = (field: keyof Project['cfg']) => (value: string | number) => dispatch({ t: 'cfg', field, value });
  const num = (field: CfgNum, value: string | number) => ({
    value,
    err: cfgErr(field, value),
    onChange: set(field),
    onStep: (d: number) => dispatch({ t: 'cfgStep', field, d })
  });
  const where = c.house ? 'дом' : 'квартиру';
  const whose = c.house ? 'дома' : 'квартиры';
  const cables = (Object.keys(IN_CABLE) as (keyof typeof IN_CABLE)[]).map((k): [string, string] => [k, IN_CABLE[k]]);
  return (
    <Sheet open={open} onClose={onClose} title="Параметры сети" tourId="network" kind="panel" sub={p.name || 'Без названия'} footer={<DoneFoot onDone={onClose} status="Расчёт обновляется сразу" />}>
      <h3 className="sec-t">Ввод</h3>
      <ChoiceField<string> name="obj" tour="object" label="Объект" tipLabel="О режиме частного дома" tip="Частный дом: ввод СИП от опоры, разделение PEN на вводе, повторное заземление, УЗИП тип 1+2 и уличные группы." value={c.house ? 'house' : 'flat'} items={[['flat', 'Квартира'], ['house', 'Частный дом']]} onChange={v => set('obj')(v === 'house' ? 'house' : '')} />
      {c.house && (
        <div className="set-grid">
          <StepField {...num('sip', p.cfg.sip ?? '')} d={5} min={0} max={500} step={1} label="Ввод СИП от опоры, м" aria="Длина ввода СИП от опоры, м" tipLabel="О вводе СИП" tip="Длина ответвления от опоры ВЛ до дома. По ней и току ввода подбирается сечение СИП-4 с потерей не больше 2 %." />
          <StepField {...num('rz', p.cfg.rz ?? '')} d={1} min={0} max={500} step={0.5} label="Повторное заземление, Ом" aria="Сопротивление повторного заземления, Ом" tipLabel="О повторном заземлении" tip="Замер сопротивления контура на вводе. Норма не больше 30 Ом. Пусто, пока замера нет." />
        </div>
      )}
      <ChoiceField<number> name="sup" label="Питание" value={c.supply} items={[[1, '1 фаза · 230 В'], [3, '3 фазы · 400 В']]} onChange={set('supply')} />
      <StepField {...num('alloc', p.cfg.alloc)} tour="alloc" d={1} min={1} step={0.5} label="Выделенная мощность, кВт" aria="Выделенная мощность, кВт" tipLabel="О выделенной мощности" tip={'Из технических условий на ' + where + '. С ней сравнивается расчётная мощность в табло вверху.'} />
      <PowerFitBlock p={p} dispatch={dispatch} />
      <h3 className="sec-t net-sec">Кабель и защита</h3>
      <ChoiceField<string> name="met" label="Прокладка кабеля" tipLabel="О прокладке" tip="Скрытая: кабель в трубе в стене или кладке (способы 2 и 5A, табл. 52Н ГОСТ 30331.15). Открытая: в коробе или по поверхности (способы 4A и 11)." value={c.method} items={[['wall', 'Скрытая'], ['open', 'Открытая']]} onChange={set('method')} />
      <ChoiceField<string> name="prot" label="Защита групп по умолчанию" value={c.rcdMode ? 'rcd' : 'rcbo'} items={[['rcbo', 'Дифавтомат на группу'], ['rcd', 'УЗО на помещение + автоматы']]} onChange={set('prot')} tipLabel="О защите групп" tip="Дифавтомат на группу: при утечке отключится только одна группа, но щиток получится шире. УЗО на помещение: одно УЗО на помещение, за ним автоматы, у каждого УЗО своя шина N. Помещение указывается в карточке группы. В «Дополнительно» карточки любой группе можно поставить другую защиту, так УЗО и дифавтоматы стоят в одном щитке." />
      <fieldset className="net-opts">
        <legend className="lbl">Защита всего щитка</legend>
        <label>
          <input type="checkbox" checked={c.vr} onChange={e => dispatch({ t: 'cfg', field: 'vr', value: e.target.checked ? 'on' : '' })} />
          <span><b>Реле контроля напряжения</b><small>{c.house ? 'Отключит дом при скачке напряжения или обрыве нуля на линии' : 'Отключит квартиру при скачке напряжения или обрыве нуля в подъезде'}</small></span>
        </label>
        <label>
          <input type="checkbox" checked={c.spd} onChange={e => dispatch({ t: 'cfg', field: 'spd', value: e.target.checked ? 'on' : '' })} />
          <span><b>{c.house ? 'УЗИП тип 1+2' : 'УЗИП тип 2'}</b><small>{c.house ? 'Воздушный ввод: защита от грозовых импульсов с линии и перенапряжений в сети' : 'Защита техники от импульсных перенапряжений при грозе и переключениях в сети'}</small></span>
        </label>
      </fieldset>
      <ChoiceField<string> name="afdd" label="УЗДП, защита от дугового пробоя" tipLabel="Об УЗДП" tip="Отключает линию при искрении в плохом контакте или повреждённом кабеле, которое автомат и УЗО не видят. Нормы РБ для квартир его не требуют: ставится по желанию, чаще на розетки спален и детских. Только для однофазных групп." value={c.afdd} items={[['off', 'Нет'], ['sock', 'На розетки'], ['all', 'На все группы']]} onChange={set('afdd')} />
      <details className="bd-help net-more">
        <summary>Для точного расчёта<small>{[IN_CABLE[c.inCable]].concat(c.grpCable !== 'vvg' ? ['группы ' + IN_CABLE[c.grpCable]] : []).concat([c.boxAuto ? 'коробки по прокладке' : 'коробки ' + BOX_NAME[c.box], 'петля сети ' + fmt(c.zs, 2) + ' Ом', 'одновременность ' + fs(c.ko), 'поправка на группировку ' + fs(c.k), c.safe ? 'сечение с запасом' : 'сечение по норме']).concat(c.margin > 1 ? ['запас по автомату ' + fs(c.margin)] : []).concat(c.feeder > 0 ? ['потеря до щитка ' + fs(c.feeder) + ' %'] : []).join(' · ')}</small></summary>
        <div className="net-more-b">
          <ChoiceField<string> name="inc" label="Кабель ввода" tipLabel="О кабеле ввода" tip={c.house ? 'Марка кабеля от ВРУ или ящика учёта до щитка дома. Сечение подбирается расчётом.' : 'Марка кабеля от этажного щита до щитка квартиры. Сечение подбирается расчётом.'} value={c.inCable} items={cables} onChange={set('inCable')} />
          <ChoiceField<string> name="gc" label="Кабель групп" tipLabel="О кабеле групп" tip="Марка кабеля от щитка до приборов. Попадает в схему, спецификацию, смету и закупку." value={c.grpCable} items={cables} onChange={set('grpCable')} />
          <ChoiceField<string> name="box" label="Распределительные коробки" tipLabel="О коробках" tip="Для скрытой проводки в бетон и кирпич берут коробки под штукатурку, в гипсокартон с прижимными лапками, для открытой проводки и мокрых зон накладные IP54." value={c.boxAuto ? 'auto' : c.box} items={[['auto', 'Подобрать'], ['brick', 'Бетон, кирпич'], ['gkl', 'Гипсокартон'], ['surface', 'Накладные IP54']]} onChange={set('box')} note={c.boxAuto && 'Подобрано по прокладке: коробка ' + BOX_NAME[c.box] + '.'} />
          <ChoiceField<string> name="mins" label="Наименьшее сечение жилы" tipLabel="О наименьшем сечении" tip="Меньше этого сечения расчёт не возьмёт. По норме: от 1,5 мм² (ГОСТ 30331.15-2001, табл. 52J). С запасом: розетки и мощные приборы от 2,5 мм²." value={c.safe ? 'safe' : 'norm'} items={[['safe', 'С запасом'], ['norm', 'По норме']]} onChange={set('minS')} />
          <div className="set-grid">
            <StepField {...num('zs', p.cfg.zs)} d={0.05} min={0.05} max={2} step={0.05} label="Петля фаза-нуль сети, Ом" aria="Сопротивление петли фаза-нуль питающей сети, Ом" tipLabel="О петле фаза-нуль" tip={'Сопротивление петли до щитка ' + whose + '. Значение по умолчанию ориентировочное: замерьте на вводе или уточните у энергоснабжающей организации. Нужно, чтобы проверить отключение короткого замыкания.'} />
            <StepField {...num('feeder', p.cfg.feeder)} d={0.1} min={0} max={3} step={0.1} label="Потеря до щитка, %" aria={'Потеря напряжения от ВРУ до щитка ' + whose + ', %'} tipLabel="О потере напряжения до щитка" tip={'Сколько напряжения теряется от ВРУ до щитка ' + whose + '. Вычитается из допуска групп: 3 % для освещения, 5 % для остального (СН 4.04.01-2019, п. 9.14). Не знаете, оставьте 0.'} />
            <StepField {...num('ko', p.cfg.ko)} d={0.05} min={0.3} max={1} step={0.05} label="Одновременность, Ко" aria="Коэффициент одновременности" tipLabel="О коэффициенте одновременности" tip="Какая часть установленной мощности работает одновременно. Влияет на ввод (ток, автомат, кабель) и оценку утечки на УЗО. Автоматы групп не меняет." />
            <StepField {...num('margin', p.cfg.margin ?? 1)} d={0.05} min={1} max={1.5} step={0.05} label="Запас по автомату" aria="Запас по номиналу группового автомата" tipLabel="О запасе по автомату" tip="Во сколько раз номинал автомата больше тока группы. 1 без запаса. В плотном щитке автоматы греют друг друга и отключаются раньше номинала, обычно берут 1,1–1,25." />
            <StepField {...num('k', p.cfg.k)} d={0.05} min={0.5} max={1} step={0.05} label="Поправка на группировку" aria="Поправка на группировку кабелей" tipLabel="О поправке на группировку" tip="Одиночный кабель: 1. Если в одной штробе или лотке идут несколько кабелей, они хуже остывают, и допустимый ток кабеля снижается на этот коэффициент." />
          </div>
        </div>
      </details>
      <button className="netfold net-old" type="button" onClick={onOld}>
        <IconWire />
        <span className="nf-main">Старая проводка<small>{oldLabel || 'алюминий, нет PE, старый щиток: что оставить и что заменить'}</small></span>
        <IconChev className="chev" />
      </button>
    </Sheet>
  );
}

const PJ_FIND_FROM = 6;

function PjDelete({ onRun }: { onRun: () => void }) {
  const [armed, setArmed] = useState(false);
  const t = useRef<number | undefined>(undefined);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => () => window.clearTimeout(t.current), []);
  useEffect(() => {
    if (armed) ok.current?.focus();
  }, [armed]);
  if (armed) {
    return <Button ref={ok} size="sm" variant="danger" className="pj-del" onClick={() => { window.clearTimeout(t.current); setArmed(false); onRun(); }}>Точно удалить?</Button>;
  }
  return <IconButton className="pj-act" label="Удалить" tip="Удалить проект" onClick={() => { setArmed(true); t.current = window.setTimeout(() => setArmed(false), 3000); }}><IconTrash /></IconButton>;
}

export function ProjectsSheet({
  open, onClose, start = 'main', state, p, dispatch, onLib, onNew, onBlank, onSample
}: {
  open: boolean;
  onClose: () => void;
  start?: ProjStart;
  state: { list: Project[]; cur: string };
  p: Project;
  dispatch: (a: Action) => void;
  onLib: () => void;
  onBlank: () => void;
  onSample: () => void;
  onNew: () => void;
}) {
  const { dispatch: libDispatch } = useLib();
  const [tab, setTab] = useState(open && start === 'share' ? 'share' : 'main');
  const [find, setFind] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [last, setLast] = useState(lastBackup);
  const [wasOpen, setWasOpen] = useState(open);
  const [pass, setPass] = useState('');
  const [locked, setLocked] = useState<Sealed | null>(null);
  const [unlock, setUnlock] = useState('');
  const [unlockErr, setUnlockErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    setFind('');
    if (open) {
      setTab(start === 'share' ? 'share' : 'main');
      setLast(lastBackup());
    } else {
      setPass('');
      setLocked(null);
      setUnlock('');
      setUnlockErr(null);
    }
  }
  const note = (t: string, bad = false) => (bad ? toastBad(t) : toastOk(t));
  const exportFile = async () => {
    try {
      const plain = JSON.stringify({ app: 'ampli', version: 1, appVersion: APP_VERSION, norms: normsEdition(), ...p }, null, 2);
      const text = pass ? await seal(plain, pass, 'project') : plain;
      const u = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = u;
      a.download = 'ampli-' + slug(p.name) + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(u), 2000);
      note(pass ? 'Файл сохранён с паролем' : 'Файл сохранён');
    } catch (e) {
      void e;
      note('Не удалось сохранить файл на этом устройстве', true);
    }
  };
  const importText = async (text: string) => {
    if (new Blob([text]).size > MAX_IMPORT_BYTES) {
      note('Файл больше 32 МБ. Импорт отменён', true);
      return;
    }
    let o: unknown;
    try {
      o = JSON.parse(text);
    } catch (e) {
      void e;
      note('Файл не похож на проект Ampli', true);
      return;
    }
    if (!o || typeof o !== 'object') {
      note('Файл не похож на проект Ampli', true);
      return;
    }
    if (isSealed(o)) {
      setLocked(o);
      setUnlock('');
      setUnlockErr(null);
      window.setTimeout(() => document.getElementById('unlockPass')?.focus(), 0);
      return;
    }
    const list = (o as { list?: unknown }).list;
    const restore = (o as { kind?: unknown }).kind === 'backup';
    const arr: unknown[] = (Array.isArray(o) ? o : (Array.isArray(list) ? list : [o])).slice(0, MAX_PROJECTS);
    if (isNewer(o) || arr.some(isNewer)) {
      note('Файл из более новой версии Ampli. Обновите страницу', true);
      return;
    }
    if (restore) {
      try { validateBackup(o); } catch {
        note('Резервная копия повреждена или создана несовместимой версией', true);
        return;
      }
    }
    const parsed = arr.map(x => { try { return normProject(x, restore); } catch (e) { void e; return null; } }).filter((x): x is Project => !!x);
    const have = new Set(state.list.map(x => x.id));
    const added = restore ? parsed.filter(x => !have.has(x.id)) : parsed;
    if (!parsed.length) {
      note('В файле нет проекта Ampli', true);
      return;
    }
    if (!added.length) {
      note('Все проекты из копии уже есть на этом устройстве');
      return;
    }
    try {
      if (restore) await restorePhotos(o);
    } catch (e) {
      void e;
      note('Фотографии из архива не удалось восстановить. Проекты не добавлены', true);
      return;
    }
    dispatch({ t: 'importProjects', projects: added });
    note((restore ? 'Восстановлено проектов: ' : 'Добавлено проектов: ') + added.length);
  };
  const openLocked = async () => {
    if (!locked || !unlock || busy) return;
    setBusy(true);
    try {
      const text = await unseal(locked, unlock);
      setLocked(null);
      setUnlock('');
      setUnlockErr(null);
      await importText(text);
    } catch (e) {
      if (e instanceof WrongPassword) setUnlockErr('Пароль не подходит. Проверьте раскладку и регистр');
      else {
        setLocked(null);
        note('Файл повреждён или создан несовместимой версией', true);
      }
    } finally {
      setBusy(false);
    }
  };
  const n = state.list.length;
  const q = find.trim().toLowerCase();
  const shown = q ? state.list.filter(x => [x.name, x.address, x.client].some(v => (v || '').toLowerCase().includes(q))) : state.list;
  return (
    <Sheet open={open} onClose={onClose} title="Проекты" tourId="projects" kind="panel" side="left" footer={tab === 'main' ? (
      <>
        <span className="foot-st">{n} {plural(n, ['проект', 'проекта', 'проектов'])} на этом устройстве</span>
        <Button variant="primary" onClick={onNew}>+ Новый проект</Button>
      </>
    ) : <DoneFoot onDone={onClose} status="Пароль нигде не сохраняется" />} bar={<Tabs scope="pj" label="Разделы окна проектов" cur={tab} onChange={setTab} items={[{ id: 'main', label: 'Проекты' }, { id: 'share', label: 'Обмен и данные' }]} />} tip="Проекты хранятся только в этом браузере. Чтобы перенести проект на другое устройство, сохраните его в файл или отправьте ссылкой.">
      <TabPanel scope="pj" id="main" cur={tab}>
      <div className="sec-row">
        <h3 className="sec-t">Все проекты</h3>
        <span className="muted">{n}</span>
      </div>
      {n > PJ_FIND_FROM && (
        <div className="pj-find">
          <IconSearch />
          <input type="search" aria-label="Найти проект по названию, адресу или заказчику" placeholder="Название, адрес или заказчик" autoComplete="off" value={find} onChange={e => setFind(e.target.value)} />
        </div>
      )}
      <div className="pj-list">
        {shown.map(x => {
          const cur = x.id === state.cur;
          return (
            <div className={'pj' + (cur ? ' cur' : '')} key={x.id}>
              <button className="pj-open" type="button" aria-current={cur ? 'true' : undefined} onClick={() => { dispatch({ t: 'openProject', id: x.id }); onClose(); if (!cur) toastOk('Открыт проект: ' + (x.name || 'Без названия')); }}>
                <span className="pj-name">{x.name || 'Без названия'}</span>
                <span className="pj-sub">{cur ? 'Открыт · ' : ''}{x.lines.length} {plural(x.lines.length, ['группа', 'группы', 'групп'])} · {dfmt(x.updated)}</span>
              </button>
              <IconButton className="pj-act" label="Копировать" tip="Копировать проект" onClick={() => { dispatch({ t: 'dupProject', id: x.id }); note('Копия создана'); }}><IconCopy /></IconButton>
              <PjDelete onRun={() => { dispatch({ t: 'delProject', id: x.id }); toastOk('Проект удалён: ' + (x.name || 'Без названия')); }} />
            </div>
          );
        })}
        {q && !shown.length && <p className="muted pj-none">Ничего не нашли. Проверьте написание или очистите поиск</p>}
      </div>
      <h3 className="sec-t">Открытый проект</h3>
      <div className="meta-grid">
        <Field id="mName" label="Название" wide><input id="mName" type="text" autoComplete="off" maxLength={80} value={p.name} onChange={e => dispatch({ t: 'meta', field: 'name', value: e.target.value })} /></Field>
        <Field id="mAddr" label="Объект, адрес" wide><input id="mAddr" type="text" autoComplete="off" maxLength={120} value={p.address} onChange={e => dispatch({ t: 'meta', field: 'address', value: e.target.value })} /></Field>
        <Field id="mClient" label="Заказчик"><input id="mClient" type="text" autoComplete="off" maxLength={80} value={p.client} onChange={e => dispatch({ t: 'meta', field: 'client', value: e.target.value })} /></Field>
        <Field id="mAuthor" label="Исполнитель"><input id="mAuthor" type="text" autoComplete="off" maxLength={80} value={p.author} onChange={e => dispatch({ t: 'meta', field: 'author', value: e.target.value })} /></Field>
      </div>
      <details className="bd-help pj-more">
        <summary>Шаблон и замена групп<small>Сохранить как шаблон, загрузить пример, начать с нуля</small></summary>
        <div className="pj-more-b">
          <div className="data-row">
            <Button onClick={() => { libDispatch({ t: 'addTpl', name: p.name || 'Мой шаблон', cfg: p.cfg, lines: p.lines, floor: p.floor, weak: p.weak }); note('Шаблон сохранён: ' + (p.name || 'Мой шаблон')); }}>Сохранить как шаблон</Button>
            <Tip label="Что такое шаблон">Группы и параметры этого проекта станут заготовкой для новых проектов. Шаблоны лежат в «Моих данных».</Tip>
          </div>
          <div className="pj-reset">
            <span className="muted">Заменить группы и параметры сети этого проекта</span>
            <div className="data-row">
              <ArmButton size="sm" label="Загрузить пример" armedLabel="Заменить группы примером?" onRun={() => { onSample(); onClose(); }} />
              <ArmButton size="sm" variant="danger" label="Начать с нуля" armedLabel="Удалить все группы?" onRun={() => { onBlank(); onClose(); }} />
            </div>
          </div>
        </div>
      </details>
      </TabPanel>
      <TabPanel scope="pj" id="share" cur={tab}>
      <SecTitle tipLabel="Как перенести проект" tip="Ссылка и QR-код открывают этот проект на другом телефоне или компьютере. Файл подходит для архива и отправки почтой. С паролем проект шифруется, забытый пароль восстановить нельзя.">Перенести на другое устройство</SecTitle>
      <details className="bd-help pass-d">
        <summary>Защитить паролем<small>{pass ? 'Пароль задан: ссылка, файл и резервная копия будут зашифрованы' : 'Необязательно. Без пароля ссылка и файлы открываются у любого, кто их получит'}</small></summary>
        <Field id="filePass" label="Пароль для ссылки и файлов" hint="Запишите пароль и отправляйте его отдельно от ссылки: без него их не открыть, забытый пароль не восстановить.">
          <input id="filePass" type="password" autoComplete="new-password" maxLength={128} value={pass} onChange={e => setPass(e.target.value)} />
        </Field>
      </details>
      <ShareBlock p={p} password={pass} />
      <div className="data-row">
        <Button onClick={() => { void exportFile(); }}><IconDownload />Сохранить в файл</Button>
        <Button onClick={() => file.current?.click()}><IconFolder />Открыть из файла</Button>
        <input
          className="pj-file"
          ref={file}
          type="file"
          accept=".json,application/json"
          tabIndex={-1}
          aria-hidden="true"
          onChange={e => {
            const f = e.target.files && e.target.files[0];
            const input = e.target;
            if (!f) return;
            if (f.size > MAX_IMPORT_BYTES) {
              note('Файл больше 32 МБ. Импорт отменён', true);
              input.value = '';
              return;
            }
            const rd = new FileReader();
            rd.onload = () => {
              void importText(String(rd.result));
              input.value = '';
            };
            rd.onerror = () => note('Не удалось прочитать файл', true);
            rd.readAsText(f);
          }}
        />
      </div>
      {locked && (
        <form className="meta-grid" aria-label="Файл защищён паролем" onSubmit={e => { e.preventDefault(); void openLocked(); }}>
          <Field id="unlockPass" label="Файл защищён паролем. Введите пароль" wide>
            <input id="unlockPass" type="password" autoComplete="current-password" maxLength={128} value={unlock} onChange={e => { setUnlock(e.target.value); setUnlockErr(null); }} {...errAttrs(unlockErr ? { msg: unlockErr, hard: true } : null, 'unlockErr')} />
            <Err e={unlockErr ? { msg: unlockErr, hard: true } : null} id="unlockErr" />
          </Field>
          <div className="data-row">
            <Button type="submit" variant="primary" disabled={!unlock || busy}>{busy ? 'Открываю…' : 'Открыть'}</Button>
            <Button variant="ghost" onClick={() => { setLocked(null); setUnlock(''); setUnlockErr(null); }}>Отмена</Button>
          </div>
        </form>
      )}
      <SecTitle tipLabel="Зачем резервная копия" tip="Все проекты в одном файле. Сохраняйте его раз в неделю: если браузер очистит данные или телефон сломается, проекты можно вернуть кнопкой «Открыть из файла».">Резервная копия</SecTitle>
      <p className="muted">{last ? 'Последняя копия: ' + dfmt(last) + '.' : 'Копия ещё не сохранялась.'}</p>
      <div className="data-row">
        <Button onClick={() => { void exportBackup(state.list, Date.now(), pass).then(ok => {
          if (ok) {
            setLast(lastBackup());
            note(pass ? 'Резервная копия с паролем подготовлена' : 'Резервная копия подготовлена');
          } else note('Не удалось сохранить файл на этом устройстве', true);
        }); }}>Сохранить резервную копию</Button>
      </div>
      <h3 className="sec-t">Ещё</h3>
      <details className="bd-help pj-more">
        <summary>Замок на устройстве<small>{lockEnabled() ? 'Включён' : 'Пароль при запуске, проекты и фото зашифрованы'}</small></summary>
        <div className="pj-more-b"><LockSettings list={state.list} cur={state.cur} /></div>
      </details>
      <details className="bd-help pj-more">
        <summary>Сообщить о проблеме<small>Отчёт для разработчика без проектов и контактов</small></summary>
        <div className="pj-more-b"><ProblemBlock bare /></div>
      </details>
      <InstallBlock />
      <button className="netfold net-old" type="button" aria-label="Открыть мои данные" onClick={onLib}>
        <IconBook />
        <span className="nf-main">Мои данные<small>реквизиты для документов, шаблоны и цены</small></span>
        <IconChev className="chev" />
      </button>
      </TabPanel>
    </Sheet>
  );
}

export function ReportSheet({
  open, onClose, p, a, onPrint, onShop, dispatch, tab: tabIn, onTab
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  a: Calc;
  dispatch: (x: Action) => void;
  tab?: string;
  onPrint: (m: PrintMode) => void;
  onShop: () => void;
  onTab?: (tab: string) => void;
}) {
  const [fallback, setFallback] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (fallback !== null && ta.current) {
      ta.current.focus();
      ta.current.select();
    }
  }, [fallback]);
  const copy = async () => {
    const txt = reportText(p, a, lib.prices);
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
  const saveFile = (kind: 'xlsx' | 'csv') => {
    const tables = exportTables(a, lib.prices, lib.labor, p.work);
    if (kind === 'xlsx') download(exportName(p.name, 'xlsx'), buildXlsx(tables), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else download(exportName(p.name, 'csv'), toCsv(...tables), 'text/csv;charset=utf-8');
    toastOk(kind === 'xlsx' ? 'Файл Excel сохранён' : 'Файл CSV сохранён');
  };
  const three = a.c.supply === 3;
  const { lib, dispatch: libDispatch } = useLib();
  const est = estimate(buildSpec(a), lib.prices);
  const priced = est.rows.filter(r => r.sum !== null).length;
  const empty = !a.rows.some(x => x.r.In);
  const nBad = a.rows.filter(x => !x.r.empty && x.r.status === 'bad').length;
  const nWarn = a.rows.filter(x => !x.r.empty && x.r.status === 'warn').length;
  const brands = new Set(a.rows.filter(x => x.r.In).map(x => x.r.cab || 'ВВГнг(А)-LS'));
  const brand = brands.size === 1 ? [...brands][0] : '';
  const [ownTab, setOwnTab] = useState(tabIn ?? 'groups');
  const [a3, setA3] = useState(false);
  const [basis, setBasis] = useState<Basis | null>(null);
  const ev = p.lines.some(isEvLine);
  const sock = hasSocketLoad(p.lines);
  const uzoOn = p.lines.some(l => lineRcd(l, cfgN(p.cfg)));
  const asList = assumptions(cfgN(p.cfg), { ev, sock, uzo: uzoOn });
  const tab = tabIn ?? ownTab;
  const setTab = (t: string) => {
    setOwnTab(t);
    onTab?.(t);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Отчёт и спецификация" tourId="report" kind="page" sub={p.name || 'Без названия'} footer={tab === 'scheme' ? (
      <>
        <span className="foot-st">Лист А3 по ГОСТ 21.613</span>
        <Button key="a3" variant="primary" disabled={empty} onClick={() => onPrint('a3')}>Печать А3 по ГОСТ</Button>
      </>
    ) : tab === 'assembly' ? (
      <>
        <span className="foot-st">{empty ? 'Добавьте группу с приборами, чтобы напечатать лист' : 'Лист для сборки щитка на столе'}</span>
        <Button key="asm" variant="primary" disabled={empty} onClick={() => onPrint('assembly')}>Печать листа сборки</Button>
      </>
    ) : (
      <>
        <span className="foot-st">{empty ? 'Добавьте группу с приборами, чтобы напечатать отчёт' : ''}</span>
        <Button key="copy" disabled={empty} onClick={copy}>Скопировать отчёт</Button>
        <Button key="rep" variant="primary" disabled={empty} onClick={() => onPrint('report')}>Печать / PDF</Button>
      </>
    )} bar={<Tabs scope="rep" label="Разделы отчёта" cur={tab} onChange={setTab} items={[{ id: 'groups', label: 'Группы' }, { id: 'scheme', label: 'Схема' }, { id: 'assembly', label: 'Сборка' }, { id: 'estimate', label: 'Смета' }, { id: 'notes', label: 'Основания' }]} />}>
      {fallback !== null && <textarea ref={ta} readOnly value={fallback} aria-label="Текст отчёта" />}
      <TabPanel scope="rep" id="groups" cur={tab} lazy>
      {empty && <Empty className="rep-empty">В проекте пока нет групп с приборами. Добавьте группу, и здесь появятся таблица, схема и смета.</Empty>}
      {!empty && (
        <section className="box rep-sum" aria-labelledby="rep-sum-h">
          <div className="box-h">
            <h3 id="rep-sum-h" className="grow">Итоги расчёта</h3>
            {nBad > 0 && <span className="pill bad">{nBad} {plural(nBad, ['нарушение', 'нарушения', 'нарушений'])}</span>}
            {nWarn > 0 && <span className="pill warn">{nWarn} {plural(nWarn, ['совет', 'совета', 'советов'])}</span>}
            {!nBad && !nWarn && <span className="pill ok">Нарушений нет</span>}
          </div>
          <dl className="kvs">
            <div className="kv"><dt>Расчётная мощность</dt><dd className="strong">{fmt(a.P / 1000, 1)} кВт</dd></div>
            <div className="kv"><dt>Установленная</dt><dd>{fmt(a.sumInst / 1000, 1)} кВт</dd></div>
            <div className="kv"><dt>{three ? 'Ток макс. фазы' : 'Ток ввода'}</dt><dd className="strong">{fmt(a.Itot, 1)} А</dd></div>
            <div className="kv"><dt>Вводной автомат</dt><dd className={!a.inIn && a.P > 0 ? 'bad' : undefined}>{inOf(a)}</dd></div>
          </dl>
        </section>
      )}
      <h3 className="sec-t">Группы линий · {a.rows.length}</h3>
      <DataTable label="Таблица групп" className="gtab" head={<><th>Гр.</th><th>Название</th>{three && <th>Фаза</th>}<th className="num">Установл., Вт</th><th className="num">Ток, А</th><th>Защита</th><th>{brand ? 'Кабель ' + brand : 'Кабель'}</th><th className="num" title="Потеря напряжения">Потеря U, %</th><th>Статус</th></>} foot={(
        <tr>
          <td className="c-t" colSpan={three ? 3 : 2}>Всего</td>
          <td className="num c-m" data-k="Установлено">{fmt(a.sumInst, 0)}<span className="dt-u"> Вт</span></td>
          <td className="num c-m" data-k="Ток">{fmt(a.Itot, 1)}<span className="dt-u"> А</span></td>
          <td colSpan={4} className="c-v">Расчётная мощность {fmt(a.P / 1000, 1)} кВт</td>
        </tr>
      )}>
        {a.rows.map((x, i) => {
          const r = x.r;
          const head = (
            <>
              <td className="mono c-k">{groupNo(i)}</td>
              <td className="c-t">{x.l.name}{x.l.zone?.trim() && <small className="gt-z">{x.l.zone.trim()}</small>}</td>
              {three && <td className="mono c-m" data-k="Фаза">{r.three ? '3Ф' : (x.l.phase === '3' ? '3Ф' : x.l.phase)}</td>}
            </>
          );
          if (r.empty) {
            return (
              <tr key={x.l.id}>
                {head}
                <td className="num c-x">0</td>
                <td className="num c-x">—</td>
                <td colSpan={4} className="muted c-m">нет приборов</td>
              </tr>
            );
          }
          return (
            <tr key={x.l.id}>
              {head}
              <td className="num c-m">{fmt(r.pInst, 0)}<span className="dt-u"> Вт</span></td>
              <td className="num c-m">{fmt(r.I, 1)}<span className="dt-u"> А</span></td>
              <td className="mono c-v">{r.In ? protName(r) : '—'}</td>
              <td className="mono c-m" data-k={brand || undefined}>{r.In ? (brand ? cableName(r).slice(brand.length + 1) : cableName(r)) : '—'}</td>
              <td className="num c-m" data-k="ΔU">{r.In ? fmt(r.drop, 1) : '—'}<span className="dt-u"> %</span></td>
              <td className="c-s">{r.status === 'ok' ? <span className="st-ok">{STATUS.ok}</span> : <span className={'pill ' + r.status}>{STATUS[r.status]}</span>}</td>
            </tr>
          );
        })}
      </DataTable>
      </TabPanel>
      <TabPanel scope="rep" id="scheme" cur={tab} lazy>
      {empty ? <Empty className="rep-empty">Добавьте группу с приборами, и здесь появится однолинейная схема щитка и лист А3 для печати.</Empty> : (
      <div className="rep-grid">
        <aside className="rep-side">
          <section className="box wk-prog rep-card rep-after" aria-labelledby="sch-h">
            <div className="wk-prog-h">
              <h3 id="sch-h">Лист А3</h3>
              <span className="pill none">ГОСТ 21.613-2014</span>
            </div>
            <dl className="rep-facts">
              <div><dt>Групп</dt><dd>{a.rows.filter(x => x.r.In).length}</dd></div>
              <div><dt>УЗО</dt><dd>{a.uzos.length || 'нет'}</dd></div>
              <div><dt>Вводной автомат</dt><dd>{inOf(a)}</dd></div>
              <div><dt>Организация</dt><dd className={lib.brand.company ? undefined : 'muted'}>{lib.brand.company || 'не указана'}</dd></div>
            </dl>
            <p className="muted rep-note">На листе схема, таблица групп и основная надпись. Организация берётся из «Моих данных», разработчик из карточки проекта.</p>
            <Button aria-expanded={a3} onClick={() => setA3(v => !v)}>{a3 ? 'Скрыть лист А3' : 'Показать лист А3'}</Button>
          </section>
        </aside>
        <div className="rep-main">
          <h3 className="sec-t">Однолинейная схема</h3>
          <p className="muted schem-hint">Схема шире экрана: листайте её вбок или поверните телефон.</p>
          <div className="schem-wrap" role="region" aria-label="Однолинейная схема, прокручивается" tabIndex={0}><Schematic a={a} /></div>
          {a3 && (
            <section className="a3-prev" aria-labelledby="a3-h">
              <h3 className="sec-t" id="a3-h">Лист А3 со штампом</h3>
              <div className="a3-wrap"><Suspense fallback={null}><DrawingA3 p={p} a={a} company={lib.brand.company} /></Suspense></div>
            </section>
          )}
        </div>
      </div>
      )}
      </TabPanel>
      <TabPanel scope="rep" id="assembly" cur={tab} lazy>
      <AssemblyView a={a} />
      </TabPanel>
      <TabPanel scope="rep" id="estimate" cur={tab} lazy>
      <div className="rep-grid">
      <div className="rep-side">
        <section className="box wk-prog est-sum" aria-labelledby="est-sum-h">
          <div className="wk-prog-h">
            <h3 id="est-sum-h">Итог сметы</h3>
            {est.rows.length > 0 && <span className={'pill ' + (priced === est.rows.length ? 'ok' : 'none')}>{priced === est.rows.length ? 'Все цены заданы' : 'Цены: ' + priced + ' из ' + est.rows.length}</span>}
          </div>
          {est.rows.length > 0 && (
            <div className="meter" role="img" aria-label={'Цены заданы для ' + priced + ' из ' + est.rows.length + ' позиций'}>
              <i className={priced === est.rows.length ? 'ok' : undefined} style={{ width: priced / est.rows.length * 100 + '%' }} />
            </div>
          )}
          <Totals {...totals(a, p, lib.prices, lib.labor)} />
          <div className="copy-row">
            <Button size="sm" onClick={() => saveFile('xlsx')} data-tip="Смета и группы в Excel"><IconDownload /> Excel</Button>
            <Button size="sm" onClick={() => saveFile('csv')} data-tip="Смета в CSV"><IconDownload /> CSV</Button>
            <Button size="sm" onClick={onShop}>Где купить</Button>
          </div>
        </section>
        <section className="box rep-more rep-client" aria-label="Для клиента">
          <TierSettings p={p} dispatch={dispatch} />
          <ShareBlock p={p} kind="estimate" />
        </section>
      </div>
      <div className="rep-main">
      {est.rows.length > 0 && priced === 0 && (
        <div className="sample est-hint">
          Цены пока не заданы, поэтому материалы в итоге не посчитаны. Впишите цену в строке позиции, она запомнится для следующих смет, или{' '}
          <button className="link" type="button" onClick={onShop}>загрузите прайс магазина</button>.
        </div>
      )}
      <h3 className="sec-t">Спецификация · {est.rows.length}</h3>
      <DataTable label="Спецификация" className="spec-t" head={<><th>Позиция</th><th className="num">Количество</th><th className="num">Цена</th><th className="num">Сумма, BYN</th></>} foot={(
        <tr>
          <td className="c-t" colSpan={3}>Материалы</td>
          <td className={'num c-v' + (est.total > 0 ? '' : ' muted')}>{est.total > 0 ? fmt(est.total, 2) + ' BYN' : 'цены не заданы'}</td>
        </tr>
      )}>
        {est.rows.map(({ item, sum }, i) => (
          <tr key={i}>
            <td className="c-t">{item.name}{item.note && <small className="dt-note">{item.note}</small>}</td>
            <td className="num c-m">{item.qty}</td>
            <td className="num c-v">
              <MoneyInput placeholder="0,00" aria-label={'Цена: ' + item.name} {...errAttrs(fieldErr('price', lib.prices[item.name]), 'e-pr-' + i)} value={lib.prices[item.name] ?? ''} onChange={e => libDispatch({ t: 'price', name: item.name, value: e.target.value })} />
              <Err e={fieldErr('price', lib.prices[item.name])} id={'e-pr-' + i} />
            </td>
            <td className={'num c-m' + (sum === null ? ' dt-nil' : '')} data-k="Сумма">{sum === null ? '—' : fmt(sum, 2)}</td>
          </tr>
        ))}
      </DataTable>
      {est.missing > 0 && Object.keys(lib.prices).length > 0 && <p className="muted">Для {est.missing} поз. цена или количество не заданы, они не входят в итог.</p>}
      <LaborTable p={p} a={a} dispatch={dispatch} />
      </div>
      </div>
      </TabPanel>
      <TabPanel scope="rep" id="notes" cur={tab} lazy>
      <div className="rep-grid">
        <aside className="rep-side">
          <section className="box wk-prog rep-card" aria-labelledby="as-h">
            <div className="wk-prog-h">
              <h3 id="as-h">Основания расчёта</h3>
            </div>
            <div className="rep-filter" role="group" aria-label="Показать основания">
              <button type="button" className="chip" aria-pressed={!basis} onClick={() => setBasis(null)}>Все <b>{asList.length}</b></button>
              {BASES.filter(k => asList.some(x => x.basis === k)).map(k => (
                <button key={k} type="button" className="chip" aria-pressed={basis === k} onClick={() => setBasis(basis === k ? null : k)}>{BASIS_LABEL[k]} <b>{asList.filter(x => x.basis === k).length}</b></button>
              ))}
            </div>
            <p className="muted rep-note">«Норма» взята из норм РБ, «Расчётное основание» из документов, не обязательных в РБ, «Практика» принята по опыту электриков, «Задано вами» берётся из параметров сети.</p>
          </section>
        </aside>
        <div className="rep-main">
          <h3 className="sec-t">Допущения и источники</h3>
          <Assumptions cfg={cfgN(p.cfg)} ev={ev} sock={sock} uzo={uzoOn} only={basis} />
          <h3 className="sec-t">Как считает Ampli</h3>
          <div className="rep-why">
            <section className="rep-why-s">
              <h4>Сечения и допустимые токи</h4>
              <p>Допустимые токи медных кабелей взяты из главы 1.3 ПУЭ, на которую ссылается ТКП 339-2022: при открытой прокладке табл. 1.3.6 для двух- и трёхжильных кабелей, при скрытой меньшее из табл. 1.3.4 и 1.3.6; трёхфазная группа считается по трёхжильному кабелю (п. 1.3.10). Значения умножены на поправку; прокладка по ГОСТ 30331.15. Групповые сети выполняются медными жилами, наименьшее сечение жилы 1,5 мм² (ГОСТ 30331.15-2001, табл. 52J).</p>
            </section>
            <section className="rep-why-s">
              <h4>УЗО и потеря напряжения</h4>
              <p>УЗО до 30 мА предусмотрены для розеток и светильников (ТКП 339-2022 с изм. № 1, п. 4.3.18.5) и по практике для мощных приборов, при расчётном токе больше 32 А до 100 мА (СН 4.04.01-2019, п. 16.3.13). Время отключения УЗО в протоколе сравнивается с табл. 4.4.47 и 4.4.48 ТКП 339-2022 в редакции изм. № 1. Потеря напряжения: 3 % для освещения и 5 % для остальных групп, на линиях длиннее 100 м допуск растёт на 0,005 % за метр, но не более чем на 0,5 % (СН 4.04.01-2019, п. 9.14); сопротивление меди 0,0225 Ом·мм²/м. Коэффициенты спроса и одновременности приняты по практике, их сверка с таблицами СН 4.04.01-2019 не выполнена.</p>
            </section>
            <section className="rep-why-s">
              <h4>Ввод и короткое замыкание</h4>
              <p>Ввод: до 12 кВт расчётной нагрузки однофазный, больше 12 кВт трёхфазный (СН 4.04.01-2019, п. 9.12). Вводной автомат выбирается на две ступени выше наибольшего группового (п. 10.5). Отключение короткого замыкания проверяется при времени 0,4 с для 230 В (ТКП 339-2022, п. 4.3.5.4, табл. 4.3.1) по сопротивлению петли фаза-нуль питающей сети, которое задаёт пользователь; сопротивление жил считается без учёта индуктивности, расчёт по ГОСТ 28249 не выполнялся.</p>
            </section>
            <section className="rep-why-s">
              <h4>ГОСТ 30331.15</h4>
              <p>ГОСТ 30331.15-2001, п. 525 рекомендует потерю напряжения не более 4 % от номинального напряжения установки; в расчёте применяются пределы СН 4.04.01-2019, п. 9.14. Сечение нулевого проводника принято равным фазному до 16 мм² (п. 524.2). Допустимые токи самого ГОСТ 30331.15 не содержит (п. 523 отсылает к другому стандарту), поэтому значения взяты из ПУЭ и не сверены с таблицами МЭК 364-5-523.</p>
            </section>
            <section className="rep-why-s">
              <h4>Длины кабеля</h4>
              <p>Длины кабеля в спецификации взяты из длин групп с запасом 10 %. Сам ввод, трассу в щиток и расход мелочи уточняйте по месту.</p>
            </section>
            <section className="rep-why-s">
              <h4>Нормативная база</h4>
              <p>Нормативная база: ТКП 339-2022 с изменением № 1 (действует с 01.08.2025); СН 4.04.01-2019 «Системы электрооборудования жилых и общественных зданий»; ПУЭ, табл. 1.3.3, 1.3.4 и 1.3.6; ГОСТ 30331.15-2001. Изменение № 2 к СН 4.04.01-2019 (постановление Минстройархитектуры от 17.09.2026 № 75, действует с 07.12.2026) учтено: по п. 14.4 водонагреватели и приборы отопления питаются отдельной линией и подключаются без вилки и розетки; остальные пункты изменения касаются общественных зданий, электрощитовых и ссылок на другие нормы. ТКП 339-2022 остаётся основным документом по защитным мерам. Раздел 8 ТКП 339-2022 исключён изменением № 1, требования к жилым зданиям перенесены в СП 4.04.04-2023, сверка с ним не выполнена.</p>
            </section>
          </div>
          <p className="muted">Результат предварительный. Проект щитка и монтаж согласуйте с аттестованным электриком.</p>
        </div>
      </div>
      </TabPanel>
    </Sheet>
  );
}

export function InstallBlock() {
  const s = usePwa();
  let body: JSX.Element | null = null;
  if (!PWA_ENABLED) return null;
  if (s.standalone) body = <p className="muted">Ampli установлен на это устройство и работает без интернета.</p>;
  else if (s.can) {
    body = (
      <div className="data-row">
        <Button onClick={() => { void install(); }}><IconDownload /> Установить приложение</Button>
        <Tip>Ampli откроется с экрана устройства как обычное приложение и будет работать без интернета. Проекты останутся на этом устройстве.</Tip>
      </div>
    );
  } else if (s.ios) body = <p className="muted">На iPhone и iPad Ampli можно добавить на экран «Домой», тогда он работает без интернета. {IOS_STEPS}</p>;
  if (!body) return null;
  return (
    <>
      <h3 className="sec-t">Приложение</h3>
      {body}
    </>
  );
}
