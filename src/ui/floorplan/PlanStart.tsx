import { useEffect, useRef, useState } from 'react';
import type { Bound } from '../../core/limits';
import { rangeErr } from '../../core/limits';
import { pn } from '../../core/format';
import { Err, errAttrs } from '../common';
import { Button, Field } from '../kit';
import { IconPlan } from '../Icons';
import { toastBad } from '../toast';
import { isPdf, pdfFail, pdfPages } from '../planPdf';
import { PHOTO_MAX_BYTES } from '../photoScale';
import type { PlanImage } from './planImage';
import { IMAGE_FAIL, imageFail, storePlanImage } from './planImage';

const PDF_PAGES = 12;
const SIDE: Bound = { min: 1, max: 100, u: 'м', low: 'размер нужен в метрах', why: 'размер нужен в метрах' };

interface Page {
  file: File;
  url: string;
}

export function PlanStart({ house, more, onImage, onBlank, onDemo, onCancel }: {
  house: boolean;
  more: boolean;
  onImage: (x: PlanImage, file: File) => void;
  onBlank: (w: number, h: number) => void;
  onDemo?: () => void;
  onCancel?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [pages, setPages] = useState<Page[]>([]);
  const [w, setW] = useState('');
  const [h, setH] = useState('');
  const [tried, setTried] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const live = useRef(true);
  const urls = useRef<Page[]>([]);
  useEffect(() => {
    urls.current.filter(x => !pages.includes(x)).forEach(x => URL.revokeObjectURL(x.url));
    urls.current = pages;
  }, [pages]);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      urls.current.forEach(x => URL.revokeObjectURL(x.url));
    };
  }, []);
  const store = async (f: File) => {
    setBusy(true);
    try {
      const x = await storePlanImage(f);
      if (live.current) onImage(x, f);
    } catch (e) {
      if (live.current) toastBad(imageFail(e));
    }
    if (live.current) setBusy(false);
  };
  const pick = async (f: File | undefined) => {
    if (!f || busy) return;
    setPages([]);
    if (!isPdf(f)) {
      await store(f);
      return;
    }
    if (f.size > PHOTO_MAX_BYTES) {
      toastBad(IMAGE_FAIL.large);
      return;
    }
    setBusy(true);
    try {
      const r = await pdfPages(f, PDF_PAGES);
      if (!live.current) return;
      if (r.total > r.pages.length) toastBad('Показаны первые ' + r.pages.length + ' страниц из ' + r.total + '. Если плана среди них нет, приложите его скриншотом');
      if (r.pages.length === 1) await store(r.pages[0]);
      else setPages(r.pages.map(p => ({ file: p, url: URL.createObjectURL(p) })));
    } catch {
      const why = await pdfFail('плана');
      if (live.current) toastBad(why);
    }
    if (live.current) setBusy(false);
  };
  const errW = tried && !w.trim() ? { msg: 'Впишите размер в метрах', hard: false } : rangeErr(w, SIDE);
  const errH = tried && !h.trim() ? { msg: 'Впишите размер в метрах', hard: false } : rangeErr(h, SIDE);
  const blank = () => {
    setTried(true);
    if (!w.trim() || !h.trim() || rangeErr(w, SIDE) || rangeErr(h, SIDE)) return;
    const a = pn(w, 0);
    const b = pn(h, 0);
    if (Math.max(a / b, b / a) > 5) {
      toastBad('Лист слишком вытянут. Стороны должны отличаться не больше чем в 5 раз');
      return;
    }
    onBlank(a, b);
  };
  const what = more ? 'этажа' : house ? 'дома' : 'квартиры';
  return (
    <div className="fp-start">
      <section className="fp-start-a" aria-labelledby="fp-s1">
        <h3 className="sec-t" id="fp-s1">Снимок плана {what}</h3>
        <button
          type="button"
          className={'fp-drop' + (drag ? ' over' : '')}
          disabled={busy}
          onClick={() => file.current?.click()}
          onDragOver={e => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0]); }}
        >
          <IconPlan />
          <b>{busy ? 'Открываем план…' : 'Добавить фото или PDF плана'}</b>
          <small>Техпаспорт, план застройщика или чертёж. Стены, двери и окна найдутся сами, наклон снимка исправится. Снимайте лист целиком и без бликов</small>
        </button>
        <input ref={file} className="pj-file fp-file" type="file" accept="image/*,application/pdf,.pdf" tabIndex={-1} aria-hidden="true" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f); }} />
        {pages.length > 0 && (
          <div className="fp-pages" role="group" aria-label="Страницы PDF">
            <p className="fp-note">В файле несколько страниц. Нажмите на ту, где план.</p>
            <ul>
              {pages.map((x, k) => (
                <li key={x.url}><button type="button" disabled={busy} onClick={() => void store(x.file)}><img src={x.url} alt="" /><span>Страница {k + 1}</span></button></li>
              ))}
            </ul>
          </div>
        )}
        {onDemo && <Button variant="ghost" className="fp-demo" disabled={busy} onClick={onDemo}>Открыть пример плана</Button>}
        <p className="fp-note">Снимок хранится на этом устройстве. В ссылки и файл проекта он не попадает, в резервную копию попадает.</p>
      </section>
      <section className="fp-start-b" aria-labelledby="fp-s2">
        <h3 className="sec-t" id="fp-s2">Без снимка</h3>
        <p className="fp-note">Чистый лист в клетку 1 × 1 м. Впишите размеры {what} по наружным стенам.</p>
        <div className="fp-size">
          <Field id="fp-w" label="Ширина, м">
            <input id="fp-w" type="text" inputMode="decimal" maxLength={6} value={w} onChange={e => setW(e.target.value)} {...errAttrs(errW, 'fp-w-e')} />
            <Err e={errW} id="fp-w-e" />
          </Field>
          <Field id="fp-h" label="Длина, м">
            <input id="fp-h" type="text" inputMode="decimal" maxLength={6} value={h} onChange={e => setH(e.target.value)} {...errAttrs(errH, 'fp-h-e')} />
            <Err e={errH} id="fp-h-e" />
          </Field>
        </div>
        <Button onClick={blank}>Открыть чистый лист</Button>
      </section>
      {onCancel && <Button variant="ghost" className="fp-cancel" onClick={onCancel}>Вернуться к плану</Button>}
    </div>
  );
}
