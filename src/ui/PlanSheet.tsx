import { useDeferredValue, useEffect, useId, useRef, useState } from 'react';
import type { Line, LineResult } from '../core/types';
import type { PlanCounts, PlanKey } from '../core/plan';
import { OUTDOOR, PLAN_KEYS, PLAN_NOTE_MAX, PLAN_PHOTO_MAX, planCounts, planDraft, readPlanText } from '../core/plan';
import { calcAll } from '../core/calc';
import { fmt, groupNo, plural } from '../core/format';
import { TYPES } from '../core/norms';
import type { Action } from '../store/reducer';
import { Sheet, Stepper } from './common';
import { Button, Field } from './kit';
import { ChoiceField, SecTitle, StepField } from './fields';
import { IconClose, IconPlan } from './Icons';
import { toastBad, toastOk } from './toast';
import '../styles/plan.css';

type Step = 0 | 1 | 2;

const STEPS = ['Объект', 'Планировка', 'Черновик'];
const PREVIEW_APPS = 3;
const NUM_RX = /^\d+(?:[.,]\d+)?$/;

interface Photo {
  url: string;
  name: string;
}

function DraftRow({ l, r, i }: { l: Line; r: LineResult; i: number }) {
  const apps = l.apps.map(a => a.name.replace(/^[^:]+: /, ''));
  const more = apps.length - PREVIEW_APPS;
  return (
    <li className="plan-row">
      <span className="no" data-t={l.type} aria-label={'Группа ' + groupNo(i) + ', ' + TYPES[l.type].short}>{groupNo(i)}</span>
      <span className="plan-row-t">
        <b>{l.name}</b>
        <small>{apps.slice(0, PREVIEW_APPS).join(', ') + (more > 0 ? ' и ещё ' + more : '')}</small>
      </span>
      <span className="plan-row-v">
        {r.In ? r.curve + r.In : '—'}<small>{r.S ? fmt(r.S, Number.isInteger(r.S) ? 0 : 1) + ' мм²' : ''}</small>
      </span>
    </li>
  );
}

export function PlanSheet({
  open, onClose, author, dispatch
}: {
  open: boolean;
  onClose: () => void;
  author: string;
  dispatch: (a: Action) => void;
}) {
  const [step, setStep] = useState<Step>(0);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [client, setClient] = useState('');
  const [by, setBy] = useState(author);
  const [house, setHouse] = useState(false);
  const [elec, setElec] = useState(true);
  const [supply, setSupply] = useState(1);
  const [alloc, setAlloc] = useState('15');
  const [text, setText] = useState('');
  const [touched, setTouched] = useState<Partial<PlanCounts>>({});
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [drag, setDrag] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  const file = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const uid = useId();
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStep(0);
      setName('');
      setAddress('');
      setClient('');
      setBy(author);
      setHouse(false);
      setElec(true);
      setSupply(1);
      setAlloc('15');
      setText('');
      setTouched({});
      setPhoto(null);
    }
  }
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => {
    const body = top.current?.closest('.sheet-body');
    if (open && body) body.scrollTop = 0;
  }, [step, open]);
  const note = useDeferredValue(text);
  const hint = readPlanText(note);
  const counts = planCounts(house, { counts: hint.counts, touched });
  const allocN = Number(alloc.replace(',', '.'));
  const allocOk = NUM_RX.test(alloc.trim()) && allocN >= 1 && allocN <= 500;
  const draft = step === 2 ? planDraft({ name, house, elec, supply, alloc: allocN, counts, text: note }) : null;
  const calc = draft ? calcAll(draft.content.lines, draft.content.cfg) : null;
  const title = name.trim() || (house ? 'Частный дом' : 'Квартира по планировке');
  const where = house ? 'дома' : 'квартиры';
  const setCount = (k: PlanKey, v: number) => {
    const d = PLAN_KEYS.find(x => x.key === k);
    if (!d || !Number.isFinite(v)) return;
    setTouched(t => ({ ...t, [k]: Math.min(d.max, Math.max(d.min, Math.round(v))) }));
  };
  const pickPhoto = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      toastBad('Это не изображение. Выберите фото или скриншот планировки');
      return;
    }
    if (f.size > PLAN_PHOTO_MAX) {
      toastBad('Фото больше 15 МБ. Выберите снимок поменьше');
      return;
    }
    setPhoto({ url: URL.createObjectURL(f), name: f.name });
  };
  const create = () => {
    if (!draft) return;
    dispatch({
      t: 'addProject',
      content: draft.content,
      name: title,
      extra: { address: address.trim(), client: client.trim(), author: by.trim(), rooms: draft.rooms }
    });
    onClose();
    const n = draft.content.lines.length;
    toastOk('Создан проект: ' + title + ', ' + n + ' ' + plural(n, ['группа', 'группы', 'групп']));
  };
  const byZone = new Map<string, { l: Line; r: LineResult; i: number }[]>();
  calc?.rows.forEach((row, i) => {
    const z = row.l.zone || 'Без помещения';
    byZone.set(z, [...(byZone.get(z) ?? []), { ...row, i }]);
  });
  const zones = [...byZone.entries()];
  const next = () => setStep(s => (s < 2 ? ((s + 1) as Step) : s));
  const back = () => setStep(s => (s > 0 ? ((s - 1) as Step) : s));
  const lines = draft?.content.lines.length ?? 0;
  const footer = (
    <>
      <span className="foot-st">{step === 2 ? lines + ' ' + plural(lines, ['группа', 'группы', 'групп']) + ' в черновике' : 'Шаг ' + (step + 1) + ' из 3'}</span>
      {step > 0 && <Button variant="ghost" onClick={back}>Назад</Button>}
      {step < 2
        ? <Button variant="primary" disabled={step === 0 && !allocOk} onClick={next}>{step === 0 ? 'Дальше: планировка' : 'Собрать черновик'}</Button>
        : <Button variant="primary" disabled={!lines} onClick={create}>Создать проект</Button>}
    </>
  );
  const bar = (
    <ol className="plan-steps" aria-label="Шаги">
      {STEPS.map((s, i) => (
        <li key={s} className={i === step ? 'on' : i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
          <button type="button" disabled={i > step || (i === 2 && !allocOk)} onClick={() => setStep(i as Step)}>
            <span className="plan-n" aria-hidden="true">{i + 1}</span>{s}
          </button>
        </li>
      ))}
    </ol>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Черновик по планировке" sub="Новый проект" bar={bar} footer={footer} tip="Заполните данные объекта, приложите фото планировки и коротко опишите, что нужно. Ampli соберёт помещения и группы по нормам, дальше их можно поправить как обычно.">
      <div ref={top} className="plan-top" />
      {step === 0 && (
        <div className="plan-form">
          <section className="plan-sec">
          <SecTitle>Объект</SecTitle>
          <div className="meta-grid">
            <Field id={uid + 'n'} label="Название" wide><input id={uid + 'n'} type="text" autoComplete="off" maxLength={80} placeholder={house ? 'Частный дом' : 'Квартира по планировке'} value={name} onChange={e => setName(e.target.value)} /></Field>
            <Field id={uid + 'a'} label="Объект, адрес" wide><input id={uid + 'a'} type="text" autoComplete="off" maxLength={120} value={address} onChange={e => setAddress(e.target.value)} /></Field>
            <Field id={uid + 'c'} label="Заказчик"><input id={uid + 'c'} type="text" autoComplete="off" maxLength={80} value={client} onChange={e => setClient(e.target.value)} /></Field>
            <Field id={uid + 'b'} label="Исполнитель"><input id={uid + 'b'} type="text" autoComplete="off" maxLength={80} value={by} onChange={e => setBy(e.target.value)} /></Field>
          </div>
          </section>
          <section className="plan-sec">
          <SecTitle>Сеть</SecTitle>
          <ChoiceField<string> name="plan-obj" label="Объект" value={house ? 'house' : 'flat'} items={[['flat', 'Квартира'], ['house', 'Частный дом']]} onChange={v => { const h = v === 'house'; setHouse(h); setSupply(h ? 3 : 1); setTouched({}); }} />
          <ChoiceField<string> name="plan-stove" label="Плита" value={elec ? 'elec' : 'gas'} items={[['elec', 'Электрическая'], ['gas', 'Газовая']]} onChange={v => setElec(v === 'elec')} />
          <ChoiceField<number> name="plan-sup" label="Питание" value={supply} items={[[1, '1 фаза · 230 В'], [3, '3 фазы · 400 В']]} onChange={setSupply} />
          <StepField
            label="Выделенная мощность, кВт"
            aria="Выделенная мощность, кВт"
            tipLabel="О выделенной мощности"
            tip={'Из технических условий на ' + (house ? 'дом' : 'квартиру') + '. Не знаете, оставьте 15 кВт и уточните позже в параметрах сети.'}
            value={alloc}
            d={1}
            min={1}
            max={500}
            step={0.5}
            onChange={setAlloc}
            onStep={d => setAlloc(String(Math.min(500, Math.max(1, (allocOk ? allocN : 15) + d))))}
            err={allocOk ? null : { msg: 'Введите число от 1 до 500', hard: true }}
          />
          </section>
        </div>
      )}
      {step === 1 && (
        <div className="plan-grid">
          <section className="plan-photo" aria-labelledby={uid + 'ph'}>
            <h3 className="sec-t" id={uid + 'ph'}>Фото планировки</h3>
            {photo ? (
              <figure className="plan-pic">
                <img src={photo.url} alt={'Планировка ' + where + ': ' + photo.name} />
                <figcaption>
                  <span className="muted">{photo.name}</span>
                  <Button size="sm" onClick={() => file.current?.click()}>Заменить</Button>
                  <Button size="sm" variant="ghost" onClick={() => setPhoto(null)}><IconClose />Убрать</Button>
                </figcaption>
              </figure>
            ) : (
              <button
                type="button"
                className={'plan-drop' + (drag ? ' over' : '')}
                onClick={() => file.current?.click()}
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={e => { e.preventDefault(); setDrag(false); pickPhoto(e.dataTransfer.files[0]); }}
              >
                <IconPlan />
                <b>Добавить фото планировки</b>
                <small>Снимок из техпаспорта, скриншот с сайта застройщика или фото чертежа</small>
              </button>
            )}
            <input ref={file} className="pj-file plan-file" type="file" accept="image/*" tabIndex={-1} aria-hidden="true" onChange={e => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            <small className="muted plan-ph-note">Фото помогает сверить помещения со списком. В проект и ссылки оно не сохраняется.</small>
          </section>
          <section className="plan-what" aria-labelledby={uid + 'wh'}>
            <h3 className="sec-t" id={uid + 'wh'}>Что нужно</h3>
            <Field id={uid + 't'} label="Коротко о квартире и пожеланиях заказчика" hint="Пишите как в мессенджере. Строки вида «Кухня: кофемашина 1450» тоже подойдут">
              <textarea id={uid + 't'} rows={4} maxLength={PLAN_NOTE_MAX} placeholder={house ? 'Два этажа, 4 комнаты, электрокотёл, бойлер, сауна, зарядка для электромобиля' : 'Трёшка, раздельный санузел, индукция и духовка, бойлер, тёплый пол в ванной, кондиционеры в спальнях'} value={text} onChange={e => setText(e.target.value)} />
            </Field>
            {hint.found.length > 0 && (
              <div className="plan-found" aria-live="polite">
                <span className="lbl">Найдено в описании</span>
                <ul className="chips all">
                  {hint.found.map(f => <li key={f.id} className="chip plan-chip">{f.name}{f.n > 1 ? ' × ' + f.n : ''}</li>)}
                </ul>
              </div>
            )}
            <h3 className="sec-t">Помещения на планировке</h3>
            <ul className="plan-rooms">
              {PLAN_KEYS.map(k => {
                const auto = touched[k.key] === undefined && hint.counts[k.key] !== undefined;
                const sub = k.key === 'room' && counts.room > 1 ? 'гостиная, спальни' + (hint.child ? ', детская' : '') : k.sub;
                return (
                  <li key={k.key} className="plan-room">
                    <span className="plan-room-t">
                      <b>{k.title}</b>
                      {(sub || auto) && <small>{auto ? 'по описанию' : sub}</small>}
                    </span>
                    <Stepper value={counts[k.key]} label={k.title + ', количество'} less={'Меньше: ' + k.title} more={'Больше: ' + k.title} d={1} min={k.min} max={k.max} step={1} onChange={v => setCount(k.key, Number(v))} onStep={d => setCount(k.key, counts[k.key] + d)} />
                  </li>
                );
              })}
              {house && (
                <li className="plan-room plan-room-fixed">
                  <span className="plan-room-t"><b>{OUTDOOR}</b><small>освещение двора и уличная розетка</small></span>
                  <span className="pill">добавим сами</span>
                </li>
              )}
            </ul>
          </section>
        </div>
      )}
      {step === 2 && draft && calc && (
        <div className="plan-draft">
          <dl className="plan-sum">
            <div><dt>Помещений</dt><dd>{draft.rooms.length}</dd></div>
            <div><dt>Групп</dt><dd>{lines}</dd></div>
            <div><dt>Расчётная, кВт</dt><dd>{fmt(calc.P / 1000, 1)}</dd></div>
            <div><dt>Вводной</dt><dd>{calc.inIn ? 'C' + calc.inIn : '—'}</dd></div>
          </dl>
          <div className="plan-again">
            <span className="muted">Не то? Поправьте помещения или описание, черновик соберётся заново.</span>
            <Button size="sm" onClick={() => setStep(1)}>Изменить</Button>
          </div>
          {calc.P / 1000 > allocN && (
            <p className="plan-warn" role="status">Расчётная мощность {fmt(calc.P / 1000, 1)} кВт больше выделенной {fmt(allocN, Number.isInteger(allocN) ? 0 : 1)} кВт. После создания откройте «Параметры сети»: там будет подсказка, как уложиться.</p>
          )}
          {draft.found.length > 0 && (
            <div className="plan-found">
              <span className="lbl">Учтено из описания</span>
              <ul className="plan-placed">
                {draft.found.map(f => <li key={f.name}><b>{f.name}</b><span className="muted">{f.rooms.join(', ')}</span></li>)}
              </ul>
            </div>
          )}
          {draft.skipped.length > 0 && <p className="muted plan-skip">Не разобрано: {draft.skipped.join('; ')}. Добавьте это вручную после создания проекта.</p>}
          {zones.map(([z, rows]) => (
            <section key={z} className="plan-zone" aria-label={z}>
              <h4 className="plan-zone-h">
                {z}
                {rows.some(x => x.l.wet) && <span className="pill">мокрая зона</span>}
                {rows.some(x => x.l.out) && <span className="pill">на улице</span>}
              </h4>
              <ul className="plan-rows">
                {rows.map(x => <DraftRow key={x.i} l={x.l} r={x.r} i={x.i} />)}
              </ul>
            </section>
          ))}
          <p className="muted plan-note">Черновик предварительный. Длины линий взяты типовые: 15 м для света и розеток, 10 м для силовых. Уточните их и приборы в карточках групп.</p>
        </div>
      )}
    </Sheet>
  );
}
