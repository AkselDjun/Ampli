import '../styles/gridcard.css';
import { useId, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { GridText } from '../core/grid';
import { GRID_CATS, GRID_CAT_DEF, GRID_TEXT_MAX, gridLoad, gridSteps } from '../core/grid';
import { DATE_MAX, DATE_MIN } from '../core/limits';
import { fmt, fs, pn } from '../core/format';
import type { Action } from '../store/reducer';
import { Seg, TabPanel, Tabs } from './common';
import { CardTile, SideCard } from './SideCard';
import { IconPlug } from './Icons';
import type { PrintMode } from './WorkSheet';
import { Button } from './kit';

export const GRID_PACK: PrintMode[] = ['gegn', 'a3', 'proto'];

type GridTab = 'steps' | 'data';

export function GridCard({ p, a, dispatch, onClose, onPrint, onNet, back, backTo }: {
  p: Project;
  a: Calc;
  dispatch: (x: Action) => void;
  onClose: () => void;
  onPrint: (m: PrintMode | PrintMode[]) => void;
  onNet: () => void;
  back?: () => void;
  backTo?: string;
}) {
  const uid = useId();
  const [tab, setTab] = useState<GridTab>('steps');
  const g = p.grid;
  const steps = gridSteps(p, a);
  const done = steps.filter(s => s.done).length;
  const next = steps.find(s => !s.done);
  const load = gridLoad(a);
  const tuKw = g?.tuKw ? pn(g.tuKw, 0) : 0;
  const over = tuKw > 0 && load.P > tuKw;
  const empty = !a.rows.some(x => x.r.In);
  const text = (field: GridText, label: string, extra: Record<string, string | number> = {}) => (
    <label className="f">
      <span className="lbl">{label}</span>
      <input type="text" autoComplete="off" maxLength={GRID_TEXT_MAX[field]} value={g?.[field] ?? ''} onChange={e => dispatch({ t: 'grid', field, value: e.target.value })} {...extra} />
    </label>
  );
  return (
    <SideCard title="Подключение к сети" icon={<IconPlug />} sub={next ? 'Дальше: ' + next.title : 'Все шаги пройдены'} closeLabel="Закрыть подключение к сети" onClose={onClose} back={back} backTo={backTo} className="gdc">
      <div className="ed-top">
        <div className="ed-res">
          <CardTile main label="Расчётная нагрузка" val={fs(load.P)} unit="кВт" bar={tuKw ? load.P / tuKw : undefined} bad={over} sub={tuKw ? 'по ТУ ' + fmt(tuKw, 1) + '\u00a0кВт' : 'для обращения в РЭС'} />
          <CardTile main label="Пройдено шагов" val={String(done)} unit={'из ' + steps.length} bar={done / steps.length} calm />
          <CardTile label="Ввод" val={load.phases === 3 ? '3' : '1'} unit={load.phases === 3 ? 'фазы' : 'фаза'} sub={load.phases === 3 ? '400 В' : '230 В'} />
          <CardTile label="Отопление и ГВС" val={load.heat ? fs(load.heat) : 'нет'} unit={load.heat ? 'кВт' : undefined} sub="из расчётной" />
          <CardTile label="Плита и духовка" val={load.cook ? fs(load.cook) : 'нет'} unit={load.cook ? 'кВт' : undefined} sub="из расчётной" />
          <CardTile label="Все приборы" val={fs(load.inst)} unit="кВт" sub="установленная" />
        </div>
        {(over || !a.c.house) && (
          <div className="ed-msg">
            <ul className="notes">
              {!a.c.house && <li>Подключение к сети оформляют для частного дома. Сейчас в проекте квартира. <Button variant="tonal" size="sm" onClick={onNet}>Включить «Частный дом»</Button></li>}
              {over && <li>Расчётная нагрузка {fs(load.P)} кВт больше разрешённой по ТУ {fmt(tuKw, 1)} кВт: уменьшите нагрузку или запросите изменение ТУ.</li>}
            </ul>
          </div>
        )}
      </div>
      <Tabs scope="gd" label="Разделы подключения" cur={tab} onChange={x => setTab(x as GridTab)} items={[{ id: 'steps', label: 'Шаги', n: steps.length - done || undefined }, { id: 'data', label: 'Данные для документов' }]} />
      <TabPanel scope="gd" id="steps" cur={tab}>
        <ol className="gd-steps" aria-label="Шаги подключения">
          {steps.map(s => (
            <li key={s.id} className={s.done ? 'on' : undefined}>
              <label>
                <input type="checkbox" checked={s.done} disabled={s.auto} onChange={e => dispatch({ t: 'gridStep', id: s.id, on: e.target.checked })} />
                <span className="gd-t">
                  <b>{s.title}</b>
                  <small>{s.auto ? <span className="gd-auto">Отмечено по проекту. </span> : null}{s.hint}</small>
                </span>
              </label>
            </li>
          ))}
        </ol>
      </TabPanel>
      <TabPanel scope="gd" id="data" cur={tab}>
        <div className="gd-form">
          {text('res', 'Куда обращение', { placeholder: 'например, Смолевичский РЭС' })}
          <div className="f">
            <span className="lbl" id={uid + 'cat'}>Категория надёжности</span>
            <Seg<string> name={uid + 'cat'} labelledBy={uid + 'cat'} value={g?.cat ?? GRID_CAT_DEF} items={GRID_CATS.map(x => [x, x] as [string, string])} onChange={v => dispatch({ t: 'grid', field: 'cat', value: v })} />
          </div>
          {text('tuNo', 'Номер ТУ')}
          <label className="f">
            <span className="lbl">Дата ТУ</span>
            <input type="date" min={DATE_MIN} max={DATE_MAX} value={g?.tuDate ?? ''} onChange={e => dispatch({ t: 'grid', field: 'tuDate', value: e.target.value })} />
          </label>
          {text('tuKw', 'Разрешённая мощность по ТУ, кВт', { inputMode: 'decimal', placeholder: 'из ТУ' })}
        </div>
      </TabPanel>
      <div className="ow-foot gd-foot">
        {empty && <p className="muted">Добавьте группы с приборами, чтобы напечатать документы.</p>}
        <Button disabled={empty} onClick={() => onPrint('res')}>Печать обращения в РЭС</Button>
        <Button variant="tonal" disabled={empty} onClick={() => onPrint(GRID_PACK)}>Печать комплекта для надзора</Button>
      </div>
    </SideCard>
  );
}
