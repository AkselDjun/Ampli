import { useDeferredValue, useEffect, useId, useRef, useState } from 'react';
import type { Line, LineResult, Project } from '../core/types';
import type { PlanRoom } from '../core/plan';
import type { PhotoRoom } from '../core/planlabels';
import { enoughRooms, readPlanPage } from '../core/planlabels';
import type { OcrJob } from './planOcr';
import { readPlanPhoto } from './planOcr';
import { isPdf, pdfFail, pdfPages } from './planPdf';
import { isOnline, useBackOnline } from './online';
import type { PlanRow } from './PlanRooms';
import { PlanRooms } from './PlanRooms';
import { cooksOnGas, OUTDOOR, PLAN_NOTE_MAX, PLAN_PHOTOS, PLAN_PHOTO_MAX, planDraft, planRooms, readPlanText } from '../core/plan';
import { nid } from '../core/ids';
import { calcAll, cfgN } from '../core/calc';
import { fmt, groupNo, plural } from '../core/format';
import { TYPES } from '../core/norms';
import type { Action } from '../store/reducer';
import { ArmButton, Sheet } from './common';
import { Button, Field, IconButton } from './kit';
import { IconPlan, IconTrash } from './Icons';
import { toast, toastBack, toastBad, toastOk } from './toast';
import type { SitePlan } from '../core/planpoints';
import { CEIL_DEF } from '../core/planpoints';
import { keepFresh } from './floorplan/freshPlans';
import { levelName, planOf } from '../core/planedit';
import { imageFail, storePlanImage } from './floorplan/planImage';
import '../styles/plan.css';

type Step = 0 | 1;

const STEPS = ['Планировка', 'Черновик'];
const STOVE_RX = /варочн|плит|духов/i;
const PREVIEW_APPS = 3;

type Scan =
  | { st: 'wait' }
  | { st: 'reading'; share: number }
  | { st: 'done'; got: PhotoRoom[] }
  | { st: 'none' }
  | { st: 'net' }
  | { st: 'fail' };

interface Photo {
  id: string;
  url: string;
  name: string;
  file: File;
  scan: Scan;
}

const keyOf = (rooms: PlanRoom[]): string => rooms.map(r => r.name + ':' + (r.area ?? '')).join('|');

const countNames = (rooms: PhotoRoom[]): [string, number][] => {
  const n = new Map<string, number>();
  rooms.forEach(r => n.set(r.name, (n.get(r.name) ?? 0) + 1));
  return [...n.entries()];
};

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

function ScanBox({ scan, onAgain }: { scan: Scan; onAgain: () => void }) {
  const got = scan.st === 'done' ? scan.got : [];
  const named = got.filter(x => !x.guess);
  const blank = got.length - named.length;
  return (
    <div className={'plan-scan ' + scan.st} aria-live="polite">
      {scan.st === 'wait' && <span className="plan-scan-t">Ждёт очереди</span>}
      {scan.st === 'reading' && (
        <>
          <span className="plan-scan-t">Читаем подписи и площади…<span className="plan-pct" aria-hidden="true">{Math.round(scan.share * 100) + '\u202f%'}</span></span>
          <progress className="plan-bar" max={1} value={scan.share} aria-label="Чтение подписей на фото" />
          <small className="muted">В первый раз загрузится около 4 МБ, потом быстрее</small>
        </>
      )}
      {scan.st === 'done' && (
        <>
          <span className="plan-scan-t">Нашли на фото</span>
          {named.length > 0 && <ul className="chips all">
            {countNames(named).map(([name, n]) => <li key={name} className="chip plan-chip">{name}{n > 1 ? ' × ' + n : ''}</li>)}
          </ul>}
          {blank > 0 && <small className="muted">{named.length ? 'И ещё ' : ''}{blank} {plural(blank, ['помещение', 'помещения', 'помещений'])} без названия, только с площадью</small>}
        </>
      )}
      {scan.st === 'none' && <span className="plan-scan-t">Названий и площадей на фото не нашли. Соберите список помещений вручную</span>}
      {scan.st === 'net' && <span className="plan-scan-t">Нет интернета, а чтение подписей на это устройство ещё не загружено. Прочитаем фото, когда появится связь, а пока соберите список помещений вручную</span>}
      {scan.st === 'fail' && (
        <>
          <span className="plan-scan-t">Не получилось прочитать фото. Соберите список помещений вручную или попробуйте ещё раз</span>
          <Button size="sm" variant="quiet" onClick={onAgain}>Прочитать ещё раз</Button>
        </>
      )}
    </div>
  );
}

export function PlanSheet({
  open, onClose, p, dispatch, gas = false, onFloorPlan
}: {
  onFloorPlan?: () => void;
  open: boolean;
  onClose: () => void;
  p: Project;
  dispatch: (a: Action) => void;
  gas?: boolean;
}) {
  const [step, setStep] = useState<Step>(0);
  const [asked, setAsked] = useState(false);
  const [text, setText] = useState('');
  const [own, setOwn] = useState<{ rows: PlanRow[]; from: string } | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [pdf, setPdf] = useState(false);
  const [drag, setDrag] = useState(false);
  const [keep, setKeep] = useState(true);
  const [saving, setSaving] = useState(false);
  const job = useRef<{ id: string; job: OcrJob } | null>(null);
  const live = useRef<Photo[]>([]);
  const urls = useRef<Photo[]>([]);
  const turn = useRef(0);
  const swap = useRef<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  const file = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const uid = useId();
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStep(0);
      setText('');
      setOwn(null);
      setPhotos([]);
      setPdf(false);
      setKeep(true);
    }
  }
  useEffect(() => {
    urls.current.filter(x => !photos.some(y => y.url === x.url)).forEach(x => URL.revokeObjectURL(x.url));
    urls.current = photos;
  }, [photos]);
  useEffect(() => {
    if (open) return;
    turn.current++;
    live.current = [];
    job.current?.job.stop();
    job.current = null;
  }, [open]);
  useEffect(() => () => {
    turn.current++;
    job.current?.job.stop();
    urls.current.forEach(x => URL.revokeObjectURL(x.url));
  }, []);
  useEffect(() => {
    const body = top.current?.closest('.sheet-body');
    if (open && body) body.scrollTop = 0;
  }, [step, open]);
  const c = cfgN(p.cfg);
  const house = c.house;
  const note = useDeferredValue(text);
  const hint = readPlanText(note);
  const seen = photos.flatMap(x => (x.scan.st === 'done' ? x.scan.got : []));
  const auto = planRooms(house, hint, seen);
  const autoKey = keyOf(auto);
  const rows: PlanRow[] = own?.rows ?? auto.map((r, i) => ({ ...r, id: 'auto' + i }));
  const setRows = (next: PlanRow[]) => setOwn({ rows: next, from: own?.from ?? autoKey });
  const guessed = rows.some(r => r.from === 'area');
  const elec = !gas && !cooksOnGas(note) && (!p.lines.length || p.lines.some(l => l.apps.some(a => STOVE_RX.test(a.name))));
  const draft = step === 1 ? planDraft({ name: p.name, house, elec, supply: c.supply, alloc: c.alloc, rooms: rows, text: note }) : null;
  const calc = draft ? calcAll(draft.content.lines, p.cfg) : null;
  const where = house ? 'дома' : 'квартиры';
  const put = (list: Photo[]) => {
    live.current = list;
    setPhotos(list);
  };
  const setScan = (id: string, scan: Scan) => put(live.current.map(x => (x.id === id ? { ...x, scan } : x)));
  const next = () => {
    if (job.current) return;
    const ph = live.current.find(x => x.scan.st === 'wait');
    if (ph) read(ph);
  };
  const read = (ph: Photo) => {
    setScan(ph.id, { st: 'reading', share: 0 });
    const j = readPlanPhoto(ph.file, share => { if (job.current?.job === j) setScan(ph.id, { st: 'reading', share }); }, passes => enoughRooms(readPlanPage(passes, house)));
    job.current = { id: ph.id, job: j };
    const finish = (scan: Scan) => {
      if (job.current?.job !== j) return;
      job.current = null;
      setScan(ph.id, scan);
      next();
    };
    j.done.then(
      passes => {
        const got = readPlanPage(passes, house);
        finish(got.length ? { st: 'done', got } : { st: 'none' });
      },
      () => finish({ st: isOnline() ? 'fail' : 'net' })
    );
  };
  const again = (ph: Photo) => {
    setScan(ph.id, { st: 'wait' });
    next();
  };
  useBackOnline(() => {
    if (!live.current.some(x => x.scan.st === 'net')) return;
    put(live.current.map(x => (x.scan.st === 'net' ? { ...x, scan: { st: 'wait' } } : x)));
    next();
  });
  const pickPhotos = async (files: File[]) => {
    if (!files.length || pdf) return;
    const at = swap.current;
    swap.current = null;
    const mine = turn.current;
    const room = PLAN_PHOTOS - photos.length + (at ? 1 : 0);
    const add: File[] = [];
    let extra = 0;
    for (const f of files) {
      if (!isPdf(f) && !f.type.startsWith('image/')) {
        toastBad('Этот файл не открывается. Выберите фото, скриншот или PDF планировки');
        continue;
      }
      if (f.size > PLAN_PHOTO_MAX) {
        toastBad('Файл больше 15 МБ. Выберите поменьше');
        continue;
      }
      if (add.length >= room) {
        extra++;
        continue;
      }
      if (!isPdf(f)) {
        add.push(f);
        continue;
      }
      setPdf(true);
      try {
        const r = await pdfPages(f, room - add.length);
        add.push(...r.pages);
        extra += r.total - r.pages.length;
      } catch {
        const why = await pdfFail('планировки');
        if (mine === turn.current) toastBad(why);
      }
      if (mine !== turn.current) return;
      setPdf(false);
    }
    if (extra) toastBad('Помещается до ' + PLAN_PHOTOS + ' снимков. Остальные не добавлены');
    if (!add.length) return;
    const fresh = add.map((f): Photo => ({ id: nid(), url: URL.createObjectURL(f), name: f.name, file: f, scan: { st: 'wait' } }));
    if (at && job.current?.id === at) {
      job.current.job.stop();
      job.current = null;
    }
    put(at ? live.current.flatMap(x => (x.id === at ? fresh : [x])) : [...live.current, ...fresh]);
    next();
  };
  const dropPhoto = (id: string) => {
    if (job.current?.id === id) {
      job.current.job.stop();
      job.current = null;
    }
    const at = live.current.findIndex(x => x.id === id);
    const ph = live.current[at];
    put(live.current.filter(x => x.id !== id));
    next();
    if (!ph) return;
    const mine = turn.current;
    toastBack('Снимок удалён', () => {
      if (mine !== turn.current || live.current.length >= PLAN_PHOTOS || live.current.some(x => x.id === id)) return;
      put([...live.current.slice(0, at), { ...ph, url: URL.createObjectURL(ph.file), scan: ph.scan.st === 'done' ? ph.scan : { st: 'wait' } }, ...live.current.slice(at)]);
      next();
    });
  };
  const choose = (id: string | null) => {
    swap.current = id;
    file.current?.click();
  };
  const lines = draft?.content.lines.length ?? 0;
  const canKeep = photos.length > 0 && !p.plan;
  const asPlan = async (): Promise<SitePlan | undefined> => {
    let plan: SitePlan | undefined;
    for (const ph of photos) {
      const x = await storePlanImage(ph.file);
      keepFresh(x.img, ph.file);
      plan = planOf(plan, { ...x, id: nid(), name: levelName(plan, house), ceil: CEIL_DEF, panels: [], pts: [], boxes: [] });
    }
    return plan;
  };
  const apply = async () => {
    if (!draft || saving) return;
    let plan: SitePlan | undefined;
    if (canKeep && keep) {
      const mark = turn.current;
      setSaving(true);
      try {
        plan = await asPlan();
      } catch (e) {
        toastBad(imageFail(e));
      }
      setSaving(false);
      if (turn.current !== mark) return;
    }
    dispatch({ t: 'planApply', lines: draft.content.lines, rooms: draft.rooms });
    if (plan) dispatch({ t: 'sitePlan', plan, lens: {} });
    onClose();
    const done = 'Группы собраны: ' + lines + ' ' + plural(lines, ['группа', 'группы', 'групп']);
    if (had) toastBack(done, () => dispatch({ t: 'putBack', project: p }));
    else if (plan && onFloorPlan) toast(done, { tone: 'ok', label: 'Найти стены на плане', run: onFloorPlan });
    else toastOk(done);
  };
  const byZone = new Map<string, { l: Line; r: LineResult; i: number }[]>();
  calc?.rows.forEach((row, i) => {
    const z = row.l.zone || 'Без помещения';
    byZone.set(z, [...(byZone.get(z) ?? []), { ...row, i }]);
  });
  const zones = [...byZone.entries()];
  const had = p.lines.length;
  const lack = asked && step === 0 && !rows.length;
  const guide = () => {
    setAsked(true);
    document.getElementById(uid + 't')?.focus();
  };
  const footer = (
    <>
      <span className={'foot-st' + (lack ? ' bad' : '')} role={lack ? 'alert' : undefined}>{lack ? 'Добавьте фото, описание или помещение' : step === 1 ? (had ? 'Заменит ' + had + ' ' + plural(had, ['группу', 'группы', 'групп']) + ' проекта' : lines + ' ' + plural(lines, ['группа', 'группы', 'групп']) + ' в черновике') : 'Шаг 1 из 2'}</span>
      {step > 0 && <Button variant="ghost" onClick={() => setStep(0)}>Назад</Button>}
      {step === 0 && <Button variant="primary" onClick={() => { if (rows.length) setStep(1); else guide(); }}>Собрать черновик</Button>}
      {step === 1 && (had
        ? <ArmButton variant="primary" label="Заменить группы" armedLabel={'Заменить ' + had + ' ' + plural(had, ['группу', 'группы', 'групп']) + '?'} disabled={!lines || saving} onRun={() => void apply()} />
        : <Button variant="primary" disabled={!lines || saving} onClick={() => void apply()}>Добавить группы</Button>)}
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
    <Sheet open={open} onClose={onClose} title="Черновик по фото или описанию" sub={p.name || 'Без названия'} bar={bar} footer={footer} tip={'Приложите фото или PDF планировки или коротко опишите, что нужно, можно и то и другое. Помещения найдутся по подписям и площадям, список можно поправить, группы соберутся по нормам, дальше их можно поправить вручную, как обычно.'}>
      <div ref={top} className="plan-top" />
      {step === 0 && (
        <div className="plan-grid">
          <section className="plan-photo" aria-labelledby={uid + 'ph'}>
            <h3 className="sec-t" id={uid + 'ph'}>Фото планировки</h3>
            {photos.map(ph => (
              <div key={ph.id} className="plan-shot">
                <figure className="plan-pic">
                  <img src={ph.url} alt={'Планировка ' + where + ': ' + ph.name} />
                  <figcaption>
                    <span className="muted">{ph.name}</span>
                    <Button size="sm" onClick={() => choose(ph.id)}>Заменить</Button>
                    <IconButton label={'Удалить снимок: ' + ph.name} tip="Удалить снимок" onClick={() => dropPhoto(ph.id)}><IconTrash /></IconButton>
                  </figcaption>
                </figure>
                <ScanBox scan={ph.scan} onAgain={() => again(ph)} />
              </div>
            ))}
            {photos.length === 0 && (
              <button
                type="button"
                className={'plan-drop' + (drag ? ' over' : '')}
                disabled={pdf}
                onClick={() => choose(null)}
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={e => { e.preventDefault(); setDrag(false); void pickPhotos([...e.dataTransfer.files]); }}
              >
                <IconPlan />
                <b>{pdf ? 'Открываем PDF…' : 'Добавить фото или PDF планировки'}</b>
                <small>Техпаспорт, план застройщика, проект дома или фото чертежа. Подойдёт и план без названий, если на нём есть площади</small>
              </button>
            )}
            {photos.length > 0 && photos.length < PLAN_PHOTOS && (
              <Button variant="tonal" disabled={pdf} onClick={() => choose(null)}>{pdf ? 'Открываем PDF…' : house ? 'Добавить ещё этаж' : 'Добавить ещё снимок'}</Button>
            )}
            <input ref={file} className="pj-file plan-file" type="file" accept="image/*,application/pdf,.pdf" multiple tabIndex={-1} aria-hidden="true" onChange={e => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void pickPhotos(list); }} />
            <small className="muted plan-ph-note">Подписи читаются на этом устройстве: фото никуда не отправляется.</small>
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
            <h3 className="sec-t">Помещения <span className="sec-n">{rows.length}</span></h3>
            {own && own.from !== autoKey && (
              <div className="plan-new" role="status">
                <span>По фото и описанию теперь другой список: {auto.length} {plural(auto.length, ['помещение', 'помещения', 'помещений'])}. Ваши правки сохранены.</span>
                <Button size="sm" variant="tonal" onClick={() => setOwn(null)}>Взять новый список</Button>
              </div>
            )}
            {guessed && <p className="plan-warn">Где на плане нет названия, назначение помещения угадано по площади. Сверьте площади с планом и поправьте названия.</p>}
            <PlanRooms rows={rows} onRows={setRows} onBack={(row, at) => setOwn(o => (o && !o.rows.some(x => x.id === row.id) ? { ...o, rows: [...o.rows.slice(0, at), row, ...o.rows.slice(at)] } : o))} newId={nid} />
            {house && <p className="muted plan-skip">«{OUTDOOR}» добавится сама: освещение двора и уличная розетка.</p>}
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
          {canKeep && (
            <label className="plan-keep">
              <input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />
              <span><b>Сохранить {photos.length > 1 ? 'снимки' : 'снимок'} как план {where}</b><small>На плане можно расставить розетки и получить настоящие длины линий. Снимок останется на этом устройстве.</small></span>
            </label>
          )}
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
              <h3 className="plan-zone-h">
                {z}
                {rows.some(x => x.l.wet) && <span className="pill">мокрая зона</span>}
                {rows.some(x => x.l.out) && <span className="pill">на улице</span>}
              </h3>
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
