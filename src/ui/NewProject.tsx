import type { JSX } from 'react';
import { useId, useState } from 'react';
import type { TplKey } from '../core/templates';
import { startContent, startName, startTemplates, typical } from '../core/templates';
import { CLIMITS, koDefault } from '../core/norms';
import { cfgErr } from '../core/limits';
import { StepField } from './fields';
import { fs, plural, pn, round2 } from '../core/format';
import type { Action } from '../store/reducer';
import { useLib } from '../store/LibContext';
import { newProjectDefaults } from '../core/profile';
import { localDay } from '../core/acts';
import { applyDefs } from '../core/projdefs';
import { Seg, Sheet } from './common';
import { Button, Field } from './kit';
import { IconList, IconPlan } from './Icons';
import { toastOk } from './toast';
import { track } from './stats';
import { PART_ENABLED } from '../core/flags';
import { partTitle, startPart } from '../core/partedit';
import { partCfg } from '../core/partcheck';
import { START, StartForm, startOf, startPhotos } from './part/StartForm';
import type { StartValue } from './part/StartForm';
import '../styles/newproject.css';
import '../styles/formrow.css';

export type NewWay = 'plan' | 'hand';

const DEFAULT_TPL = (house: boolean): TplKey => (house ? 'house' : 'k2');

export function NewProjectSheet({
  open, onClose, count, dispatch, onPlan, house: forHouse = false
}: {
  open: boolean;
  onClose: () => void;
  count: number;
  dispatch: (a: Action) => void;
  onPlan: (gas: boolean) => void;
  house?: boolean;
}) {
  const { lib } = useLib();
  const uid = useId();
  const [way, setWay] = useState<NewWay>('plan');
  const [some, setSome] = useState(false);
  const [start, setStart] = useState<StartValue>(START);
  const [house, setHouse] = useState(forHouse);
  const [ko, setKo] = useState<string | null>(null);
  const [elec, setElec] = useState(true);
  const [tpl, setTpl] = useState<string>(DEFAULT_TPL(forHouse));
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [client, setClient] = useState('');
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setWay('plan');
      setSome(false);
      setStart(START);
      setHouse(forHouse);
      setKo(null);
      setElec(true);
      setTpl(DEFAULT_TPL(forHouse));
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
  const koDef = koDefault(house);
  const koVal = ko ?? fs(koDef);
  const koErr = cfgErr('ko', koVal);
  const koOwn = way === 'hand' && !!mine;
  const setKoStep = (d: number) => setKo(fs(Math.min(CLIMITS.ko[1], Math.max(CLIMITS.ko[0], round2(pn(koVal, koDef) + d)))));
  const createPart = () => {
    track('new_project', { way: 'part', object: 'flat' });
    const at = startOf(start);
    const made = startPart(at);
    const title = partTitle({ ...at, address: start.address });
    dispatch({ t: 'addProject', content: { sample: false, cfg: partCfg(made), lines: [] }, part: made, photos: startPhotos(start), name: title, address: start.address.trim(), ...newProjectDefaults(lib.brand, localDay(Date.now())) });
    dispatch({ t: 'market', market: { ref: true } });
    onClose();
    toastOk('Создан проект: ' + title);
  };
  const create = () => {
    track('new_project', { way, object: house ? 'house' : 'flat' });
    const meta = { address: address.trim(), client: client.trim(), ...newProjectDefaults(lib.brand, localDay(Date.now())) };
    if (way === 'hand' && mine) {
      dispatch({ t: 'addProject', content: { sample: false, cfg: mine.cfg, lines: mine.lines.map(typical), floor: mine.floor, weak: mine.weak }, name: fallback, ...meta });
      onClose();
      toastOk('Создан проект: ' + fallback);
      return;
    }
    const base = startContent({ house, tpl: key, elec });
    dispatch({ t: 'addProject', content: { ...base, cfg: { ...applyDefs(base.cfg, lib.defs), ko: koErr ? koDef : pn(koVal, koDef) } }, name: fallback, ...meta });
    if (way === 'plan') {
      onPlan(!elec);
      return;
    }
    onClose();
    toastOk('Создан проект: ' + fallback);
  };
  const where = house ? 'дома' : 'квартиры';
  const ways: { id: NewWay; title: string; sub: string; icon: JSX.Element; badge?: string }[] = [
    { id: 'plan', title: 'По фото или описанию', sub: 'Фото планировки или пара слов о квартире: помещения и группы соберутся сами', icon: <IconPlan />, badge: 'Быстрее' },
    { id: 'hand', title: 'Вручную', sub: 'Типовые группы по числу комнат или пустой проект', icon: <IconList /> }
  ];
  const tpls = startTemplates(house);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Новый проект"
      kind="dialog"
      footer={some ? <Button variant="primary" className="pw-wide" onClick={createPart}>Собрать черновик</Button> : (
        <>
          <span className="foot-st">{way === 'plan' ? 'Дальше: фото или описание' : 'Группы можно поправить после создания'}</span>
          <Button variant="primary" onClick={create}>{way === 'plan' ? 'Далее' : 'Создать проект'}</Button>
        </>
      )}
    >
      {PART_ENABLED && <div className="np-kind"><Seg<string> name={uid + 'kind'} label="Вид работ" value={some ? 'part' : 'full'} items={[['full', 'С нуля'], ['part', 'Частичные работы']]} onChange={v => setSome(v === 'part')} /></div>}
      {some ? <StartForm v={start} onChange={setStart} /> : (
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
        {!koOwn && (
          <StepField
            className="np-ko"
            label="Одновременность, Ко"
            aria="Коэффициент одновременности"
            tipLabel="О коэффициенте одновременности"
            tip="Какая часть установленной мощности работает одновременно. От Ко зависят расчётная мощность, вводной автомат и кабель ввода. В нормах РБ числа нет, поэтому его выбираете вы. Потом меняется в «Параметрах сети»."
            value={koVal}
            d={0.05}
            min={0.3}
            max={1}
            step={0.05}
            err={koErr}
            onChange={setKo}
            onStep={setKoStep}
            note={'По умолчанию для ' + where + ' ' + fs(koDef) + ', принято по практике'}
          />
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
      )}
    </Sheet>
  );
}
