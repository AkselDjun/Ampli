import type { JSX } from 'react';
import { useId, useState } from 'react';
import type { TplKey } from '../core/templates';
import { startContent, startName, startTemplates } from '../core/templates';
import { plural } from '../core/format';
import type { Action } from '../store/reducer';
import { useLib } from '../store/LibContext';
import { newProjectDefaults } from '../core/profile';
import { localDay } from '../core/acts';
import { applyDefs } from '../core/projdefs';
import { Seg, Sheet } from './common';
import { Button, Field } from './kit';
import { IconList, IconPlan } from './Icons';
import { toastOk } from './toast';
import '../styles/newproject.css';

export type NewWay = 'plan' | 'hand';

const DEFAULT_TPL = (house: boolean): TplKey => (house ? 'house' : 'k2');

export function NewProjectSheet({
  open, onClose, count, dispatch, onPlan
}: {
  open: boolean;
  onClose: () => void;
  count: number;
  dispatch: (a: Action) => void;
  onPlan: (gas: boolean) => void;
}) {
  const { lib } = useLib();
  const uid = useId();
  const [way, setWay] = useState<NewWay>('plan');
  const [house, setHouse] = useState(false);
  const [elec, setElec] = useState(true);
  const [tpl, setTpl] = useState<string>(DEFAULT_TPL(false));
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [client, setClient] = useState('');
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setWay('plan');
      setHouse(false);
      setElec(true);
      setTpl(DEFAULT_TPL(false));
      setName('');
      setAddress('');
      setClient('');
    }
  }
  const mine = lib.templates.find(t => 'my:' + t.id === tpl);
  const key: TplKey = way === 'plan' || tpl.startsWith('my:') ? 'blank' : (tpl as TplKey);
  const fallback = mine && way === 'hand' && !name.trim() && !address.trim() ? mine.name : startName({ name, address, house, tpl: key, n: count });
  const setObj = (h: boolean) => {
    setHouse(h);
    if (!tpl.startsWith('my:')) setTpl(DEFAULT_TPL(h));
  };
  const create = () => {
    const meta = { address: address.trim(), client: client.trim(), ...newProjectDefaults(lib.brand, localDay(Date.now())) };
    if (way === 'hand' && mine) {
      dispatch({ t: 'addProject', content: { sample: false, cfg: mine.cfg, lines: mine.lines, floor: mine.floor, weak: mine.weak }, name: fallback, ...meta });
      onClose();
      toastOk('Создан проект: ' + fallback);
      return;
    }
    const base = startContent({ house, tpl: key, elec });
    dispatch({ t: 'addProject', content: { ...base, cfg: applyDefs(base.cfg, lib.defs) }, name: fallback, ...meta });
    if (way === 'plan') {
      onPlan(!elec);
      return;
    }
    onClose();
    toastOk('Создан проект: ' + fallback);
  };
  const where = house ? 'дома' : 'квартиры';
  const ways: { id: NewWay; title: string; sub: string; icon: JSX.Element; badge?: string }[] = [
    { id: 'plan', title: 'По планировке', sub: 'Фото планировки и пара слов о пожеланиях: помещения и группы соберутся сами', icon: <IconPlan />, badge: 'Быстрее' },
    { id: 'hand', title: 'Вручную', sub: 'Типовые группы по числу комнат или пустой проект', icon: <IconList /> }
  ];
  const tpls = startTemplates(house);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Новый проект"
      kind="dialog"
      footer={
        <>
          <span className="foot-st">{way === 'plan' ? 'Следующий шаг: фото планировки' : 'Группы можно поправить после создания'}</span>
          <Button variant="primary" onClick={create}>{way === 'plan' ? 'Создать и добавить фото' : 'Создать проект'}</Button>
        </>
      }
    >
      <div className="np">
        <fieldset className="np-ways">
          <legend className="sec-t">Как заполнить группы</legend>
          {ways.map(w => (
            <label key={w.id} className="np-way">
              <input type="radio" name={uid + 'way'} value={w.id} checked={way === w.id} onChange={() => setWay(w.id)} />
              <span className="np-ic" aria-hidden="true">{w.icon}</span>
              <span className="np-way-t">
                <b>{w.title}{w.badge && <span className="np-badge">{w.badge}</span>}</b>
                <small>{w.sub}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="np-row">
          <div className="np-f">
            <span className="lbl" id={uid + 'obj'}>Объект</span>
            <Seg<string> name={uid + 'obj'} labelledBy={uid + 'obj'} value={house ? 'house' : 'flat'} items={[['flat', 'Квартира'], ['house', 'Частный дом']]} onChange={v => setObj(v === 'house')} />
          </div>
          <div className="np-f">
            <span className="lbl" id={uid + 'st'}>Плита</span>
            <Seg<string> name={uid + 'st'} labelledBy={uid + 'st'} value={elec ? 'elec' : 'gas'} items={[['elec', 'Электрическая'], ['gas', 'Газовая']]} onChange={v => setElec(v === 'elec')} />
          </div>
        </div>
        {way === 'hand' && (
          <fieldset className="np-tpls">
            <legend className="lbl">С чего начать</legend>
            <div className="tpl-grid">
              {tpls.map(t => (
                <label key={t.key} className="tpl-b np-tpl">
                  <input type="radio" name={uid + 'tpl'} value={t.key} checked={tpl === t.key} onChange={() => setTpl(t.key)} />
                  <b>{t.title}</b>
                  <span>{t.sub}</span>
                </label>
              ))}
              {lib.templates.map(t => (
                <label key={t.id} className="tpl-b np-tpl">
                  <input type="radio" name={uid + 'tpl'} value={'my:' + t.id} checked={tpl === 'my:' + t.id} onChange={() => setTpl('my:' + t.id)} />
                  <b>{t.name}</b>
                  <span>Мой шаблон · {t.lines.length} {plural(t.lines.length, ['группа', 'группы', 'групп'])}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="np-meta">
          <h3 className="sec-t">О проекте</h3>
          <div className="meta-grid">
            <Field id={uid + 'n'} label="Название" wide><input id={uid + 'n'} type="text" autoComplete="off" maxLength={80} placeholder={fallback} value={name} onChange={e => setName(e.target.value)} /></Field>
            <Field id={uid + 'a'} label={'Адрес ' + where} wide><input id={uid + 'a'} type="text" autoComplete="off" maxLength={120} value={address} onChange={e => setAddress(e.target.value)} /></Field>
            <Field id={uid + 'c'} label="Заказчик" wide><input id={uid + 'c'} type="text" autoComplete="off" maxLength={80} value={client} onChange={e => setClient(e.target.value)} /></Field>
          </div>
          <small className="muted np-note">Печатаются в смете, актах и паспорте. Можно заполнить потом в «Проектах»</small>
        </div>
      </div>
    </Sheet>
  );
}
