import '../styles/netcard.css';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { cfgN } from '../core/calc';
import { cfgErr } from '../core/limits';
import { netChecks, netState } from '../core/checks';
import { NB, fmt, fs } from '../core/format';
import { BOX_NAME, IN_CABLE, STATUS } from '../core/norms';
import { GRID_STEPS, gridStarted, gridSteps } from '../core/grid';
import { Err, Seg, Stepper, TabPanel, Tabs, Tip } from './common';
import { IconBack, IconChev, IconClose, IconPlug, IconWire } from './Icons';
import { IconButton } from './kit';
import { PowerFitBlock } from './PowerFit';
import { BP, useMedia } from './media';

type CfgKey = keyof Project['cfg'];
type CfgNum = Extract<Action, { t: 'cfgStep' }>['field'];
type NetTab = 'in' | 'panel' | 'lines';

const CABLES = Object.entries(IN_CABLE);
const tone = (v: number) => (v > 1 ? 'bad' : v > 0.9 ? 'warn' : undefined);

function Row({ label, tip, tipLabel, note, tour, children }: { label: string; tip?: ReactNode; tipLabel?: string; note?: ReactNode; tour?: string; children: ReactNode }) {
  return (
    <div className="nc-r" data-tour={tour}>
      <div className="nc-l">
        <span className="nc-t">{label}{tip && <Tip label={tipLabel}>{tip}</Tip>}</span>
        {note}
      </div>
      <div className="nc-c">{children}</div>
    </div>
  );
}

function Tile({ label, val, unit, sub, bar, main }: { label: string; val: string; unit?: string; sub?: string; bar?: number; main?: boolean }) {
  return (
    <div className={'tile' + (main ? ' main' : '')}>
      <span className="lbl">{label}</span>
      <span className="tv mono">{val}{unit && <small>{unit}</small>}</span>
      {bar !== undefined && <span className="tile-b" aria-hidden="true"><i className={tone(bar)} style={{ transform: 'scaleX(' + Math.max(0, Math.min(1, bar)) + ')' }} /></span>}
      {sub && <span className="tile-s">{sub}</span>}
    </div>
  );
}

function Go({ icon, title, note, onClick }: { icon: ReactNode; title: string; note: string; onClick: () => void }) {
  return (
    <button className="nc-r nc-go" type="button" onClick={onClick}>
      {icon}
      <span className="nc-l"><span className="nc-t">{title}</span><small>{note}</small></span>
      <IconChev />
    </button>
  );
}

export function NetCard({
  p, a, dispatch, onClose, onOld, oldLabel, onGrid, back, backTo, still = false
}: {
  p: Project;
  a: Calc;
  dispatch: (a: Action) => void;
  onClose: () => void;
  onOld: () => void;
  oldLabel: string;
  onGrid: () => void;
  back?: () => void;
  backTo?: string;
  still?: boolean;
}) {
  const [tab, setTab] = useState<NetTab>('in');
  const head = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const phone = useMedia(BP.tablet);
  const hold = useRef(still);
  useEffect(() => {
    if (hold.current) return;
    const t = window.setTimeout(() => {
      if (!document.activeElement?.closest('.nrow') || phone) head.current?.focus();
    }, 0);
    return () => window.clearTimeout(t);
  }, [phone]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.sheet:not([hidden]),.tour')) onClose();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  const c = cfgN(p.cfg);
  const three = c.supply === 3;
  const whose = c.house ? 'дома' : 'квартиры';
  const set = (field: CfgKey) => (value: string | number) => dispatch({ t: 'cfg', field, value });
  const seg = (name: string, field: CfgKey, label: string, value: string | number, items: [string | number, string][], more: { tip?: string; tipLabel?: string; note?: string; tour?: string } = {}) => (
    <Row label={label} tip={more.tip} tipLabel={more.tipLabel} tour={more.tour} note={more.note && <small>{more.note}</small>}>
      <Seg name={name} label={label} value={value} items={items} onChange={set(field)} />
    </Row>
  );
  const num = (field: CfgNum, label: string, aria: string, value: string | number, d: number, min: number, max: number | undefined, tip: string, tipLabel: string, note: string, step = d) => {
    const err = cfgErr(field, value);
    const errId = id + field;
    return (
      <Row label={label} tip={tip} tipLabel={tipLabel} tour={field} note={err ? <Err e={err} id={errId} /> : <small>{note}</small>}>
        <Stepper value={value} d={d} min={min} max={max} step={step} label={aria} onChange={set(field)} onStep={x => dispatch({ t: 'cfgStep', field, d: x })} err={err} errId={errId} />
      </Row>
    );
  };
  const check = (field: CfgKey, label: string, on: boolean, note: string) => (
    <label className="nc-r nc-ck">
      <span className="nc-l"><span className="nc-t">{label}</span><small>{note}</small></span>
      <input type="checkbox" name={field} checked={on} onChange={e => set(field)(e.target.checked ? 'on' : '')} />
    </label>
  );
  const pick = (field: CfgKey, label: string, value: string, items: [string, string][], tip: string, tipLabel: string, note?: string) => (
    <Row label={label} tip={tip} tipLabel={tipLabel} note={note && <small>{note}</small>}>
      <select name={field} aria-label={label} value={value} onChange={e => set(field)(e.target.value)}>
        {items.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </Row>
  );
  const over = a.P > c.alloc * 1000;
  const st = netState(a);
  const notes = netChecks(a).filter(x => !(over && x.fix === 'net' && x.power));
  const load = a.inIn ? a.Itot / a.inIn : 0;
  const steps = gridStarted(p.grid) || (p.stage ?? 0) > 0 ? gridSteps(p, a).filter(x => x.done).length : 0;
  const bad = (['sip', 'rz', 'alloc', 'ko', 'zs', 'feeder'] as const).some(k => (c.house || (k !== 'sip' && k !== 'rz')) && cfgErr(k, p.cfg[k] ?? '')?.hard);
  return (
    <section className="col col-edit" id="editor" tabIndex={-1} aria-label="Параметры сети" data-tour-view="network">
      <div className="box ed nc">
        <div className="ed-head">
          <span className="no nc-no" aria-hidden="true"><IconPlug /></span>
          <div className="ed-tw">
            <h2 className="nc-h" ref={head} tabIndex={-1}>Параметры сети</h2>
            <p className="ed-sub">
              <span>{[c.house ? 'Частный дом' : 'Квартира', three ? '3 фазы' : '1 фаза', IN_CABLE[c.inCable]].join(', ')}</span>
              {a.P > 0 && <span className={'pill ' + st}>{STATUS[st]}</span>}
            </p>
          </div>
          {!phone && (
            <div className="ed-acts">
              {back && <IconButton label={'Назад: ' + backTo} tip={'Назад: ' + backTo} onClick={back}><IconBack /></IconButton>}
              <IconButton label="Закрыть параметры сети" tip="Закрыть" onClick={onClose}><IconClose /></IconButton>
            </div>
          )}
        </div>
        <div className="ed-top">
          {a.P > 0 ? (
            <div className="ed-res">
              <Tile main label="Вводной" val={a.inIn ? 'C' + a.inIn : '—'} />
              <Tile main label="Кабель ввода" val={a.inS ? fs(a.inS) : '—'} unit={a.inS ? 'мм²' : undefined} />
              <Tile label="Мощность" val={fmt(a.P / 1000, 1)} unit="кВт" bar={c.alloc > 0 ? a.P / 1000 / c.alloc : 0} sub={'выделено ' + fs(c.alloc) + NB + 'кВт'} />
              <Tile label={three ? 'Макс. фаза' : 'Ток ввода'} val={fmt(a.Itot, 1)} unit="А" bar={load} sub={a.inIn ? 'загрузка вводного ' + fmt(load * 100, 0) + NB + '%' : undefined} />
              <Tile label="Петля сети" val={fmt(c.zs, 2)} unit="Ом" sub={c.zs > 0 ? 'ток КЗ у щитка ' + fmt(230 / c.zs, 0) + NB + 'А' : undefined} />
              <Tile label="Место в щитке" val={String(a.modSum)} unit="мод." bar={a.size ? a.modSum / a.size : 0} sub={'корпус на ' + a.size + NB + 'мод.'} />
            </div>
          ) : <p className="ed-empty">Добавьте группы с приборами, и здесь появятся вводной автомат, кабель и ток.</p>}
          {notes.length > 0 && <div className="ed-msg">{(['bad', 'warn'] as const).map(k => <ul key={k} className={'notes' + (k === 'bad' ? ' bad' : '')}>{notes.filter(x => x.k === k).map(x => <li key={x.t}>{x.t}</li>)}</ul>)}</div>}
        </div>
        <Tabs scope="nc" label="Разделы параметров сети" cur={tab} onChange={v => setTab(v as NetTab)} items={[{ id: 'in', label: 'Ввод', dot: bad ? 'Проверьте значения' : undefined }, { id: 'panel', label: 'Щиток' }, { id: 'lines', label: 'Проводка групп' }]} />
        <TabPanel scope="nc" id="in" cur={tab}>
          <Row label="Объект" tour="object" tipLabel="О режиме частного дома" tip="Частный дом: ввод СИП от опоры, разделение PEN на вводе, повторное заземление, УЗИП тип 1+2 и уличные группы.">
            <Seg name="obj" label="Объект" value={c.house ? 'house' : 'flat'} items={[['flat', 'Квартира'], ['house', 'Дом']]} onChange={v => set('obj')(v === 'house' ? 'house' : '')} />
          </Row>
          {c.house && num('sip', 'Ввод СИП от опоры', 'Длина ввода СИП от опоры, м', p.cfg.sip ?? '', 5, 0, 500, 'Длина ответвления от опоры ВЛ до дома. По ней и току ввода подбирается сечение СИП-4 с потерей не больше 2 %.', 'О вводе СИП', 'м, от опоры до дома', 1)}
          {c.house && num('rz', 'Повторное заземление', 'Сопротивление повторного заземления, Ом', p.cfg.rz ?? '', 1, 0, 500, 'Замер сопротивления контура на вводе. Норма не больше 30 Ом. Пусто, пока замера нет.', 'О повторном заземлении', 'Ом, норма до 30', 0.5)}
          {seg('sup', 'supply', 'Питание', c.supply, [[1, '1 фаза'], [3, '3 фазы']], { note: three ? '400 В' : '230 В' })}
          {num('alloc', 'Выделенная мощность', 'Выделенная мощность, кВт', p.cfg.alloc, 1, 1, undefined, 'Из технических условий на ' + (c.house ? 'дом' : 'квартиру') + '. С ней сравнивается расчётная мощность.', 'О выделенной мощности', 'кВт, из технических условий', 0.5)}
          <PowerFitBlock p={p} dispatch={dispatch} />
          {num('ko', 'Коэффициент Ко', 'Коэффициент одновременности', p.cfg.ko, 0.05, 0.3, 1, 'Какая часть установленной мощности работает одновременно. Влияет на ввод (ток, автомат, кабель) и оценку утечки на УЗО. Автоматы групп не меняет.', 'О коэффициенте одновременности', 'одновременность приборов')}
          {pick('inCable', 'Кабель ввода', c.inCable, CABLES, c.house ? 'Марка кабеля от ВРУ или ящика учёта до щитка дома. Сечение подбирается расчётом.' : 'Марка кабеля от этажного щита до щитка квартиры. Сечение подбирается расчётом.', 'О кабеле ввода')}
          {num('zs', 'Петля фаза-нуль сети', 'Сопротивление петли фаза-нуль питающей сети, Ом', p.cfg.zs, 0.05, 0.05, 2, 'Сопротивление петли до щитка ' + whose + '. Значение по умолчанию ориентировочное: замерьте на вводе или уточните у энергоснабжающей организации. Нужно, чтобы проверить отключение короткого замыкания.', 'О петле фаза-нуль', 'Ом, лучше по замеру на вводе')}
          {num('feeder', 'Потеря до щитка', 'Потеря напряжения от ВРУ до щитка ' + whose + ', %', p.cfg.feeder, 0.1, 0, 3, 'Сколько напряжения теряется от ВРУ до щитка ' + whose + '. Вычитается из допуска групп: 3 % для освещения, 5 % для остального (СН 4.04.01-2019, п. 9.14).', 'О потере напряжения до щитка', '%, если не знаете, оставьте 0')}
          {c.house && <Go icon={<IconPlug />} title="Подключение к сети" note={steps > 0 ? 'пройдено шагов: ' + steps + ' из ' + GRID_STEPS.length : 'обращение в РЭС, ТУ, допуск: шаги и документы'} onClick={onGrid} />}
        </TabPanel>
        <TabPanel scope="nc" id="panel" cur={tab}>
          {check('vr', 'Реле контроля напряжения', c.vr, c.house ? 'отключит дом при скачке напряжения или обрыве нуля на линии' : 'отключит квартиру при скачке напряжения или обрыве нуля в подъезде')}
          {check('spd', c.house ? 'УЗИП тип 1+2' : 'УЗИП тип 2', c.spd, c.house ? 'от грозовых импульсов с воздушной линии и перенапряжений в сети' : 'от импульсных перенапряжений при грозе и переключениях в сети')}
          {seg('prot', 'prot', 'Защита групп', c.rcdMode ? 'rcd' : 'rcbo', [['rcd', 'УЗО'], ['rcbo', 'Дифавтомат']], { tipLabel: 'О защите групп', tip: 'УЗО на помещение: одно УЗО на помещение, за ним автоматы, у каждого УЗО своя шина N. Помещение указывается в карточке группы. Дифавтомат на группу: при утечке отключится только одна группа, но щиток получится шире. Во вкладке «Линия и аппарат» любой группе можно поставить другую защиту, так УЗО и дифавтоматы стоят в одном щитке.', note: c.rcdMode ? 'одно УЗО на помещение' : 'свой на каждую группу' })}
          {seg('afdd', 'afdd', 'УЗДП от искрения', c.afdd, [['off', 'Нет'], ['sock', 'Розетки'], ['all', 'Все']], { tipLabel: 'Об УЗДП', tip: 'Отключает линию при искрении в плохом контакте или повреждённом кабеле, которое автомат и УЗО не видят. Нормы РБ для квартир его не требуют: ставится по желанию, чаще на розетки спален и детских. Только для однофазных групп.', note: 'по желанию, нормы не требуют' })}
          {check('haveBox', 'Корпус щитка уже стоит', c.haveBox, 'не войдёт в спецификацию и смету, размер проверяется по числу модулей')}
          {check('haveIn', 'Вводной автомат уже стоит', c.haveIn, 'не войдёт в спецификацию и смету, номинал по расчёту на схеме и в отчёте')}
        </TabPanel>
        <TabPanel scope="nc" id="lines" cur={tab}>
          {seg('met', 'method', 'Прокладка кабеля', c.method, [['wall', 'Скрытая'], ['open', 'Открытая']], { tipLabel: 'О прокладке', tip: 'Скрытая: кабель в трубе в стене или кладке (способы 2 и 5A, табл. 52Н ГОСТ 30331.15). Открытая: в коробе или по поверхности (способы 4A и 11).', note: 'меняет допустимый ток кабеля' })}
          {pick('grpCable', 'Кабель групп', c.grpCable, CABLES, 'Марка кабеля от щитка до приборов. Попадает в схему, спецификацию, смету и закупку.', 'О кабеле групп')}
          {seg('mins', 'minS', 'Наименьшее сечение', c.safe ? 'safe' : 'norm', [['safe', 'С запасом'], ['norm', 'По норме']], { tipLabel: 'О наименьшем сечении', tip: 'Меньше этого сечения расчёт не возьмёт. По норме: от 1,5 мм² (ГОСТ 30331.15-2001, табл. 52J). С запасом: розетки и мощные приборы от 2,5 мм².', note: c.safe ? 'розетки от 2,5 мм²' : 'от 1,5 мм²' })}
          {pick('box', 'Распределительные коробки', c.boxAuto ? 'auto' : c.box, [['auto', 'По прокладке'], ['brick', 'Бетон, кирпич'], ['gkl', 'Гипсокартон'], ['surface', 'Накладные IP54']], 'Для скрытой проводки в бетон и кирпич берут коробки под штукатурку, в гипсокартон с прижимными лапками, для открытой проводки и мокрых зон накладные IP54.', 'О коробках', c.boxAuto ? 'подобрано: ' + BOX_NAME[c.box] : undefined)}
          {num('margin', 'Запас по автомату', 'Запас по номиналу группового автомата', p.cfg.margin ?? 1, 0.05, 1, 1.5, 'Во сколько раз номинал автомата больше тока группы. В плотном щитке автоматы греют друг друга и отключаются раньше номинала, обычно берут 1,1–1,25.', 'О запасе по автомату', '1 значит без запаса')}
          {num('k', 'Поправка на группировку', 'Поправка на группировку кабелей', p.cfg.k, 0.05, 0.5, 1, 'Если в одной штробе или лотке идут несколько кабелей, они хуже остывают, и допустимый ток кабеля снижается на этот коэффициент.', 'О поправке на группировку', '1, если кабель проложен отдельно')}
          <Go icon={<IconWire />} title="Старая проводка" note={oldLabel || 'алюминий, нет PE, старый щиток: что оставить и что заменить'} onClick={onOld} />
        </TabPanel>
      </div>
    </section>
  );
}
