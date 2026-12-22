import { useDeferredValue, useEffect, useId, useRef, useState } from 'react';
import type { Line, LineResult, Project } from '../core/types';
import type { PlanCounts, PlanKey } from '../core/plan';
import type { PlanLabels } from '../core/planlabels';
import { readPlanScans } from '../core/planlabels';
import type { OcrJob } from './planOcr';
import { readPlanPhoto } from './planOcr';
import { OUTDOOR, PLAN_KEYS, PLAN_NOTE_MAX, PLAN_PHOTO_MAX, planCounts, planDraft, readPlanText } from '../core/plan';
import { calcAll, cfgN } from '../core/calc';
import { fmt, groupNo, plural } from '../core/format';
import { TYPES } from '../core/norms';
import type { Action } from '../store/reducer';
import { ArmButton, Sheet, Stepper } from './common';
import { Button, Field } from './kit';
import { IconClose, IconPlan } from './Icons';
import { toastBad, toastOk } from './toast';
import '../styles/plan.css';

type Step = 0 | 1;

const STEPS = ['Планировка', 'Черновик'];
const STOVE_RX = /варочн|плит|духов/i;
const PREVIEW_APPS = 3;

interface Photo {
  url: string;
  name: string;
  file: File;
}

type Scan =
  | { st: 'idle' }
  | { st: 'reading'; share: number }
  | { st: 'done'; got: PlanLabels }
  | { st: 'none' }
  | { st: 'fail' };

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
  open, onClose, p, dispatch, gas = false
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  dispatch: (a: Action) => void;
  gas?: boolean;
}) {
  const [step, setStep] = useState<Step>(0);
  const [text, setText] = useState('');
  const [touched, setTouched] = useState<Partial<PlanCounts>>({});
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [drag, setDrag] = useState(false);
  const [scan, setScan] = useState<Scan>({ st: 'idle' });
  const job = useRef<OcrJob | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  const file = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const uid = useId();
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStep(0);
      setText('');
      setTouched({});
      setPhoto(null);
      setScan({ st: 'idle' });
    }
  }
  useEffect(() => {
    if (open) return;
    job.current?.stop();
    job.current = null;
  }, [open]);
  useEffect(() => () => job.current?.stop(), []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => {
    const body = top.current?.closest('.sheet-body');
    if (open && body) body.scrollTop = 0;
  }, [step, open]);
  const c = cfgN(p.cfg);
  const house = c.house;
  const note = useDeferredValue(text);
  const hint = readPlanText(note);
  const got = scan.st === 'done' ? scan.got : null;
  const counts = planCounts(house, { counts: { ...hint.counts, ...got?.counts }, touched });
  const elec = !gas && !/газ/i.test(note) && (!p.lines.length || p.lines.some(l => l.apps.some(a => STOVE_RX.test(a.name))));
  const draft = step === 1 ? planDraft({ name: p.name, house, elec, supply: c.supply, alloc: c.alloc, counts, text: note, names: got?.names }) : null;
  const calc = draft ? calcAll(draft.content.lines, p.cfg) : null;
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
    setPhoto({ url: URL.createObjectURL(f), name: f.name, file: f });
    read(f);
  };
  const read = (f: File) => {
    job.current?.stop();
    setScan({ st: 'reading', share: 0 });
    const j = readPlanPhoto(f, share => { if (job.current === j) setScan({ st: 'reading', share }); });
    job.current = j;
    j.done.then(
      texts => {
        if (job.current !== j) return;
        job.current = null;
        const r = readPlanScans(texts);
        setScan(r.labels.length ? { st: 'done', got: r } : { st: 'none' });
      },
      () => {
        if (job.current !== j) return;
        job.current = null;
        setScan({ st: 'fail' });
      }
    );
  };
  const dropPhoto = () => {
    job.current?.stop();
    job.current = null;
    setPhoto(null);
    setScan({ st: 'idle' });
  };
  const lines = draft?.content.lines.length ?? 0;
  const apply = () => {
    if (!draft) return;
    dispatch({ t: 'planApply', lines: draft.content.lines, rooms: draft.rooms });
    onClose();
    toastOk('Группы собраны: ' + lines + ' ' + plural(lines, ['группа', 'группы', 'групп']));
  };
  const byZone = new Map<string, { l: Line; r: LineResult; i: number }[]>();
  calc?.rows.forEach((row, i) => {
    const z = row.l.zone || 'Без помещения';
    byZone.set(z, [...(byZone.get(z) ?? []), { ...row, i }]);
  });
  const zones = [...byZone.entries()];
  const had = p.lines.length;
  const footer = (
    <>
      <span className="foot-st">{step === 1 ? (had ? 'Заменит ' + had + ' ' + plural(had, ['группу', 'группы', 'групп']) + ' проекта' : lines + ' ' + plural(lines, ['группа', 'группы', 'групп']) + ' в черновике') : 'Шаг 1 из 2'}</span>
      {step > 0 && <Button variant="ghost" onClick={() => setStep(0)}>Назад</Button>}
      {step === 0 && <Button variant="primary" onClick={() => setStep(1)}>Собрать черновик</Button>}
      {step === 1 && (had
        ? <ArmButton variant="primary" label="Заменить группы" armedLabel={'Заменить ' + had + ' ' + plural(had, ['группу', 'группы', 'групп']) + '?'} disabled={!lines} onRun={apply} />
        : <Button variant="primary" disabled={!lines} onClick={apply}>Добавить группы</Button>)}
    </>
  );
  const bar = (
    <ol className="plan-steps" aria-label="Шаги">
      {STEPS.map((s, i) => (
        <li key={s} className={i === step ? 'on' : i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
          <button type="button" disabled={i > step} onClick={() => setStep(i as Step)}>
            <span className="plan-n" aria-hidden="true">{i + 1}</span>{s}
          </button>
        </li>
      ))}
    </ol>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Черновик по фото или описанию" sub={p.name || 'Без названия'} bar={bar} footer={footer} tip={'Приложите фото планировки или коротко опишите, что нужно, можно и то и другое. Помещения посчитаются по подписям на фото, группы соберутся по нормам, дальше их можно поправить вручную, как обычно.'}>
      <div ref={top} className="plan-top" />
      {step === 0 && (
        <div className="plan-grid">
          <section className="plan-photo" aria-labelledby={uid + 'ph'}>
            <h3 className="sec-t" id={uid + 'ph'}>Фото планировки</h3>
            {photo ? (
              <figure className="plan-pic">
                <img src={photo.url} alt={'Планировка ' + where + ': ' + photo.name} />
                <figcaption>
                  <span className="muted">{photo.name}</span>
                  <Button size="sm" onClick={() => file.current?.click()}>Заменить</Button>
                  <Button size="sm" variant="ghost" onClick={dropPhoto}><IconClose />Убрать</Button>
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
            {photo && scan.st !== 'idle' && (
              <div className={'plan-scan ' + scan.st} aria-live="polite">
                {scan.st === 'reading' && (
                  <>
                    <span className="plan-scan-t">Читаем подписи помещений…<span className="plan-pct" aria-hidden="true">{Math.round(scan.share * 100) + '\u202f%'}</span></span>
                    <progress className="plan-bar" max={1} value={scan.share} aria-label="Чтение подписей на фото" />
                    <small className="muted">В первый раз загрузится около 4 МБ, потом быстрее</small>
                  </>
                )}
                {scan.st === 'done' && (
                  <>
                    <span className="plan-scan-t">Нашли на фото</span>
                    <ul className="chips all">
                      {scan.got.labels.map(l => <li key={l.name} className="chip plan-chip">{l.name}{l.n > 1 ? ' × ' + l.n : ''}</li>)}
                    </ul>
                    <small className="muted">Помещения ниже заполнены по подписям. Проверьте их</small>
                  </>
                )}
                {scan.st === 'none' && <span className="plan-scan-t">Подписей помещений на фото не нашли. Укажите помещения ниже вручную</span>}
                {scan.st === 'fail' && (
                  <>
                    <span className="plan-scan-t">Не получилось прочитать фото. Укажите помещения ниже вручную или попробуйте ещё раз</span>
                    <Button size="sm" variant="quiet" onClick={() => read(photo.file)}>Прочитать ещё раз</Button>
                  </>
                )}
              </div>
            )}
            <small className="muted plan-ph-note">Подписи читаются на этом устройстве: фото никуда не отправляется и в проект не сохраняется.</small>
          </section>
          <section className="plan-what" aria-labelledby={uid + 'wh'}>
            <h3 className="sec-t" id={uid + 'wh'}>Что нужно</h3>
            <Field id={uid + 't'} label={'Коротко о ' + (house ? 'доме' : 'квартире') + ' и пожеланиях заказчика'} hint="Пишите как в мессенджере. Строки вида «Кухня: кофемашина 1450» тоже подойдут">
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
                const byPhoto = touched[k.key] === undefined && got?.counts[k.key] !== undefined;
                const auto = touched[k.key] === undefined && hint.counts[k.key] !== undefined;
                const sub = k.key === 'room' && counts.room > 1 ? 'гостиная, спальни' + (hint.child ? ', детская' : '') : k.sub;
                return (
                  <li key={k.key} className="plan-room">
                    <span className="plan-room-t">
                      <b>{k.title}</b>
                      {(sub || auto || byPhoto) && <small>{byPhoto ? 'по фото' : auto ? 'по описанию' : sub}</small>}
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
      {step === 1 && draft && calc && (
        <div className="plan-draft">
          <dl className="plan-sum">
            <div><dt>Помещений</dt><dd>{draft.rooms.length}</dd></div>
            <div><dt>Групп</dt><dd>{lines}</dd></div>
            <div><dt>Расчётная, кВт</dt><dd>{fmt(calc.P / 1000, 1)}</dd></div>
            <div><dt>Вводной</dt><dd>{calc.inIn ? 'C' + calc.inIn : '—'}</dd></div>
          </dl>
          <div className="plan-again">
            <span className="muted">Не то? Поправьте помещения или описание, черновик соберётся заново.</span>
            <Button size="sm" variant="quiet" onClick={() => setStep(0)}>Изменить</Button>
          </div>
          {calc.P / 1000 > c.alloc && (
            <p className="plan-warn" role="status">Расчётная мощность {fmt(calc.P / 1000, 1)} кВт больше выделенной {fmt(c.alloc, Number.isInteger(c.alloc) ? 0 : 1)} кВт. Откройте потом «Параметры сети»: там будет подсказка, как уложиться.</p>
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
