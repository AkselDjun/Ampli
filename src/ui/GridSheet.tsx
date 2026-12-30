import { useId } from 'react';
import type { Calc, Project } from '../core/types';
import type { GridText } from '../core/grid';
import { GRID_CATS, GRID_CAT_DEF, GRID_TEXT_MAX, gridLoad, gridSteps } from '../core/grid';
import { DATE_MAX, DATE_MIN } from '../core/limits';
import { fmt, fs, pn } from '../core/format';
import type { Action } from '../store/reducer';
import { DoneFoot, Seg, Sheet } from './common';
import { SecTitle } from './fields';
import type { PrintMode } from './WorkSheet';
import { Button, Meter } from './kit';
import { Facts } from './Facts';
import '../styles/report.css';
import '../styles/service.css';

export const GRID_PACK: PrintMode[] = ['gegn', 'a3', 'proto'];

export function GridSheet({ open, onClose, p, a, dispatch, onPrint, onNet }: { open: boolean; onClose: () => void; p: Project; a: Calc; dispatch: (x: Action) => void; onPrint: (m: PrintMode | PrintMode[]) => void; onNet: () => void }) {
  const uid = useId();
  const g = p.grid;
  const steps = gridSteps(p, a);
  const done = steps.filter(s => s.done).length;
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
    <Sheet open={open} onClose={onClose} title="Подключение к сети" kind="panel" sub={p.name || 'Без названия'} footer={<DoneFoot onDone={onClose} status={'Пройдено шагов: ' + done + ' из ' + steps.length} />} tip="Путь частного дома от обращения в РЭС до договора электроснабжения: что уже сделано, данные из технических условий и документы, которые Ampli печатает из расчёта.">
      <div className="gd">
        {!a.c.house && (
          <div className="gd-lead">
            <p>Подключение к сети оформляют для частного дома. Сейчас в проекте квартира.</p>
            <Button variant="tonal" size="sm" onClick={onNet}>Включить «Частный дом»</Button>
          </div>
        )}
        {a.c.house && <Meter done={done} total={steps.length} label={'Пройдено ' + done + ' из ' + steps.length} />}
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
        <SecTitle tipLabel="Откуда нагрузка" tip="Расчётная нагрузка берётся из расчёта щитка с коэффициентом одновременности, отопление и ГВС по водонагревателям, котлам, тёплому полу и конвекторам, пищеприготовление по плитам, варочным панелям и духовым шкафам.">Нагрузка для обращения</SecTitle>
        <Facts items={[
          ['Вид нагрузки', load.phases === 3 ? 'трёхфазная, 400 В' : 'однофазная, 230 В'],
          ['Расчётная нагрузка', fs(load.P) + ' кВт'],
          ['Из неё отопление и ГВС', load.heat ? fs(load.heat) + ' кВт' : 'нет'],
          ['Пищеприготовление', load.cook ? fs(load.cook) + ' кВт' : 'нет'],
          ['Установленная мощность', fs(load.inst) + ' кВт']
        ]} />
        {over && <p className="gd-lead">Расчётная нагрузка {fs(load.P)} кВт больше разрешённой по ТУ {fmt(tuKw, 1)} кВт: уменьшите нагрузку или запросите изменение ТУ.</p>}
        <SecTitle>Данные для документов</SecTitle>
        <div className="ow-form">
          {text('res', 'Куда обращение', { placeholder: 'например, Смолевичский РЭС' })}
          <div className="f">
            <span className="lbl" id={uid + 'cat'}>Категория надёжности</span>
            <Seg<string> name={uid + 'cat'} labelledBy={uid + 'cat'} value={g?.cat ?? GRID_CAT_DEF} items={GRID_CATS.map(x => [x, x] as [string, string])} onChange={v => dispatch({ t: 'grid', field: 'cat', value: v })} />
          </div>
          <div className="ow-nums">
            {text('tuNo', 'Номер ТУ')}
            <label className="f">
              <span className="lbl">Дата ТУ</span>
              <input type="date" min={DATE_MIN} max={DATE_MAX} value={g?.tuDate ?? ''} onChange={e => dispatch({ t: 'grid', field: 'tuDate', value: e.target.value })} />
            </label>
          </div>
          {text('tuKw', 'Разрешённая мощность по ТУ, кВт', { inputMode: 'decimal', placeholder: 'из ТУ' })}
        </div>
        <SecTitle tipLabel="Что печатается" tip="Обращение в РЭС с адресом, видом и расчётной нагрузкой. Комплект для надзора: исходные данные, перечень электроприёмников, нагрузки, заземление и уравнивание потенциалов, сверка с замерами, затем схема А3 и протокол замеров одним файлом.">Документы</SecTitle>
        <div className="gd-docs">
          <Button disabled={empty} onClick={() => onPrint('res')}>Печать обращения в РЭС</Button>
          <Button variant="primary" disabled={empty} onClick={() => onPrint(GRID_PACK)}>Печать комплекта для надзора</Button>
          {empty && <p className="gd-lead">Добавьте группы с приборами, чтобы напечатать документы.</p>}
        </div>
      </div>
    </Sheet>
  );
}
