import type { JSX } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Project } from '../core/types';
import { MAX_PROJECTS, cfgErr } from '../core/limits';
import { cfgN } from '../core/calc';
import { BOX_NAME, IN_CABLE } from '../core/norms';
import { dfmt, fmt, fs, plural } from '../core/format';
import { exportBackup } from './download';
import { IconBook, IconChev, IconCopy, IconDownload, IconFolder, IconSearch, IconTrash, IconWire } from './Icons';
import { normProject, slug } from '../core/project';
import { isNewer } from '../core/migrate';
import type { Action } from '../store/reducer';
import type { ProjStart } from '../app/types';
import { ArmButton, DoneFoot, Err, errAttrs, Sheet, TabPanel, Tabs, Tip } from './common';
import { toastBad, toastOk } from './toast';
import { IOS_STEPS, install, usePwa } from './pwa';
import { PWA_ENABLED } from '../core/flags';
import { ShareBlock } from './ShareBlock';
import { LockSettings } from './LockSettings';
import { lockEnabled } from '../store/vault';
import { ProblemBlock } from './ProblemBlock';
import { PowerFitBlock } from './PowerFit';
import { useLib } from '../store/LibContext';
import { libData, libEmpty, readLibFile } from '../store/libfile';
import { Button, ButtonGroup, Field, IconButton } from './kit';
import { ChoiceField, SecTitle, StepField } from './fields';

type CfgNum = Extract<Action, { t: 'cfgStep' }>['field'];
import { APP_VERSION, normsEdition } from '../core/version';
import { MAX_IMPORT_BYTES, lastBackup, restorePhotos, validateBackup } from '../store/backup';
import { WrongPassword, isSealed, seal, unseal } from '../store/seal';
import type { Sealed } from '../store/seal';
import { useNow } from './now';
import { RECHECK_SOON_DAYS, dueProjects, recheckLabel, recheckState } from '../core/recheck';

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
      <fieldset className="net-opts">
        <legend className="lbl">Реконструкция: что уже стоит</legend>
        <label>
          <input type="checkbox" checked={c.haveBox} onChange={e => dispatch({ t: 'cfg', field: 'haveBox', value: e.target.checked ? 'on' : '' })} />
          <span><b>Корпус щитка</b><small>Корпус остаётся, в спецификацию и смету не входит. Размер всё равно проверяется по числу модулей</small></span>
        </label>
        <label>
          <input type="checkbox" checked={c.haveIn} onChange={e => dispatch({ t: 'cfg', field: 'haveIn', value: e.target.checked ? 'on' : '' })} />
          <span><b>Вводной автомат</b><small>Остаётся прежний, в спецификацию и смету не входит. Номинал по расчёту на схеме и в отчёте</small></span>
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
  open, onClose, start = 'main', state, p, dispatch, onLib, onNew, onBlank, onSample, onHouseSample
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
  onHouseSample: () => void;
  onNew: () => void;
}) {
  const { lib, dispatch: libDispatch } = useLib();
  const [tab, setTab] = useState(open && start === 'share' ? 'share' : 'main');
  const [find, setFind] = useState('');
  const [onlyDue, setOnlyDue] = useState(false);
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
    const mine = restore ? readLibFile(o) : null;
    const takeLib = !!mine && libEmpty(lib) && !libEmpty(mine);
    if (!added.length) {
      if (takeLib && mine) {
        libDispatch({ t: 'replaceLib', lib: mine });
        note('Проекты из копии уже есть на этом устройстве, «Мои данные» восстановлены');
        return;
      }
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
    if (takeLib && mine) libDispatch({ t: 'replaceLib', lib: mine });
    note((restore ? 'Восстановлено проектов: ' : 'Добавлено проектов: ') + added.length + (takeLib ? ' и «Мои данные»' : ''));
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
  const now = useNow();
  const due = dueProjects(state.list, now);
  const dueOn = onlyDue && due.length > 0;
  const base = dueOn ? due : state.list;
  const shown = q ? base.filter(x => [x.name, x.address, x.client].some(v => (v || '').toLowerCase().includes(q))) : base;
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
      {due.length > 0 && (
        <div className="pj-due">
          <button type="button" className={'chip' + (dueOn ? ' custom' : '')} aria-pressed={dueOn} onClick={() => setOnlyDue(!dueOn)}>Пора проверить · {due.length}</button>
          {dueOn && <span className="muted">Проекты, где плановая проверка в ближайшие {RECHECK_SOON_DAYS} дней или уже прошла</span>}
        </div>
      )}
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
                {!x.sample && recheckState(x, now) !== 'none' && recheckState(x, now) !== 'later' && <span className={'pj-re' + (recheckState(x, now) === 'due' ? ' due' : '')}>{recheckLabel(x, now)}</span>}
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
        <summary>Шаблон и примеры<small>Сохранить как шаблон, открыть пример, начать с нуля</small></summary>
        <div className="pj-more-b">
          <div className="data-row">
            <Button onClick={() => { libDispatch({ t: 'addTpl', name: p.name || 'Мой шаблон', cfg: p.cfg, lines: p.lines, floor: p.floor, weak: p.weak }); note('Шаблон сохранён: ' + (p.name || 'Мой шаблон')); }}>Сохранить как шаблон</Button>
            <Tip label="Что такое шаблон">Группы и параметры этого проекта станут заготовкой для новых проектов. Шаблоны лежат в «Моих данных».</Tip>
          </div>
          <div className="data-row">
            <Button onClick={() => { onHouseSample(); onClose(); }}>Открыть пример частного дома</Button>
            <Tip label="Что в примере дома">Отдельный проект на этапе приёмки: три фазы, УЗО и дифавтоматы, реле приоритета, зарядка электромобиля, замеры, акты и согласованная смета. Текущий проект не меняется.</Tip>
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
        <ButtonGroup label="Файл проекта">
          <Button onClick={() => { void exportFile(); }}><IconDownload />Сохранить в файл</Button>
          <Button onClick={() => file.current?.click()}><IconFolder />Открыть из файла</Button>
        </ButtonGroup>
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
        <Button onClick={() => { void exportBackup(state.list, Date.now(), pass, libData(lib)).then(ok => {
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
