import { useId } from 'react';
import type { ReactNode } from 'react';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { cfgN } from '../core/calc';
import { cfgErr } from '../core/limits';
import { netChecks, netState } from '../core/checks';
import { NB, fmt, fs } from '../core/format';
import { BOX_NAME, IN_CABLE, STATUS } from '../core/norms';
import { GRID_STEPS, gridStarted, gridSteps } from '../core/grid';
import { Err, Seg, Stepper, TabPanel, Tabs } from './common';
import { IconChev, IconPlug, IconWire } from './Icons';
import { PowerFitBlock } from './PowerFit';
import { CardRow as Row, CardTile as Tile, SideCard } from './SideCard';

type CfgKey = keyof Project['cfg'];
type CfgNum = Extract<Action, { t: 'cfgStep' }>['field'];
export type NetTab = 'in' | 'panel' | 'lines';

const CABLES = Object.entries(IN_CABLE);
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
  p, a, dispatch, onClose, onOld, oldLabel, onGrid, back, backTo, still, tab, onTab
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
  tab: NetTab;
  onTab: (t: NetTab) => void;
}) {
  const id = useId();
  const c = cfgN(p.cfg);
  const three = c.supply === 3;
  const whose = c.house ? 'дома' : 'квартиры';
  const set = (field: CfgKey) => (value: string | number) => dispatch({ t: 'cfg', field, value });
  const seg = (name: string, field: CfgKey, label: string, value: string | number, items: [string | number, string][], note?: string) => (
    <Row label={label} note={note && <small>{note}</small>}>
      <Seg name={name} label={label} value={value} items={items} onChange={set(field)} />
    </Row>
  );
  const num = (field: CfgNum, label: string, aria: string, value: string | number, d: number, min: number, max: number | undefined, note: string, step = d) => {
    const err = cfgErr(field, value);
    const errId = id + field;
    return (
      <Row label={label} tour={field} note={err ? <Err e={err} id={errId} /> : <small>{note}</small>}>
        <Stepper value={value} d={d} min={min} max={max} step={step} label={aria} onChange={set(field)} onStep={x => dispatch({ t: 'cfgStep', field, d: x })} err={err} errId={errId} plain={d < 1} />
      </Row>
    );
  };
  const check = (field: CfgKey, label: string, on: boolean, note: string) => (
    <label className="nc-r nc-ck">
      <span className="nc-l"><span className="nc-t">{label}</span><small>{note}</small></span>
      <input type="checkbox" name={field} checked={on} onChange={e => set(field)(e.target.checked ? 'on' : '')} />
    </label>
  );
  const pick = (field: CfgKey, label: string, value: string, items: [string, string][], note: string) => (
    <Row label={label} note={<small>{note}</small>}>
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
    <SideCard
      title="Параметры сети"
      icon={<IconPlug />}
      sub={[c.house ? 'Частный дом' : 'Квартира', three ? '3 фазы' : '1 фаза', IN_CABLE[c.inCable]].join(', ')}
      pill={a.P > 0 && <span className={'pill ' + st}>{STATUS[st]}</span>}
      closeLabel="Закрыть параметры сети"
      onClose={onClose}
      back={back}
      backTo={backTo}
      still={still}
      view="network"
    >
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
      <Tabs scope="nc" label="Разделы параметров сети" cur={tab} onChange={v => onTab(v as NetTab)} items={[{ id: 'in', label: 'Ввод', dot: bad ? 'Проверьте значения' : undefined }, { id: 'panel', label: 'Щиток' }, { id: 'lines', label: 'Проводка групп' }]} />
      <TabPanel scope="nc" id="in" cur={tab}>
        <Row label="Объект" tour="object" note={<small>{c.house ? 'ввод от опоры, повторное заземление, УЗИП тип 1+2' : 'для частного дома добавятся ввод от опоры и заземление'}</small>}>
          <Seg name="obj" label="Объект" value={c.house ? 'house' : 'flat'} items={[['flat', 'Квартира'], ['house', 'Дом']]} onChange={v => set('obj')(v === 'house' ? 'house' : '')} />
        </Row>
        {c.house && num('sip', 'Ввод СИП от опоры', 'Длина ввода СИП от опоры, м', p.cfg.sip ?? '', 5, 0, 500, 'м, сечение подберётся с потерей до 2 %', 1)}
        {c.house && num('rz', 'Повторное заземление', 'Сопротивление повторного заземления, Ом', p.cfg.rz ?? '', 1, 0, 500, 'Ом, норма до 30, пусто до замера', 0.5)}
        {seg('sup', 'supply', 'Питание', c.supply, [[1, '1 фаза'], [3, '3 фазы']], three ? '400 В' : '230 В')}
        {num('alloc', 'Выделенная мощность', 'Выделенная мощность, кВт', p.cfg.alloc, 1, 1, undefined, 'кВт, из технических условий', 0.5)}
        <PowerFitBlock p={p} dispatch={dispatch} />
        {num('ko', 'Коэффициент Ко', 'Коэффициент одновременности', p.cfg.ko, 0.05, 0.3, 1, 'какая часть приборов работает сразу; меняет ввод, а не автоматы групп')}
        {pick('inCable', 'Кабель ввода', c.inCable, CABLES, (c.house ? 'от ВРУ или ящика учёта до щитка' : 'от этажного щита до щитка квартиры') + ', сечение по расчёту')}
        {num('zs', 'Петля фаза-нуль сети', 'Сопротивление петли фаза-нуль питающей сети, Ом', p.cfg.zs, 0.05, 0.05, 2, 'Ом, от неё зависит отключение КЗ; лучше замерить на вводе')}
        {num('feeder', 'Потеря до щитка', 'Потеря напряжения от ВРУ до щитка ' + whose + ', %', p.cfg.feeder, 0.1, 0, 3, '%, вычитается из допуска групп; не знаете, оставьте 0')}
        {c.house && <Go icon={<IconPlug />} title="Подключение к сети" note={steps > 0 ? 'пройдено шагов: ' + steps + ' из ' + GRID_STEPS.length : 'обращение в РЭС, ТУ, допуск: шаги и документы'} onClick={onGrid} />}
      </TabPanel>
      <TabPanel scope="nc" id="panel" cur={tab}>
        {check('vr', 'Реле контроля напряжения', c.vr, c.house ? 'отключит дом при скачке напряжения или обрыве нуля на линии' : 'отключит квартиру при скачке напряжения или обрыве нуля в подъезде')}
        {check('spd', c.house ? 'УЗИП тип 1+2' : 'УЗИП тип 2', c.spd, c.house ? 'от грозовых импульсов с воздушной линии и перенапряжений в сети' : 'от импульсных перенапряжений при грозе и переключениях в сети')}
        {seg('prot', 'prot', 'Защита групп', c.rcdMode ? 'rcd' : 'rcbo', [['rcd', 'УЗО'], ['rcbo', 'Дифавтомат']], c.rcdMode ? 'одно УЗО на помещение, у группы можно поставить дифавтомат' : 'свой на каждую группу: при утечке отключится только она')}
        {seg('afdd', 'afdd', 'УЗДП от искрения', c.afdd, [['off', 'Нет'], ['sock', 'Розетки'], ['all', 'Все']], 'видит искрение в плохом контакте; по желанию, нормы не требуют')}
        {check('haveBox', 'Корпус щитка уже стоит', c.haveBox, 'не войдёт в спецификацию и смету, размер проверяется по числу модулей')}
        {check('haveIn', 'Вводной автомат уже стоит', c.haveIn, 'не войдёт в спецификацию и смету, номинал по расчёту на схеме и в отчёте')}
      </TabPanel>
      <TabPanel scope="nc" id="lines" cur={tab}>
        {seg('met', 'method', 'Прокладка кабеля', c.method, [['wall', 'Скрытая'], ['open', 'Открытая']], c.method === 'open' ? 'в коробе или по поверхности; меняет допустимый ток' : 'в трубе в стене или кладке; меняет допустимый ток')}
        {pick('grpCable', 'Кабель групп', c.grpCable, CABLES, 'марка для схемы, спецификации, сметы и закупки')}
        {seg('mins', 'minS', 'Наименьшее сечение', c.safe ? 'safe' : 'norm', [['safe', 'С запасом'], ['norm', 'По норме']], c.safe ? 'розетки и мощные приборы от 2,5 мм²' : 'от 1,5 мм², ГОСТ 30331.15-2001')}
        {pick('box', 'Распределительные коробки', c.boxAuto ? 'auto' : c.box, [['auto', 'По прокладке'], ['brick', 'Бетон, кирпич'], ['gkl', 'Гипсокартон'], ['surface', 'Накладные IP54']], c.boxAuto ? 'подобрано: ' + BOX_NAME[c.box] : 'для открытой проводки и мокрых зон берут накладные IP54')}
        {num('margin', 'Запас по автомату', 'Запас по номиналу группового автомата', p.cfg.margin ?? 1, 0.05, 1, 1.5, '1 без запаса, в плотном щитке обычно 1,1–1,25')}
        {num('k', 'Поправка на группировку', 'Поправка на группировку кабелей', p.cfg.k, 0.05, 0.5, 1, '1, если кабель проложен отдельно; меньше, если кабели рядом')}
        <Go icon={<IconWire />} title="Старая проводка" note={oldLabel || 'алюминий, нет PE, старый щиток: что оставить и что заменить'} onClick={onOld} />
      </TabPanel>
    </SideCard>
  );
}
