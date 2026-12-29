import { useEffect, useRef, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { PrintMode } from './WorkSheet';
import { PrintDoc } from './parts';
import { Button, buttonClass } from './kit';
import { MenuButton } from './MenuButton';
import { IconDown, IconDownload, IconSend } from './Icons';
import { download } from './download';
import { toast, toastOk } from './toast';
import { keepFocus } from './keepFocus';

export type PdfMode = Extract<PrintMode, 'estimate' | 'accept' | 'proto' | 'part'>;

export const PDF_NAME: Record<PdfMode, string> = { estimate: 'Смета', accept: 'Акт сдачи-приёмки', proto: 'Протокол замеров', part: 'Отчёт о работах' };

const WAIT_MS = 15_000;
const TYPE = 'application/pdf';

const fileOf = (name: string, data: Uint8Array | string): File => new File([data as BlobPart], name, { type: TYPE });

export function canSendPdf(): boolean {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [fileOf('ampli.pdf', '%PDF')] }) && window.matchMedia('(pointer:coarse)').matches;
  } catch (e) {
    void e;
    return false;
  }
}

const drawn = (box: HTMLElement | null): HTMLElement | null => {
  const doc = box?.querySelector<HTMLElement>('.printdoc') ?? null;
  return doc?.childElementCount && !doc.querySelector('[data-photo-wait]') ? doc : null;
};

const until = async (box: () => HTMLElement | null): Promise<HTMLElement> => {
  const end = Date.now() + WAIT_MS;
  for (;;) {
    const doc = drawn(box());
    if (doc) return doc;
    if (Date.now() > end) throw new Error('document');
    await new Promise<void>(r => window.setTimeout(r, 40));
  }
};

export function PdfAct({ p, a, modes, primary, onPrint }: { p: Project; a: Calc; modes: PdfMode[]; primary?: boolean; onPrint: (m: PrintMode) => void }) {
  const [job, setJob] = useState<PdfMode | null>(null);
  const [file, setFile] = useState<{ f: File; p: Project; a: Calc } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(true);
  const send = canSendPdf();
  const ready = file && file.p === p && file.a === a ? file.f : null;
  const variant = primary ? 'primary' : 'tonal';
  const icon = send ? <IconSend /> : <IconDownload />;

  const pass = async (f: File): Promise<void> => {
    try {
      await navigator.share({ files: [f], title: f.name.replace(/\.pdf$/, '') });
      setFile(null);
      toastOk('PDF передан');
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      if (name === 'NotAllowedError') setFile({ f, p, a });
      else if (name !== 'AbortError') {
        setFile(null);
        download(f.name, new Uint8Array(await f.arrayBuffer()), TYPE);
        toastOk('PDF сохранён в загрузки');
      } else setFile(null);
    }
    keepFocus('.pdf-act');
  };

  const make = async (mode: PdfMode): Promise<void> => {
    setJob(mode);
    try {
      const [doc, { pdfName, pdfOf }] = await Promise.all([until(() => box.current), import('./pdfFile')]);
      const name = pdfName(PDF_NAME[mode], p.name || 'без названия');
      const data = await pdfOf(doc, name.replace(/\.pdf$/, ''));
      if (!live.current) return;
      setJob(null);
      if (send) await pass(fileOf(name, data));
      else {
        download(name, data, TYPE);
        toastOk('PDF сохранён в загрузки');
        keepFocus('.pdf-act');
      }
    } catch (e) {
      void e;
      if (!live.current) return;
      setJob(null);
      toast('Не удалось собрать PDF. Напечатайте документ и выберите «Сохранить как PDF»', { tone: 'bad', label: 'Печать', run: () => onPrint(mode) });
    }
  };

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  return (
    <>
      {ready ? <Button className="pdf-act" variant="primary" onClick={() => void pass(ready)}><IconSend />Файл готов, отправить</Button>
        : job ? <Button className="pdf-act" variant={variant} busy>Готовим PDF…</Button>
          : modes.length === 1 ? <Button className="pdf-act" variant={variant} onClick={() => void make(modes[0])}>{icon}{send ? 'Отправить PDF' : 'Скачать PDF'}</Button>
            : <MenuButton end className={buttonClass(variant, 'sm', 'pdf-act')} label={send ? 'Отправить PDF' : 'Скачать PDF'} trigger={<>{icon}{send ? 'Отправить PDF' : 'Скачать PDF'}<IconDown className="dd-c" /></>} groups={[{ id: 'pdf', items: modes.map(m => ({ id: m, label: PDF_NAME[m], run: () => void make(m) })) }]} />}
      {job && <div ref={box} className="pdf-src" hidden><PrintDoc p={p} a={a} mode={job} /></div>}
    </>
  );
}
