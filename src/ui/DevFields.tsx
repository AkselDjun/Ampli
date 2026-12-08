import type { Calc, DevSet, Line, LineResult, Uzo, UzoSet } from '../core/types';
import type { Action } from '../store/reducer';
import { BRAND_MAX, CURVES, ICU, RCD_TYPES, polesFor } from '../core/devset';
import { calcLine } from '../core/calc';
import { RCD_STD, STD } from '../core/norms';
import { fs } from '../core/format';
import { Disclosure, PickRow as Pick } from './fields';
import { Button } from './kit';
import '../styles/devset.css';

function Brand({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="f set-row">
      <label className="lbl" htmlFor={id}>Производитель</label>
      <input id={id} type="text" maxLength={BRAND_MAX} placeholder="ABB, IEK…" value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

const icuTxt = (x: number): string => fs(x) + ' кА';

export function devSum(r: LineResult, d: DevSet | undefined, u: Uzo | null): string {
  const own = d && Object.keys(d).length > 0;
  const main = r.poles + ' ' + r.curve + r.In + (r.icu !== null ? ', ' + icuTxt(r.icu) : '') + (r.rcbo ? ', тип ' + r.rcdT : '');
  return main + (u ? ' · УЗО ' + u.In + ' А, тип ' + u.rt + (u.sel ? ' S' : '') : '') + (own ? ' · задано вами' : '');
}

export function DevFields({ l, r, a, dispatch }: { l: Line; r: LineResult; a: Calc; dispatch: (x: Action) => void }) {
  const d = l.dev ?? {};
  const base = calcLine({ ...l, dev: undefined }, a.c);
  const u = r.uzo !== null ? a.uzos[r.uzo] : null;
  const us: UzoSet = u && a.c.uzoSet && Object.prototype.hasOwnProperty.call(a.c.uzoSet, u.zone) ? a.c.uzoSet[u.zone] : {};
  const set = (field: keyof DevSet) => (v: string) => dispatch({ t: 'lineDev', id: l.id, field, value: v === '' ? null : (field === 'In' || field === 'icu' ? Number(v) : v) });
  const setU = (field: keyof UzoSet) => (v: string) => u && dispatch({ t: 'uzoDev', zone: u.zone, field, value: v === '' ? null : (field === 'In' ? Number(v) : field === 'sel' ? v === 'S' : v) });
  const own = Object.keys(d).length > 0;
  const ownU = Object.keys(us).length > 0;
  const id = (k: string) => 'dv-' + k + '-' + l.id;
  const reset = () => (Object.keys(d) as (keyof DevSet)[]).forEach(k => dispatch({ t: 'lineDev', id: l.id, field: k, value: null }));
  const resetU = () => u && (Object.keys(us) as (keyof UzoSet)[]).forEach(k => dispatch({ t: 'uzoDev', zone: u.zone, field: k, value: null }));
  return (
    <Disclosure className="dv" title="Аппарат" summary={r.In ? devSum(r, d, u) : ''}>
        <p className="muted dv-note">«Авто» подобрано по ТКП 339-2022. Заданное вами проверяется по нормам.</p>
        <fieldset className="dv-set">
          <legend>{r.rcbo ? 'Дифавтомат группы' : 'Автомат группы'}{own && <span className="basis user">Задано вами</span>}</legend>
          <div className="dv-grid set-list">
            <Pick id={id('curve')} label="Кривая" value={d.curve ?? ''} auto={base.curve} items={CURVES.map(c => [c, c])} onChange={set('curve')} />
            <Pick id={id('in')} label="Номинал" value={d.In ? String(d.In) : ''} auto={base.In ? base.In + ' А' : '—'} items={STD.map(x => [String(x), x + ' А'])} onChange={set('In')} />
            <Pick id={id('poles')} label="Полюса" value={d.poles && polesFor(r.three, r.rcbo).includes(d.poles) ? d.poles : ''} auto={base.poles} items={polesFor(r.three, r.rcbo).map(p => [p, p])} onChange={set('poles')} />
            <Pick id={id('icu')} label="Отключающая способность" value={d.icu ? String(d.icu) : ''} auto="не указана" items={ICU.map(x => [String(x), icuTxt(x)])} onChange={set('icu')} />
            {r.rcbo && <Pick id={id('rt')} label="Тип по току утечки" value={d.rt ?? ''} auto={base.rcdT} items={RCD_TYPES.map(t => [t, t])} onChange={set('rt')} />}
            <Brand id={id('brand')} value={d.brand ?? ''} onChange={set('brand')} />
          </div>
          {own && <Button size="sm" onClick={reset}>Вернуть подобранные</Button>}
        </fieldset>
        {u && (
          <fieldset className="dv-set">
            <legend>{'УЗО помещения «' + u.zone + '»'}{ownU && <span className="basis user">Задано вами</span>}<small className="muted">для всех групп помещения</small></legend>
            <div className="dv-grid set-list">
              <Pick id={id('urt')} label="Тип по току утечки" value={us.rt ?? ''} auto={u.typeA ? 'A' : 'AC'} items={RCD_TYPES.map(t => [t, t])} onChange={setU('rt')} />
              <Pick id={id('usel')} label="Отключение" value={us.sel ? 'S' : ''} auto="общий тип" items={[['S', 'Селективное S']]} onChange={setU('sel')} />
              <Pick id={id('uin')} label="Номинал" value={us.In ? String(us.In) : ''} auto={ownU && us.In ? 'по нагрузке' : u.In + ' А'} items={RCD_STD.map(x => [String(x), x + ' А'])} onChange={setU('In')} />
              <Brand id={id('ubrand')} value={us.brand ?? ''} onChange={setU('brand')} />
            </div>
            {ownU && <Button size="sm" onClick={resetU}>Вернуть подобранные</Button>}
          </fieldset>
        )}
    </Disclosure>
  );
}
